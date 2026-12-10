import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import type { SessionUser } from "@/lib/session";
import { computeProjectTaskProgress } from "@/lib/dashboard-helpers";
import {
  can,
  normalizeProjectRole,
  type ProjectAction,
  type ProjectRole,
} from "@/lib/project-roles";
import { resolveTeamScope, resolveTeamScopesBatch, type TeamScope } from "@/lib/team-scope";

/**
 * لایهٔ دسترسی پروژه — v1.6.6:
 * دسترسی = عضویت «فعال» در پروژه + یکی از ۳ نقش معتبر پروژه‌ای.
 * غیرعضو (حتی مدیر سامانه) ۴۰۴ می‌گیرد؛ نقش PENDING هیچ مجوزی ندارد.
 */

export type ProjectWithMembership = {
  project: NonNullable<Awaited<ReturnType<typeof getProjectWithRole>>>;
  role: ProjectRole;
  rawRole: string;
  teamScope: TeamScope;
  membership: { id: string; role: string; isActive: boolean };
  can: (action: ProjectAction) => boolean;
};

export type UserProjectScope = {
  projectId: string;
  role: ProjectRole;
  teamScope: TeamScope;
};

/**
 * پروژه‌هایی که کاربر در آن‌ها عضویت فعال و نقش معتبر دارد.
 */
export async function getUserProjectScopes(
  userId: string,
  options: { includeArchived?: boolean } = {}
): Promise<UserProjectScope[]> {
  const rows = await db.projectMember.findMany({
    where: {
      userId,
      isActive: true,
      ...(options.includeArchived ? {} : { project: { status: { not: "ARCHIVED" } } }),
    },
    select: { projectId: true, role: true },
  });

  const teamScopes = await resolveTeamScopesBatch(
    userId,
    rows.map((row) => row.projectId)
  );

  return rows
    .map((row) => {
      const role = normalizeProjectRole(row.role);
      return {
        projectId: row.projectId,
        role,
        teamScope: teamScopes.get(row.projectId) ?? { mode: "TEAMS" as const, teamIds: [] },
      };
    })
    .filter((scope) => can(scope.role, "viewProject"));
}

export function projectIdsForAction(
  scopes: UserProjectScope[],
  action: ProjectAction
): string[] {
  return scopes.filter((scope) => can(scope.role, action)).map((scope) => scope.projectId);
}

async function getProjectWithRole(projectId: string, userId: string) {
  return db.project.findFirst({
    where: { id: projectId },
    include: {
      owner: { select: { id: true, name: true, email: true } },
      members: {
        where: { userId },
        select: { id: true, role: true, isActive: true },
      },
      _count: { select: { tasks: true, conversations: true, ideas: true } },
    },
  });
}

/**
 * دسترسی به پروژه — عضویت فعال و نقش غیر PENDING الزامی است؛ غیرعضو 404 می‌گیرد.
 */
export async function requireProjectAccess(
  projectId: string,
  user: SessionUser,
  options?: { allowClient?: boolean; permission?: ProjectAction }
): Promise<ProjectWithMembership> {
  const record = await getProjectWithRole(projectId, user.id);
  if (!record) notFound();

  const membership = record.members[0];
  if (!membership || !membership.isActive) notFound();

  const role = normalizeProjectRole(membership.role);
  if (role === "PENDING" || !can(role, "viewProject")) {
    // عضو فعالِ بدون نقش، صفحهٔ توضیح می‌بیند (BDR-03)؛ غیرعضو ۴۰۴ می‌گیرد.
    redirect(`/pending-role?project=${encodeURIComponent(projectId)}`);
  }

  if (options?.permission) {
    if (!can(role, options.permission)) redirect("/dashboard");
  } else if (options?.allowClient === false) {
    if (role === "OBSERVER") redirect("/dashboard");
  }

  const teamScope = await resolveTeamScope(user.id, projectId);

  return {
    project: record,
    role,
    rawRole: membership.role,
    teamScope,
    membership: { id: membership.id, role: membership.role, isActive: membership.isActive },
    can: (action: ProjectAction) => can(role, action),
  };
}

/**
 * گارد عملیات‌های مدیریتی پروژه — فقط مدیر پروژه.
 */
export async function requireProjectManager(projectId: string, user: SessionUser) {
  const access = await requireProjectAccess(projectId, user);
  if (access.role !== "PROJECT_MANAGER") redirect("/dashboard");
  return access;
}

/**
 * گارد عملیات‌های نظارتی/بررسی ناظر — مدیر پروژه یا ناظر دارای مجوز تصمیم بررسی.
 */
export async function requireProjectObserver(projectId: string, user: SessionUser) {
  const access = await requireProjectAccess(projectId, user);
  if (!access.can("decideReview")) redirect("/dashboard");
  return access;
}

/**
 * گارد عملیات‌های محتوایی پروژه — مدیر پروژه یا مجری.
 */
export async function requireProjectOwner(projectId: string, user: SessionUser) {
  const access = await requireProjectAccess(projectId, user);
  if (!access.can("manageContent")) redirect("/dashboard");
  return access;
}

/**
 * آمار وظایف برای محاسبهٔ درصد پیشرفت (بدون دوباره‌شماری Epic و Subtask و وظایف لغوشده).
 */
export async function getTaskProgress(
  projectId: string,
  options: { forClient?: boolean } = {}
) {
  const rows = await db.task.findMany({
    where: { projectId },
    select: { status: true, type: true, parentTaskId: true, isPrivate: true },
  });
  return computeProjectTaskProgress(rows, options);
}
