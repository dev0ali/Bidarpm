import { db } from "@/lib/db";
import { normalizeProjectRole } from "@/lib/project-roles";

/**
 * محدودهٔ تیمی داده — v1.6.9
 *
 * تیم به پروژه تعلق دارد، نه به کاربر. هر کاربر در هر پروژه یک تیم اصلی دارد و
 * دسترسی بین‌تیمی پیش‌فرض بسته است؛ فقط مدیر پروژه همهٔ تیم‌های همان پروژه را می‌بیند.
 * مجوز مشاهده بین‌تیمی با TeamVisibilityGrant صریحاً توسط مدیر پروژه صادر می‌شود.
 */

export type TeamScope = { mode: "ALL" } | { mode: "TEAMS"; teamIds: string[] };

const NO_TEAM = "__no_team__";

export function teamScopeFilter(scope: TeamScope):
  | undefined
  | { owningTeamId: { in: string[] } } {
  if (scope.mode === "ALL") return undefined;
  const ids = scope.teamIds.length > 0 ? scope.teamIds : [NO_TEAM];
  return { owningTeamId: { in: ids } };
}

/** محدودهٔ تیمی یک کاربر در یک پروژه (عضویت فعال لازم است). */
export async function resolveTeamScope(userId: string, projectId: string): Promise<TeamScope> {
  const scopes = await resolveTeamScopesBatch(userId, [projectId]);
  return scopes.get(projectId) ?? { mode: "TEAMS", teamIds: [] };
}

/** نسخهٔ دسته‌ای برای داشبورد و فهرست پروژه‌ها — بدون N+1. */
export async function resolveTeamScopesBatch(
  userId: string,
  projectIds: string[]
): Promise<Map<string, TeamScope>> {
  const result = new Map<string, TeamScope>();
  if (projectIds.length === 0) return result;

  const memberships = await db.projectMember.findMany({
    where: { userId, isActive: true, projectId: { in: projectIds } },
    select: { projectId: true, role: true, teamId: true },
  });

  const memberTeamIds = [
    ...new Set(memberships.map((m) => m.teamId).filter((id): id is string => Boolean(id))),
  ];
  const grants = await db.teamVisibilityGrant.findMany({
    where: {
      projectId: { in: projectIds },
      revokedAt: null,
      OR: [{ targetUserId: userId }, ...(memberTeamIds.length ? [{ targetTeamId: { in: memberTeamIds } }] : [])],
    },
    select: { projectId: true, sourceTeamId: true, resourceType: true },
  });

  const grantsByProject = new Map<string, string[]>();
  for (const grant of grants) {
    if (grant.resourceType !== "TASK" && grant.resourceType !== "ALL") continue;
    const list = grantsByProject.get(grant.projectId) ?? [];
    list.push(grant.sourceTeamId);
    grantsByProject.set(grant.projectId, list);
  }

  for (const projectId of projectIds) {
    const member = memberships.find((m) => m.projectId === projectId);
    const role = normalizeProjectRole(member?.role);
    if (!member || role === "PENDING") {
      result.set(projectId, { mode: "TEAMS", teamIds: [] });
      continue;
    }
    if (role === "PROJECT_MANAGER") {
      result.set(projectId, { mode: "ALL" });
      continue;
    }
    const ids = new Set<string>();
    if (member.teamId) ids.add(member.teamId);
    for (const id of grantsByProject.get(projectId) ?? []) ids.add(id);
    result.set(projectId, { mode: "TEAMS", teamIds: [...ids] });
  }

  return result;
}

/** تیم اصلی کاربر در پروژه (در صورت عضویت فعال). */
export async function getUserProjectTeam(
  userId: string,
  projectId: string
): Promise<{ id: string; name: string } | null> {
  const member = await db.projectMember.findUnique({
    where: { projectId_userId: { projectId, userId } },
    select: { team: { select: { id: true, name: true } }, isActive: true },
  });
  if (!member?.isActive || !member.team) return null;
  return { id: member.team.id, name: member.team.name };
}

/**
 * فیلتر فعالیت‌ها بر اساس محدودهٔ تیمی (v1.6.7):
 * مدیر پروژه همه؛ سایرین فقط فعالیت تیم خود و مجوزهای صریح + فعالیت‌های عمومی قدیمی
 * بدون تیم + فعالیت‌های خودشان. نام رویدادهای تیم دیگر نباید افشا شود.
 */
export function activityScopeWhere(
  role: string,
  scope: TeamScope,
  userId: string
): Record<string, unknown> {
  if (role === "PROJECT_MANAGER" || scope.mode === "ALL") return {};
  const clauses: Record<string, unknown>[] = [];
  if (scope.teamIds.length > 0) clauses.push({ teamId: { in: scope.teamIds } });
  clauses.push({ teamId: "", isPrivate: false });
  clauses.push({ actorId: userId });
  return { OR: clauses };
}

/** فیلتر ترکیبی عضویت/حریم خصوصی/تیم برای وظایف چندپروژه‌ای. */
export function buildScopedTaskFilters(
  scopes: { projectId: string; role: string; teamScope: TeamScope }[],
  options: { viewPrivate?: (role: string) => boolean } = {}
) {
  const viewPrivate = options.viewPrivate ?? ((role: string) =>
    ["PROJECT_MANAGER", "EXECUTOR"].includes(normalizeProjectRole(role)));

  return scopes
    .filter((scope) => viewPrivate(scope.role) || scope.teamScope.mode === "ALL" || scope.teamScope.teamIds.length > 0)
    .map((scope) => ({
      projectId: scope.projectId,
      ...(!viewPrivate(scope.role) ? { isPrivate: false } : {}),
      ...teamScopeFilter(scope.teamScope),
    }));
}

/**
 * آیا وظیفه در محدودهٔ دید کاربر است؟ — v1.6.8 (BDR-04)
 * «دید» جدا از «اختیار تصمیم» است: برای تصمیم/اصلاح، علاوه بر اختیار نقش،
 * وظیفه باید در محدودهٔ دید کاربر (تیم خود + مجوزهای صریح + قاعدهٔ وظایف خصوصی) باشد.
 * این همان قاعدهٔ فهرست وظایف است که اینجا روی اقدام‌ها هم اعمال می‌شود.
 */
export function taskInViewScope(
  scope: TeamScope,
  task: { owningTeamId: string | null; isPrivate: boolean },
  canViewPrivate: boolean
): boolean {
  if (scope.mode === "ALL") return true;
  if (task.isPrivate && !canViewPrivate) return false;
  if (!task.owningTeamId) return false;
  return scope.teamIds.includes(task.owningTeamId);
}
