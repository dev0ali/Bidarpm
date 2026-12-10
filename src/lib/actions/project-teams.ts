"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { requireProjectAccess, requireProjectManager } from "@/lib/access";
import { getActorSnapshot, logActivity } from "@/lib/notify";

const GRANT_RESOURCES = ["TASK", "REPORT", "ACTIVITY", "ALL"] as const;
export type GrantResource = (typeof GRANT_RESOURCES)[number];

export type ProjectTeamView = {
  id: string;
  name: string;
  description: string;
  isActive: boolean;
  memberCount: number;
  openTaskCount: number;
};

export type TeamGrantView = {
  id: string;
  sourceTeamId: string;
  sourceTeamName: string;
  targetTeamId: string | null;
  targetTeamName: string | null;
  targetUserId: string | null;
  targetUserName: string | null;
  resourceType: string;
  reason: string;
  grantedAt: Date;
};

function revalidateTeamViews(projectId: string) {
  revalidatePath(`/projects/${projectId}`);
  revalidatePath(`/projects/${projectId}?tab=settings`);
  revalidatePath(`/projects/${projectId}?tab=members`);
  revalidatePath("/dashboard");
  revalidatePath("/tasks");
  revalidatePath("/people");
}

/** فهرست تیم‌های پروژه — شمارش وظایف باز فقط برای مدیر پروژه. */
export async function listProjectTeams(
  projectId: string,
  options: { withCounts?: boolean } = {}
): Promise<ProjectTeamView[]> {
  const user = await requireUser();
  const access = await requireProjectAccess(projectId, user);
  const teams = await db.projectTeam.findMany({
    where: { projectId },
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    select: { id: true, name: true, description: true, isActive: true },
  });
  if (!options.withCounts || access.role !== "PROJECT_MANAGER") {
    return teams.map((t) => ({ ...t, memberCount: 0, openTaskCount: 0 }));
  }
  const [members, tasks] = await Promise.all([
    db.projectMember.groupBy({
      by: ["teamId"],
      where: { projectId, isActive: true, teamId: { not: null } },
      _count: { _all: true },
    }),
    db.task.groupBy({
      by: ["owningTeamId"],
      where: {
        projectId,
        owningTeamId: { not: null },
        status: { notIn: ["COMPLETED", "CANCELLED", "CANCELED", "DONE"] },
      },
      _count: { _all: true },
    }),
  ]);
  const memberMap = new Map(members.map((m) => [m.teamId, m._count._all]));
  const taskMap = new Map(tasks.map((t) => [t.owningTeamId, t._count._all]));
  return teams.map((t) => ({
    ...t,
    memberCount: memberMap.get(t.id) ?? 0,
    openTaskCount: taskMap.get(t.id) ?? 0,
  }));
}

/** گزینه‌های تیم برای انتخاب در فرم‌ها — برای همهٔ اعضای فعال. */
export async function listProjectTeamOptions(
  projectId: string
): Promise<{ id: string; name: string; isActive: boolean }[]> {
  const user = await requireUser();
  await requireProjectAccess(projectId, user);
  return db.projectTeam.findMany({
    where: { projectId, isActive: true },
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    select: { id: true, name: true, isActive: true },
  });
}

export async function createProjectTeam(
  projectId: string,
  name: string,
  description: string
): Promise<{ ok: boolean; error?: string; teamId?: string }> {
  try {
    const user = await requireUser();
    await requireProjectManager(projectId, user);
    const cleanName = name.trim().slice(0, 80);
    if (cleanName.length < 2) return { ok: false, error: "نام تیم باید حداقل ۲ نویسه باشد." };
    const exists = await db.projectTeam.findFirst({ where: { projectId, name: cleanName } });
    if (exists) return { ok: false, error: "تیمی با این نام در این پروژه وجود دارد." };
    const maxPos = await db.projectTeam.aggregate({
      where: { projectId },
      _max: { position: true },
    });
    const snapshot = await getActorSnapshot(user.id, projectId);
    const team = await db.projectTeam.create({
      data: {
        projectId,
        name: cleanName,
        description: description.trim().slice(0, 300),
        position: (maxPos._max.position ?? -1) + 1,
        createdById: user.id,
      },
    });
    await logActivity({
      projectId,
      type: "TEAM_CREATED",
      title: `تیم «${cleanName}» در پروژه ایجاد شد`,
      actorId: user.id,
      actorName: snapshot.name,
      actorJobTitle: snapshot.jobTitle,
      actorProjectRole: snapshot.projectRole,
      teamId: team.id,
      entityType: "TEAM",
      entityId: team.id,
    });
    revalidateTeamViews(projectId);
    return { ok: true, teamId: team.id };
  } catch (error) {
    const message = String((error as Error)?.message ?? "");
    if (/unique/i.test(message)) return { ok: false, error: "تیمی با این نام در این پروژه وجود دارد." };
    return { ok: false, error: "ایجاد تیم انجام نشد." };
  }
}

export async function updateProjectTeam(
  projectId: string,
  teamId: string,
  input: { name?: string; description?: string }
): Promise<{ ok: boolean; error?: string }> {
  try {
    const user = await requireUser();
    await requireProjectManager(projectId, user);
    const team = await db.projectTeam.findFirst({ where: { id: teamId, projectId } });
    if (!team) return { ok: false, error: "تیم یافت نشد." };
    const cleanName = (input.name ?? team.name).trim().slice(0, 80);
    if (cleanName.length < 2) return { ok: false, error: "نام تیم باید حداقل ۲ نویسه باشد." };
    const duplicate = await db.projectTeam.findFirst({
      where: { projectId, name: cleanName, id: { not: teamId } },
    });
    if (duplicate) return { ok: false, error: "تیمی با این نام در این پروژه وجود دارد." };
    const snapshot = await getActorSnapshot(user.id, projectId);
    await db.projectTeam.update({
      where: { id: teamId },
      data: {
        name: cleanName,
        description: (input.description ?? team.description).trim().slice(0, 300),
      },
    });
    await logActivity({
      projectId,
      type: "TEAM_UPDATED",
      title: `اطلاعات تیم «${cleanName}» ویرایش شد`,
      actorId: user.id,
      actorName: snapshot.name,
      actorJobTitle: snapshot.jobTitle,
      actorProjectRole: snapshot.projectRole,
      teamId,
      entityType: "TEAM",
      entityId: teamId,
      beforeJson: JSON.stringify({ name: team.name, description: team.description }),
      afterJson: JSON.stringify({ name: cleanName, description: input.description ?? team.description }),
    });
    revalidateTeamViews(projectId);
    return { ok: true };
  } catch {
    return { ok: false, error: "ویرایش تیم انجام نشد." };
  }
}

export async function setProjectTeamActive(
  projectId: string,
  teamId: string,
  isActive: boolean
): Promise<{ ok: boolean; error?: string }> {
  try {
    const user = await requireUser();
    await requireProjectManager(projectId, user);
    const team = await db.projectTeam.findFirst({ where: { id: teamId, projectId } });
    if (!team) return { ok: false, error: "تیم یافت نشد." };
    if (!isActive) {
      const [openTasks, activeMembers] = await Promise.all([
        db.task.count({
          where: { owningTeamId: teamId, status: { notIn: ["COMPLETED", "CANCELLED", "CANCELED", "DONE"] } },
        }),
        db.projectMember.count({ where: { teamId, isActive: true } }),
      ]);
      if (openTasks > 0) {
        return {
          ok: false,
          error: `این تیم ${openTasks} وظیفهٔ باز دارد؛ ابتدا وظایف را به تیم دیگری منتقل کنید.`,
        };
      }
      if (activeMembers > 0) {
        return {
          ok: false,
          error: `${activeMembers} عضو فعال در این تیم است؛ ابتدا اعضا را جابه‌جا کنید.`,
        };
      }
    }
    const snapshot = await getActorSnapshot(user.id, projectId);
    await db.projectTeam.update({ where: { id: teamId }, data: { isActive } });
    await logActivity({
      projectId,
      type: isActive ? "TEAM_ACTIVATED" : "TEAM_ARCHIVED",
      title: isActive
        ? `تیم «${team.name}» فعال شد`
        : `تیم «${team.name}» آرشیو شد`,
      actorId: user.id,
      actorName: snapshot.name,
      actorJobTitle: snapshot.jobTitle,
      actorProjectRole: snapshot.projectRole,
      teamId,
      entityType: "TEAM",
      entityId: teamId,
    });
    revalidateTeamViews(projectId);
    return { ok: true };
  } catch {
    return { ok: false, error: "تغییر وضعیت تیم انجام نشد." };
  }
}

/** انتقال وظایف یک تیم به تیم دیگر (قبل از آرشیو). */
export async function moveTeamTasks(
  projectId: string,
  fromTeamId: string,
  toTeamId: string
): Promise<{ ok: boolean; error?: string; moved?: number }> {
  try {
    const user = await requireUser();
    await requireProjectManager(projectId, user);
    const [fromTeam, toTeam] = await Promise.all([
      db.projectTeam.findFirst({ where: { id: fromTeamId, projectId } }),
      db.projectTeam.findFirst({ where: { id: toTeamId, projectId, isActive: true } }),
    ]);
    if (!fromTeam || !toTeam) return { ok: false, error: "تیم مقصد معتبر نیست." };
    const snapshot = await getActorSnapshot(user.id, projectId);
    const result = await db.task.updateMany({
      where: { owningTeamId: fromTeamId },
      data: { owningTeamId: toTeamId },
    });
    await logActivity({
      projectId,
      type: "TEAM_TASKS_MOVED",
      title: `وظایف تیم «${fromTeam.name}» به تیم «${toTeam.name}» منتقل شد`,
      actorId: user.id,
      actorName: snapshot.name,
      actorJobTitle: snapshot.jobTitle,
      actorProjectRole: snapshot.projectRole,
      teamId: toTeamId,
      entityType: "TEAM",
      entityId: toTeamId,
      detail: `${result.count} وظیفه منتقل شد`,
    });
    revalidateTeamViews(projectId);
    return { ok: true, moved: result.count };
  } catch {
    return { ok: false, error: "انتقال وظایف انجام نشد." };
  }
}

/** تغییر تیم اصلی یک عضو پروژه — با ثبت تاریخچه. */
export async function setMemberTeam(
  projectId: string,
  userId: string,
  teamId: string | null
): Promise<{ ok: boolean; error?: string }> {
  try {
    const actor = await requireUser();
    await requireProjectManager(projectId, actor);
    const member = await db.projectMember.findUnique({
      where: { projectId_userId: { projectId, userId } },
      include: { user: { select: { name: true, displayName: true } } },
    });
    if (!member || !member.isActive) return { ok: false, error: "عضو فعال یافت نشد." };
    let teamName = "بدون تیم";
    if (teamId) {
      const team = await db.projectTeam.findFirst({
        where: { id: teamId, projectId, isActive: true },
      });
      if (!team) return { ok: false, error: "تیم انتخابی معتبر نیست." };
      teamName = team.name;
    }
    const snapshot = await getActorSnapshot(actor.id, projectId);
    await db.projectMember.update({
      where: { projectId_userId: { projectId, userId } },
      data: { teamId },
    });
    await logActivity({
      projectId,
      type: "MEMBER_TEAM_CHANGED",
      title: `تیم «${member.user.displayName || member.user.name}» به «${teamName}» تغییر کرد`,
      actorId: actor.id,
      actorName: snapshot.name,
      actorJobTitle: snapshot.jobTitle,
      actorProjectRole: snapshot.projectRole,
      teamId: teamId ?? "",
      entityType: "MEMBER",
      entityId: userId,
      beforeJson: JSON.stringify({ teamId: member.teamId }),
      afterJson: JSON.stringify({ teamId }),
    });
    revalidateTeamViews(projectId);
    return { ok: true };
  } catch {
    return { ok: false, error: "تغییر تیم عضو انجام نشد." };
  }
}

/** فهرست مجوزهای فعال بین تیمی — فقط مدیر پروژه. */
export async function listTeamGrants(projectId: string): Promise<TeamGrantView[]> {
  const user = await requireUser();
  await requireProjectManager(projectId, user);
  const grants = await db.teamVisibilityGrant.findMany({
    where: { projectId, revokedAt: null },
    orderBy: { grantedAt: "desc" },
    include: {
      sourceTeam: { select: { name: true } },
      targetTeam: { select: { name: true } },
      grantedBy: { select: { name: true, displayName: true } },
    },
  });
  const targetUserIds = grants.map((g) => g.targetUserId).filter((id): id is string => Boolean(id));
  const users = targetUserIds.length
    ? await db.user.findMany({
        where: { id: { in: targetUserIds } },
        select: { id: true, name: true, displayName: true },
      })
    : [];
  const userMap = new Map(users.map((u) => [u.id, u.displayName || u.name]));
  return grants.map((g) => ({
    id: g.id,
    sourceTeamId: g.sourceTeamId,
    sourceTeamName: g.sourceTeam.name,
    targetTeamId: g.targetTeamId,
    targetTeamName: g.targetTeam?.name ?? null,
    targetUserId: g.targetUserId,
    targetUserName: g.targetUserId ? userMap.get(g.targetUserId) ?? "کاربر" : null,
    resourceType: g.resourceType,
    reason: g.reason,
    grantedAt: g.grantedAt,
  }));
}

export async function createTeamGrant(
  projectId: string,
  input: {
    sourceTeamId: string;
    targetType: "TEAM" | "USER";
    targetId: string;
    resourceType: GrantResource;
    reason?: string;
  }
): Promise<{ ok: boolean; error?: string }> {
  try {
    const user = await requireUser();
    await requireProjectManager(projectId, user);
    if (!GRANT_RESOURCES.includes(input.resourceType)) {
      return { ok: false, error: "نوع دادهٔ مجاز معتبر نیست." };
    }
    const sourceTeam = await db.projectTeam.findFirst({
      where: { id: input.sourceTeamId, projectId, isActive: true },
    });
    if (!sourceTeam) return { ok: false, error: "تیم مبدأ معتبر نیست." };

    let targetTeamId: string | null = null;
    let targetUserId: string | null = null;
    if (input.targetType === "TEAM") {
      const targetTeam = await db.projectTeam.findFirst({
        where: { id: input.targetId, projectId, isActive: true },
      });
      if (!targetTeam) return { ok: false, error: "تیم مقصد معتبر نیست." };
      targetTeamId = targetTeam.id;
    } else {
      const member = await db.projectMember.findUnique({
        where: { projectId_userId: { projectId, userId: input.targetId } },
        select: { isActive: true, user: { select: { name: true, displayName: true } } },
      });
      if (!member?.isActive) return { ok: false, error: "کاربر مقصد عضو فعال این پروژه نیست." };
      targetUserId = input.targetId;
    }

    const duplicate = await db.teamVisibilityGrant.findFirst({
      where: {
        projectId,
        sourceTeamId: input.sourceTeamId,
        resourceType: input.resourceType,
        revokedAt: null,
        OR: [
          ...(targetTeamId ? [{ targetTeamId }] : []),
          ...(targetUserId ? [{ targetUserId }] : []),
        ],
      },
    });
    if (duplicate) return { ok: false, error: "این مجوز از قبل فعال است." };

    const snapshot = await getActorSnapshot(user.id, projectId);
    await db.teamVisibilityGrant.create({
      data: {
        projectId,
        sourceTeamId: input.sourceTeamId,
        targetTeamId,
        targetUserId,
        resourceType: input.resourceType,
        grantedById: user.id,
        reason: (input.reason ?? "").trim().slice(0, 300),
      },
    });
    const targetLabel =
      input.targetType === "TEAM"
        ? `تیم «${(await db.projectTeam.findFirst({ where: { id: targetTeamId! } }))?.name ?? ""}»`
        : `کاربر «${targetUserId}»`;
    await logActivity({
      projectId,
      type: "TEAM_GRANT_CREATED",
      title: `مجوز مشاهدهٔ داده‌های تیم «${sourceTeam.name}» به ${targetLabel} داده شد`,
      actorId: user.id,
      actorName: snapshot.name,
      actorJobTitle: snapshot.jobTitle,
      actorProjectRole: snapshot.projectRole,
      teamId: input.sourceTeamId,
      entityType: "TEAM_GRANT",
      entityId: input.sourceTeamId,
      detail: `نوع داده: ${input.resourceType}`,
      reason: (input.reason ?? "").trim().slice(0, 300),
    });
    revalidateTeamViews(projectId);
    return { ok: true };
  } catch {
    return { ok: false, error: "ثبت مجوز انجام نشد." };
  }
}

export async function revokeTeamGrant(
  projectId: string,
  grantId: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    const user = await requireUser();
    await requireProjectManager(projectId, user);
    const grant = await db.teamVisibilityGrant.findFirst({
      where: { id: grantId, projectId, revokedAt: null },
      include: { sourceTeam: { select: { name: true } } },
    });
    if (!grant) return { ok: false, error: "مجوز یافت نشد یا قبلاً لغو شده است." };
    const snapshot = await getActorSnapshot(user.id, projectId);
    await db.teamVisibilityGrant.update({
      where: { id: grantId },
      data: { revokedAt: new Date() },
    });
    await logActivity({
      projectId,
      type: "TEAM_GRANT_REVOKED",
      title: `مجوز مشاهدهٔ داده‌های تیم «${grant.sourceTeam.name}» لغو شد`,
      actorId: user.id,
      actorName: snapshot.name,
      actorJobTitle: snapshot.jobTitle,
      actorProjectRole: snapshot.projectRole,
      teamId: grant.sourceTeamId,
      entityType: "TEAM_GRANT",
      entityId: grantId,
    });
    revalidateTeamViews(projectId);
    return { ok: true };
  } catch {
    return { ok: false, error: "لغو مجوز انجام نشد." };
  }
}
