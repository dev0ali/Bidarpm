"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { requireProjectAccess } from "@/lib/access";
import { isoToDate } from "@/lib/format";
import { logActivity, notifyProjectMembers } from "@/lib/notify";
import { normalizeProjectRole } from "@/lib/project-roles";
import { validateMilestoneInput } from "@/lib/workflow-helpers";

const VALID_MILESTONE_STATUSES = ["PLANNED", "IN_PROGRESS", "COMPLETED"] as const;

const milestoneSchema = z.object({
  title: z.string().trim().min(2, "عنوان نقطه عطف را وارد کنید").max(200),
  description: z.string().trim().max(2000).optional().default(""),
  dueDate: z.string().optional().default(""),
  status: z.enum(VALID_MILESTONE_STATUSES).default("PLANNED"),
  isPrivate: z.boolean().optional().default(false),
  requiresApproval: z.boolean().optional().default(false),
  ownerId: z.string().optional().default(""),
});

function revalidateMilestoneViews(projectId: string) {
  revalidatePath(`/projects/${projectId}`);
  revalidatePath(`/client/projects/${projectId}`);
  revalidatePath("/calendar");
  revalidatePath("/dashboard");
  revalidatePath("/client");
}

async function ensureNotPaused(projectId: string): Promise<string | null> {
  const project = await db.project.findUnique({
    where: { id: projectId },
    select: { status: true, suspensionReason: true },
  });
  if (project?.status === "PAUSED") {
    return `این پروژه متوقف موقت است و تغییر برنامه‌ریزی در آن قفل شده.${project.suspensionReason ? ` دلیل: ${project.suspensionReason}` : ""}`;
  }
  return null;
}

async function resolveValidOwnerId(
  projectId: string,
  ownerId: string | undefined,
  fallbackUserId: string
): Promise<string | null> {
  const candidate = ownerId?.trim();
  if (!candidate || candidate === "NONE") return fallbackUserId;
  const member = await db.projectMember.findFirst({
    where: { projectId, userId: candidate, isActive: true },
    select: { userId: true, role: true, user: { select: { accountStatus: true } } },
  });
  if (!member || member.user.accountStatus !== "ACTIVE") return null;
  if (normalizeProjectRole(member.role) === "PENDING") return null;
  return member.userId;
}

async function resolveValidProjectTaskIds(
  projectId: string,
  rawIds: string[]
): Promise<string[]> {
  const uniqueIds = Array.from(new Set(rawIds.map((id) => id.trim()).filter(Boolean)));
  if (uniqueIds.length === 0) return [];
  const rows = await db.task.findMany({
    where: {
      id: { in: uniqueIds },
      projectId,
      type: { notIn: ["EPIC", "SUBTASK"] },
      parentTaskId: null,
    },
    select: { id: true },
  });
  return rows.map((r) => r.id);
}

export async function createMilestone(
  projectId: string,
  input: {
    title: string;
    description?: string;
    dueDate?: string;
    status?: string;
    isPrivate?: boolean;
    ownerId?: string;
    requiresApproval?: boolean;
    linkedTaskIds?: string[];
  }
): Promise<{ ok: boolean; error?: string; id?: string }> {
  try {
    const user = await requireUser();
    const access = await requireProjectAccess(projectId, user);
    if (!access.can("managePlanning")) {
      return { ok: false, error: "دسترسی مدیریت نقاط عطف را ندارید." };
    }
    const pausedErr = await ensureNotPaused(projectId);
    if (pausedErr) return { ok: false, error: pausedErr };

    const validTaskIds = await resolveValidProjectTaskIds(
      projectId,
      input.linkedTaskIds ?? []
    );
    const milestoneValidation = validateMilestoneInput({
      title: input.title ?? "",
      linkedTaskIds: validTaskIds,
    });
    if (!milestoneValidation.ok) {
      return { ok: false, error: milestoneValidation.error };
    }

    const parsed = milestoneSchema.safeParse({
      ...input,
      status: VALID_MILESTONE_STATUSES.includes(
        input.status as (typeof VALID_MILESTONE_STATUSES)[number]
      )
        ? input.status
        : "PLANNED",
    });
    if (!parsed.success) {
      return { ok: false, error: "عنوان نقطه عطف باید حداقل ۲ نویسه باشد." };
    }

    const resolvedOwnerId = await resolveValidOwnerId(
      projectId,
      parsed.data.ownerId,
      user.id
    );
    if (parsed.data.ownerId && !resolvedOwnerId) {
      return { ok: false, error: "مسئول انتخاب‌شده عضو فعال این پروژه نیست." };
    }

    const maxPos = await db.milestone.aggregate({
      where: { projectId },
      _max: { position: true },
    });

    const created = await db.$transaction(async (tx) => {
      const m = await tx.milestone.create({
        data: {
          projectId,
          title: parsed.data.title,
          description: parsed.data.description,
          dueDate: parsed.data.dueDate ? isoToDate(parsed.data.dueDate) : null,
          status: parsed.data.status,
          isPrivate: parsed.data.isPrivate,
          ownerId: resolvedOwnerId,
          requiresApproval: parsed.data.requiresApproval,
          position: (maxPos._max.position ?? -1) + 1,
        },
      });
      await tx.task.updateMany({
        where: { id: { in: validTaskIds }, projectId },
        data: { milestoneId: m.id },
      });
      return m;
    });

    await logActivity({
      projectId,
      type: "MILESTONE_CREATED",
      entityType: "MILESTONE",
      entityId: created.id,
      title: `نقطه عطف «${parsed.data.title}» ثبت شد`,
      detail: `${validTaskIds.length} وظیفه متصل شد`,
      actorId: user.id,
      isPrivate: parsed.data.isPrivate,
    });

    revalidateMilestoneViews(projectId);
    return { ok: true, id: created.id };
  } catch {
    return { ok: false, error: "ثبت نقطه عطف انجام نشد." };
  }
}

export async function updateMilestone(
  projectId: string,
  milestoneId: string,
  input: {
    title?: string;
    description?: string;
    dueDate?: string;
    status?: string;
    isPrivate?: boolean;
    ownerId?: string;
    requiresApproval?: boolean;
    linkedTaskIds?: string[];
  }
): Promise<{ ok: boolean; error?: string }> {
  try {
    const user = await requireUser();
    const access = await requireProjectAccess(projectId, user);
    if (!access.can("managePlanning")) {
      return { ok: false, error: "دسترسی ویرایش نقطه عطف را ندارید." };
    }
    const pausedErr = await ensureNotPaused(projectId);
    if (pausedErr) return { ok: false, error: pausedErr };

    const existing = await db.milestone.findFirst({
      where: { id: milestoneId, projectId },
    });
    if (!existing) return { ok: false, error: "نقطه عطف یافت نشد." };

    const nextTitle = input.title !== undefined ? input.title.trim() : existing.title;
    if (nextTitle.length < 2) {
      return { ok: false, error: "عنوان نقطه عطف معتبر نیست." };
    }

    let validTaskIds: string[] | null = null;
    if (input.linkedTaskIds !== undefined) {
      validTaskIds = await resolveValidProjectTaskIds(projectId, input.linkedTaskIds);
      const check = validateMilestoneInput({
        title: nextTitle,
        linkedTaskIds: validTaskIds,
      });
      if (!check.ok) {
        return { ok: false, error: check.error };
      }
    }

    let nextOwnerId = existing.ownerId;
    if (input.ownerId !== undefined) {
      const candidate = input.ownerId.trim();
      if (!candidate || candidate === "NONE") {
        nextOwnerId = null;
      } else {
        const resolved = await resolveValidOwnerId(projectId, candidate, user.id);
        if (!resolved) {
          return { ok: false, error: "مسئول انتخاب‌شده عضو فعال این پروژه نیست." };
        }
        nextOwnerId = resolved;
      }
    }

    const nextStatus =
      input.status &&
      VALID_MILESTONE_STATUSES.includes(
        input.status as (typeof VALID_MILESTONE_STATUSES)[number]
      )
        ? input.status
        : existing.status;

    const nextPrivate =
      input.isPrivate !== undefined ? input.isPrivate : existing.isPrivate;
    const nextRequiresApproval =
      input.requiresApproval !== undefined
        ? input.requiresApproval
        : existing.requiresApproval;

    const resetApproval =
      nextStatus !== "COMPLETED" ||
      !nextRequiresApproval ||
      (input.requiresApproval === true && !existing.requiresApproval);

    await db.$transaction(async (tx) => {
      await tx.milestone.update({
        where: { id: milestoneId },
        data: {
          title: nextTitle.slice(0, 200),
          description:
            input.description !== undefined
              ? input.description.trim().slice(0, 2000)
              : existing.description,
          dueDate:
            input.dueDate !== undefined
              ? input.dueDate
                ? isoToDate(input.dueDate)
                : null
              : existing.dueDate,
          status: nextStatus,
          isPrivate: nextPrivate,
          ownerId: nextOwnerId,
          requiresApproval: nextRequiresApproval,
          ...(resetApproval ? { approvedAt: null, approvedById: null } : {}),
        },
      });

      if (validTaskIds !== null) {
        await tx.task.updateMany({
          where: {
            projectId,
            milestoneId,
            id: { notIn: validTaskIds },
          },
          data: { milestoneId: null },
        });
        await tx.task.updateMany({
          where: {
            projectId,
            id: { in: validTaskIds },
          },
          data: { milestoneId },
        });
      }
    });

    if (existing.status !== nextStatus && nextStatus === "COMPLETED") {
      await logActivity({
        projectId,
        type: "MILESTONE_COMPLETED",
        entityType: "MILESTONE",
        entityId: milestoneId,
        title: `نقطه عطف «${nextTitle}» تکمیل شد`,
        actorId: user.id,
        isPrivate: nextPrivate,
      });
    } else {
      await logActivity({
        projectId,
        type: "MILESTONE_UPDATED",
        entityType: "MILESTONE",
        entityId: milestoneId,
        title: `نقطه عطف «${nextTitle}» به‌روزرسانی شد`,
        actorId: user.id,
        isPrivate: nextPrivate,
      });
    }

    revalidateMilestoneViews(projectId);
    return { ok: true };
  } catch {
    return { ok: false, error: "ذخیره نقطه عطف انجام نشد." };
  }
}

export async function approveMilestone(
  projectId: string,
  milestoneId: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    const user = await requireUser();
    const access = await requireProjectAccess(projectId, user);
    if (!access.can("decideReview")) {
      return { ok: false, error: "فقط مدیر پروژه یا ناظر می‌تواند نقطه عطف را تأیید کند." };
    }
    const pausedErr = await ensureNotPaused(projectId);
    if (pausedErr) return { ok: false, error: pausedErr };

    const milestone = await db.milestone.findFirst({
      where: { id: milestoneId, projectId },
    });
    if (!milestone) return { ok: false, error: "نقطه عطف یافت نشد." };
    if (milestone.isPrivate && !access.can("viewPrivate")) {
      return { ok: false, error: "نقطه عطف یافت نشد." };
    }
    if (milestone.ownerId && milestone.ownerId === user.id) {
      return {
        ok: false,
        error: "مسئول یا ثبت‌کنندهٔ نقطه عطف نمی‌تواند خودش تأیید نهایی را ثبت کند.",
      };
    }
    if (milestone.approvedAt) {
      return { ok: false, error: "این نقطه عطف قبلاً تأیید شده است." };
    }

    await db.milestone.update({
      where: { id: milestoneId },
      data: {
        requiresApproval: true,
        approvedAt: new Date(),
        approvedById: user.id,
        status: "COMPLETED",
      },
    });

    await logActivity({
      projectId,
      type: "MILESTONE_APPROVED",
      entityType: "MILESTONE",
      entityId: milestoneId,
      title: `نقطه عطف «${milestone.title}» تأیید رسمی شد`,
      actorId: user.id,
      isPrivate: milestone.isPrivate,
    });

    await notifyProjectMembers({
      projectId,
      actorId: user.id,
      type: "MILESTONE_APPROVED",
      title: `نقطه عطف «${milestone.title}» تأیید شد`,
      link: `/projects/${projectId}?tab=roadmap`,
      clientLink: `/client/projects/${projectId}?tab=roadmap`,
    });

    revalidateMilestoneViews(projectId);
    return { ok: true };
  } catch {
    return { ok: false, error: "ثبت تأیید نقطه عطف انجام نشد." };
  }
}

export async function deleteMilestone(
  projectId: string,
  milestoneId: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    const user = await requireUser();
    const access = await requireProjectAccess(projectId, user);
    if (!access.can("managePlanning")) {
      return { ok: false, error: "دسترسی حذف نقطه عطف را ندارید." };
    }
    const pausedErr = await ensureNotPaused(projectId);
    if (pausedErr) return { ok: false, error: pausedErr };

    const existing = await db.milestone.findFirst({
      where: { id: milestoneId, projectId },
      select: { id: true, title: true, isPrivate: true },
    });
    if (!existing) return { ok: false, error: "نقطه عطف یافت نشد." };

    await db.$transaction([
      db.task.updateMany({
        where: { projectId, milestoneId },
        data: { milestoneId: null },
      }),
      db.milestone.deleteMany({ where: { id: milestoneId, projectId } }),
    ]);

    await logActivity({
      projectId,
      type: "MILESTONE_DELETED",
      entityType: "MILESTONE",
      entityId: milestoneId,
      title: `نقطه عطف «${existing.title}» حذف شد`,
      actorId: user.id,
      isPrivate: existing.isPrivate,
    });

    revalidateMilestoneViews(projectId);
    return { ok: true };
  } catch {
    return { ok: false, error: "حذف نقطه عطف انجام نشد." };
  }
}
