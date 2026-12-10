"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { requireProjectManager } from "@/lib/access";
import { getActorSnapshot, logActivity, notifyUser } from "@/lib/notify";
import { normalizeProjectRole, type CanonicalProjectRole } from "@/lib/project-roles";
import { logSecurityEvent } from "@/lib/security-log";
import { getClientIp } from "@/lib/request";
import type { ActionState } from "@/lib/actions/auth";

const ROLE_VALUES = [
  "PROJECT_MANAGER",
  "EXECUTOR",
  "OBSERVER",
  "DEVELOPER",
  "PRODUCT_MANAGER",
  "STAKEHOLDER",
  "CLIENT",
  "OWNER",
] as const;

const membersSchema = z.array(
  z.object({
    userId: z.string().min(1),
    role: z.enum(ROLE_VALUES),
    teamId: z.string().min(1).optional().nullable(),
  })
);

async function activeProjectManagers(projectId: string): Promise<number> {
  const rows = await db.projectMember.findMany({
    where: { projectId, isActive: true },
    select: { role: true },
  });
  return rows.filter((r) => normalizeProjectRole(r.role) === "PROJECT_MANAGER").length;
}

/** افزودن یک یا چند عضو به پروژه — فقط مدیر پروژه. */
export async function addProjectMembers(
  projectId: string,
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const user = await requireUser();
  await requireProjectManager(projectId, user);

  let members: { userId: string; role: CanonicalProjectRole; teamId: string | null }[];
  try {
    const parsed = membersSchema.safeParse(JSON.parse(String(formData.get("members") || "[]")));
    if (!parsed.success) return { ok: false, error: "فهرست اعضا معتبر نیست." };
    members = parsed.data
      .map((m) => ({
        userId: m.userId,
        role: normalizeProjectRole(m.role),
        teamId: m.teamId && m.teamId !== "none" ? (m.teamId as string) : null,
      }))
      .filter((m): m is { userId: string; role: CanonicalProjectRole; teamId: string | null } => m.role !== "PENDING");
  } catch {
    return { ok: false, error: "فهرست اعضا معتبر نیست." };
  }
  if (members.length === 0) return { ok: false, error: "عضو معتبری انتخاب نشده است." };

  // اعتبارسنجی تیم انتخابی برای هر عضو — تعیین تیم هنگام افزودن اجباری است (v1.6.7)
  const requestedTeamIds = [...new Set(members.map((m) => m.teamId).filter((id): id is string => Boolean(id)))];
  const validTeams = requestedTeamIds.length
    ? await db.projectTeam.findMany({
        where: { projectId, id: { in: requestedTeamIds }, isActive: true },
        select: { id: true },
      })
    : [];
  const validTeamIds = new Set(validTeams.map((t) => t.id));
  if (members.some((m) => m.teamId && !validTeamIds.has(m.teamId))) {
    return { ok: false, error: "تیم انتخابی برای یکی از اعضا معتبر نیست." };
  }

  const userIds = [...new Set(members.map((m) => m.userId))];
  const validUsers = await db.user.findMany({
    where: { id: { in: userIds }, accountStatus: "ACTIVE" },
    select: { id: true, name: true, displayName: true },
  });
  const validIds = new Set(validUsers.map((u) => u.id));
  if (validIds.size !== userIds.length) {
    return { ok: false, error: "برخی کاربران انتخابی حساب فعال ندارند." };
  }

  const project = await db.project.findUnique({
    where: { id: projectId },
    select: { name: true },
  });
  if (!project) return { ok: false, error: "پروژه یافت نشد." };

  let added = 0;
  const actorSnapshot = await getActorSnapshot(user.id, projectId);
  for (const m of members) {
    if (!validIds.has(m.userId)) continue;
    const before = await db.projectMember.findUnique({
      where: { projectId_userId: { projectId, userId: m.userId } },
      select: { teamId: true, role: true },
    });
    const result = await db.projectMember.upsert({
      where: { projectId_userId: { projectId, userId: m.userId } },
      update: { role: m.role, isActive: true, removedAt: null, addedById: user.id, teamId: m.teamId },
      create: { projectId, userId: m.userId, role: m.role, isActive: true, addedById: user.id, teamId: m.teamId },
    });
    if (result) {
      added += 1;
      const memberUser = validUsers.find((u) => u.id === m.userId);
      await logActivity({
        projectId,
        type: "MEMBER_ADDED",
        entityType: "MEMBER",
        entityId: m.userId,
        teamId: m.teamId ?? "",
        title: `«${memberUser?.displayName || (memberUser?.name ?? "عضو")}» با نقش ${m.role === "PROJECT_MANAGER" ? "مدیر پروژه" : m.role === "EXECUTOR" ? "مجری" : "ناظر"} به پروژه اضافه شد`,
        actorId: user.id,
        actorName: actorSnapshot.name,
        actorJobTitle: actorSnapshot.jobTitle,
        actorProjectRole: actorSnapshot.projectRole,
      });
    }
  }

  for (const m of members) {
    if (!validIds.has(m.userId)) continue;
    await notifyUser({
      userId: m.userId,
      projectId,
      type: "ADDED_TO_PROJECT",
      title: "به پروژه اضافه شدید",
      body: `شما به پروژهٔ «${project.name}» اضافه شدید.`,
      link: `/projects/${projectId}`,
      dedupeKey: `ADDED_TO_PROJECT:${projectId}`,
    });
  }

  revalidatePath(`/projects/${projectId}`);
  revalidatePath("/");
  revalidatePath("/dashboard");
  return { ok: true, success: `${added} عضو به پروژه اضافه شد.` };
}

/** تغییر نقش عضو در پروژه — فقط مدیر پروژه؛ گارد آخرین مدیر پروژه. */
export async function changeMemberRole(
  projectId: string,
  userId: string,
  newRole: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    const user = await requireUser();
    await requireProjectManager(projectId, user);

    if (!ROLE_VALUES.includes(newRole as (typeof ROLE_VALUES)[number])) {
      return { ok: false, error: "نقش انتخابی معتبر نیست." };
    }
    const canonicalNewRole = normalizeProjectRole(newRole);
    if (canonicalNewRole === "PENDING") {
      return { ok: false, error: "نقش انتخابی معتبر نیست." };
    }

    const member = await db.projectMember.findUnique({
      where: { projectId_userId: { projectId, userId } },
      include: { user: { select: { name: true, displayName: true } } },
    });
    if (!member || !member.isActive) {
      return { ok: false, error: "عضو فعال یافت نشد." };
    }

    const wasPm = normalizeProjectRole(member.role) === "PROJECT_MANAGER";
    const willBePm = canonicalNewRole === "PROJECT_MANAGER";
    if (wasPm && !willBePm && (await activeProjectManagers(projectId)) <= 1) {
      return {
        ok: false,
        error: "آخرین مدیر پروژه قابل تنزل نیست؛ ابتدا مدیر پروژهٔ دیگری تعیین کنید.",
      };
    }

    await db.projectMember.update({
      where: { projectId_userId: { projectId, userId } },
      data: { role: canonicalNewRole },
    });

    await logActivity({
      projectId,
      type: "MEMBER_ROLE_CHANGED",
      entityType: "MEMBER",
      entityId: userId,
      beforeJson: JSON.stringify({ role: member.role }),
      afterJson: JSON.stringify({ role: canonicalNewRole }),
      title: `نقش «${member.user.displayName || member.user.name}» در پروژه تغییر کرد`,
      actorId: user.id,
      isPrivate: false,
    });

    await logSecurityEvent({
      type: "PROJECT_ROLE_CHANGED",
      userId,
      ip: await getClientIp(),
      detail: `project=${projectId}; from=${member.role}; to=${canonicalNewRole}; by=${user.id}`,
    });

    const proj = await db.project.findUnique({ where: { id: projectId }, select: { name: true } });
    await notifyUser({
      userId,
      projectId,
      type: "ROLE_CHANGED",
      title: "نقش شما در پروژه تغییر کرد",
      body: `نقش شما در «${proj?.name ?? "پروژه"}» تغییر کرد.`,
      link: `/projects/${projectId}`,
      dedupeKey: `ROLE_CHANGED:${projectId}`,
    });

    revalidatePath(`/projects/${projectId}`);
    revalidatePath("/");
    revalidatePath("/dashboard");
    return { ok: true };
  } catch {
    return { ok: false, error: "تغییر نقش انجام نشد." };
  }
}

/** حذف دسترسی عضو (حذف نرم) — فقط مدیر پروژه؛ گارد آخرین مدیر. */
export async function removeProjectMember(
  projectId: string,
  userId: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    const user = await requireUser();
    await requireProjectManager(projectId, user);

    const member = await db.projectMember.findUnique({
      where: { projectId_userId: { projectId, userId } },
      include: { user: { select: { name: true, displayName: true } } },
    });
    if (!member || !member.isActive) {
      return { ok: false, error: "عضو فعال یافت نشد." };
    }
    if (normalizeProjectRole(member.role) === "PROJECT_MANAGER" &&
        (await activeProjectManagers(projectId)) <= 1) {
      return {
        ok: false,
        error: "آخرین مدیر پروژه قابل حذف نیست؛ ابتدا مدیر پروژهٔ دیگری تعیین کنید.",
      };
    }

    await db.projectMember.update({
      where: { projectId_userId: { projectId, userId } },
      data: { isActive: false, removedAt: new Date() },
    });

    await logActivity({
      projectId,
      type: "MEMBER_REMOVED",
      entityType: "MEMBER",
      entityId: userId,
      title: `دسترسی «${member.user.displayName || member.user.name}» از پروژه حذف شد`,
      actorId: user.id,
    });

    await logSecurityEvent({
      type: "PROJECT_MEMBER_REMOVED",
      userId,
      ip: await getClientIp(),
      detail: `project=${projectId}; role=${member.role}; by=${user.id}`,
    });

    await notifyUser({
      userId,
      projectId,
      type: "REMOVED_FROM_PROJECT",
      title: "دسترسی شما از پروژه حذف شد",
      body: "دسترسی شما به یک پروژه توسط مدیر پروژه حذف شد. پیام‌ها و فعالیت‌های قبلی حفظ شده‌اند.",
      link: "/dashboard",
      dedupeKey: `REMOVED_FROM_PROJECT:${projectId}`,
    });

    revalidatePath(`/projects/${projectId}`);
    revalidatePath("/");
    revalidatePath("/dashboard");
    return { ok: true };
  } catch {
    return { ok: false, error: "حذف عضو انجام نشد." };
  }
}

/** بازگردانی عضو حذف‌شده — فقط مدیر پروژه. */
export async function restoreProjectMember(
  projectId: string,
  userId: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    const user = await requireUser();
    await requireProjectManager(projectId, user);

    const member = await db.projectMember.findUnique({
      where: { projectId_userId: { projectId, userId } },
    });
    if (!member) return { ok: false, error: "عضویت یافت نشد." };

    const active = await db.user.findUnique({
      where: { id: userId },
      select: { accountStatus: true },
    });
    if (active?.accountStatus !== "ACTIVE") {
      return { ok: false, error: "حساب این کاربر فعال نیست." };
    }

    await db.projectMember.update({
      where: { projectId_userId: { projectId, userId } },
      data: { isActive: true, removedAt: null },
    });

    await logActivity({
      projectId,
      type: "MEMBER_RESTORED",
      entityType: "MEMBER",
      entityId: userId,
      title: "عضویت یک کاربر بازگردانی شد",
      actorId: user.id,
    });

    revalidatePath(`/projects/${projectId}`);
    return { ok: true };
  } catch {
    return { ok: false, error: "بازگردانی عضو انجام نشد." };
  }
}

/** فهرست اعضای فعال پروژه برای انتخاب‌گر مسئول وظیفه و منشن (@username). */
export async function listProjectMembers(
  projectId: string
): Promise<{
  userId: string;
  name: string;
  username: string;
  jobTitle: string;
  roleLabel: string;
}[]> {
  const user = await requireUser();
  const { requireProjectAccess } = await import("@/lib/access");
  await requireProjectAccess(projectId, user);

  const rows = await db.projectMember.findMany({
    where: { projectId, isActive: true },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          displayName: true,
          username: true,
          jobTitle: true,
          accountStatus: true,
        },
      },
    },
  });
  return rows
    .filter((r) => r.user.accountStatus === "ACTIVE" && normalizeProjectRole(r.role) !== "PENDING")
    .map((r) => ({
      userId: r.user.id,
      name: r.user.displayName || r.user.name,
      username: r.user.username,
      jobTitle: r.user.jobTitle || "",
      roleLabel: normalizeProjectRole(r.role),
    }));
}
