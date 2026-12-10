import { db } from "@/lib/db";
import type { Prisma } from "@prisma/client";
import { parseNotificationPrefs, shouldNotifyForType } from "@/lib/notification-prefs";
import { normalizeProjectRole } from "@/lib/project-roles";

export type ActorSnapshot = {
  name: string;
  jobTitle: string;
  projectRole: string;
  teamId: string;
  teamName: string;
};

/** استخراج snapshot هویت و نقش کاربر در لحظهٔ ثبت رویداد برای ثبت تاریخی دقیق. */
export async function getActorSnapshot(
  userId: string,
  projectId?: string,
  prisma: Prisma.TransactionClient | typeof db = db
): Promise<ActorSnapshot> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { name: true, displayName: true, jobTitle: true },
  });
  let projectRole = "";
  let teamId = "";
  let teamName = "";
  if (projectId) {
    const member = await prisma.projectMember.findUnique({
      where: { projectId_userId: { projectId, userId } },
      select: { role: true, isActive: true, team: { select: { id: true, name: true } } },
    });
    if (member?.isActive) {
      const normalized = normalizeProjectRole(member.role);
      projectRole = normalized !== "PENDING" ? normalized : "";
      teamId = member.team?.id ?? "";
      teamName = member.team?.name ?? "";
    }
  }
  return {
    name: user?.displayName || user?.name || "کاربر سامانه",
    jobTitle: user?.jobTitle || "",
    projectRole,
    teamId,
    teamName,
  };
}

/**
 * ثبت رویداد در ActivityLog پروژه همراه با snapshot بازیگر و جزئیات تغییر.
 */
export async function logActivity(
  input: {
    projectId: string;
    type: string;
    title: string;
    actorId?: string | null;
    isPrivate?: boolean;
    actorName?: string;
    actorJobTitle?: string;
    actorProjectRole?: string;
    teamId?: string;
    entityType?: string;
    entityId?: string;
    detail?: string;
    reason?: string;
    beforeJson?: string;
    afterJson?: string;
    reviewRoundId?: string;
  },
  prisma: Prisma.TransactionClient | typeof db = db
) {
  let actorName = input.actorName ?? "";
  let actorJobTitle = input.actorJobTitle ?? "";
  let actorProjectRole = input.actorProjectRole ?? "";
  let actorTeamId = input.teamId ?? "";

  if (input.actorId && !actorName) {
    const snap = await getActorSnapshot(input.actorId, input.projectId, prisma);
    actorName = snap.name;
    actorJobTitle = actorJobTitle || snap.jobTitle;
    actorProjectRole = actorProjectRole || snap.projectRole;
    actorTeamId = actorTeamId || snap.teamId;
  }

  await prisma.activityLog.create({
    data: {
      projectId: input.projectId,
      type: input.type,
      title: input.title,
      actorId: input.actorId ?? null,
      isPrivate: input.isPrivate ?? false,
      actorName,
      actorJobTitle,
      actorProjectRole,
      teamId: actorTeamId,
      entityType: input.entityType ?? "",
      entityId: input.entityId ?? "",
      detail: input.detail ?? "",
      reason: input.reason ?? "",
      beforeJson: input.beforeJson ?? "",
      afterJson: input.afterJson ?? "",
      reviewRoundId: input.reviewRoundId ?? "",
    },
  });
}

/**
 * ارسال اعلان به اعضای پروژه (به‌جز فرد انجام‌دهنده) با رعایت تنظیمات اعلان و ضدتکرار.
 */
export async function notifyProjectMembers(input: {
  projectId: string;
  actorId?: string | null;
  type: string;
  title: string;
  body?: string;
  link?: string;
  clientLink?: string;
  onlyRoles?: string[];
  dedupeKey?: string;
}) {
  const members = await db.projectMember.findMany({
    where: {
      projectId: input.projectId,
      isActive: true,
      user: { accountStatus: "ACTIVE" },
    },
    select: {
      userId: true,
      role: true,
      user: { select: { notificationPrefsJson: true } },
    },
  });

  const recipients = members.filter((m) => {
    if (input.actorId && m.userId === input.actorId) return false;
    const normalized = normalizeProjectRole(m.role);
    if (normalized === "PENDING") return false;
    if (
      input.onlyRoles &&
      !input.onlyRoles.some((r) => normalizeProjectRole(r) === normalized)
    ) {
      return false;
    }
    const prefs = parseNotificationPrefs(m.user?.notificationPrefsJson);
    if (!shouldNotifyForType(prefs, input.type)) return false;
    return true;
  });
  if (recipients.length === 0) return;

  const existingUnread = await db.notification.findMany({
    where: input.dedupeKey
      ? {
          userId: { in: recipients.map((r) => r.userId) },
          dedupeKey: input.dedupeKey,
          isRead: false,
        }
      : {
          userId: { in: recipients.map((r) => r.userId) },
          projectId: input.projectId,
          type: input.type,
          title: input.title,
          isRead: false,
        },
    select: { userId: true },
  });
  const alreadyNotified = new Set(existingUnread.map((n) => n.userId));

  const toCreate = recipients.filter((r) => !alreadyNotified.has(r.userId));
  if (toCreate.length === 0) return;

  await db.notification.createMany({
    data: toCreate.map((m) => ({
      userId: m.userId,
      projectId: input.projectId,
      type: input.type,
      title: input.title,
      body: input.body ?? "",
      dedupeKey: input.dedupeKey ?? "",
      link:
        normalizeProjectRole(m.role) === "OBSERVER"
          ? (input.clientLink ?? input.link ?? "")
          : (input.link ?? ""),
    })),
  });
}

/**
 * ارسال اعلان به یک کاربر مشخص با رعایت ترجیحات و کلید یکتای ضدتکرار.
 */
export async function notifyUser(input: {
  userId: string;
  type: string;
  title: string;
  body?: string;
  link?: string;
  projectId?: string;
  dedupeKey?: string;
}) {
  const user = await db.user.findUnique({
    where: { id: input.userId },
    select: { notificationPrefsJson: true, accountStatus: true },
  });
  if (!user || user.accountStatus !== "ACTIVE") return;
  const prefs = parseNotificationPrefs(user.notificationPrefsJson);
  if (!shouldNotifyForType(prefs, input.type)) return;

  if (input.dedupeKey) {
    const dup = await db.notification.findFirst({
      where: { userId: input.userId, dedupeKey: input.dedupeKey, isRead: false },
      select: { id: true },
    });
    if (dup) return;
  }

  await db.notification.create({
    data: {
      userId: input.userId,
      projectId: input.projectId ?? null,
      type: input.type,
      title: input.title,
      body: input.body ?? "",
      link: input.link ?? "",
      dedupeKey: input.dedupeKey ?? "",
    },
  });
}
