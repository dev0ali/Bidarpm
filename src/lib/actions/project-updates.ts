"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireDeveloper } from "@/lib/session";
import { requireProjectOwner } from "@/lib/access";
import { logActivity, notifyProjectMembers } from "@/lib/notify";

const VALID_HEALTH_STATUSES = ["ON_TRACK", "AT_RISK", "OFF_TRACK", "NO_UPDATE"] as const;

const updateSchema = z.object({
  healthStatus: z.enum(VALID_HEALTH_STATUSES).default("ON_TRACK"),
  summary: z.string().trim().min(5, "خلاصه گزارش باید حداقل ۵ نویسه باشد").max(4000),
  completedItems: z.string().trim().max(4000).optional().default(""),
  inProgressItems: z.string().trim().max(4000).optional().default(""),
  nextSteps: z.string().trim().max(4000).optional().default(""),
  blockers: z.string().trim().max(2000).optional().default(""),
  clientNeeds: z.string().trim().max(2000).optional().default(""),
  deadlineNote: z.string().trim().max(1000).optional().default(""),
  isPublished: z.boolean().optional().default(false),
});

function revalidateUpdateViews(projectId: string) {
  revalidatePath(`/projects/${projectId}`);
  revalidatePath(`/client/projects/${projectId}`);
  revalidatePath("/dashboard");
  revalidatePath("/client");
  revalidatePath("/reports");
}

async function notifyClientOfPublishedUpdate(params: {
  projectId: string;
  actorId: string;
  hasClientNeeds: boolean;
}) {
  await notifyProjectMembers({
    projectId: params.projectId,
    actorId: params.actorId,
    onlyRoles: ["CLIENT"],
    type: "UPDATE_PUBLISHED",
    title: params.hasClientNeeds
      ? "گزارش هفتگی جدید منتشر شد (نیازمند نظر یا همکاری شما)"
      : "گزارش وضعیت هفتگی جدید منتشر شد",
    body: params.hasClientNeeds
      ? "لطفاً بخش نیازهای پروژه در گزارش هفتگی را بررسی کنید."
      : "جزئیات پیشرفت این هفته در صفحهٔ پروژه آماده مشاهده است.",
    link: `/projects/${params.projectId}?tab=logs`,
    clientLink: `/client/projects/${params.projectId}?tab=logs`,
  });
}

export async function createProjectUpdate(
  projectId: string,
  input: {
    healthStatus?: string;
    summary: string;
    completedItems?: string;
    inProgressItems?: string;
    nextSteps?: string;
    blockers?: string;
    clientNeeds?: string;
    deadlineNote?: string;
    isPublished?: boolean;
  }
): Promise<{ ok: boolean; error?: string }> {
  try {
    const user = await requireDeveloper();
    await requireProjectOwner(projectId, user);

    const parsed = updateSchema.safeParse({
      ...input,
      healthStatus: VALID_HEALTH_STATUSES.includes(
        input.healthStatus as (typeof VALID_HEALTH_STATUSES)[number]
      )
        ? input.healthStatus
        : "ON_TRACK",
    });

    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "اطلاعات گزارش هفتگی معتبر نیست.",
      };
    }

    const d = parsed.data;
    const now = new Date();

    await db.projectUpdate.create({
      data: {
        projectId,
        createdById: user.id,
        health: d.healthStatus,
        summary: d.summary,
        completedItems: d.completedItems,
        inProgressItems: d.inProgressItems,
        nextSteps: d.nextSteps,
        blockers: d.blockers,
        clientNeeds: d.clientNeeds,
        deadlineNote: d.deadlineNote,
        isPublished: d.isPublished,
        publishedAt: d.isPublished ? now : null,
      },
    });

    if (d.isPublished) {
      await db.project.update({
        where: { id: projectId },
        data: {
          healthStatus: d.healthStatus,
          healthUpdatedAt: now,
        },
      });
      await logActivity({
        projectId,
        type: "UPDATE_PUBLISHED",
        title: "گزارش وضعیت هفتگی در نمای نظارت منتشر شد",
        actorId: user.id,
        isPrivate: false,
      });
      await notifyClientOfPublishedUpdate({
        projectId,
        actorId: user.id,
        hasClientNeeds: Boolean(d.clientNeeds.trim()),
      });
    } else {
      await logActivity({
        projectId,
        type: "UPDATE_DRAFT_SAVED",
        title: "پیش‌نویس گزارش هفتگی ذخیره شد",
        actorId: user.id,
        isPrivate: true,
      });
    }

    revalidateUpdateViews(projectId);
    return { ok: true };
  } catch {
    return { ok: false, error: "ذخیرهٔ گزارش هفتگی انجام نشد." };
  }
}

export async function updateProjectUpdate(
  projectId: string,
  updateId: string,
  input: {
    healthStatus?: string;
    summary: string;
    completedItems?: string;
    inProgressItems?: string;
    nextSteps?: string;
    blockers?: string;
    clientNeeds?: string;
    deadlineNote?: string;
    isPublished?: boolean;
  }
): Promise<{ ok: boolean; error?: string }> {
  try {
    const user = await requireDeveloper();
    await requireProjectOwner(projectId, user);

    const existing = await db.projectUpdate.findFirst({
      where: { id: updateId, projectId },
    });
    if (!existing) return { ok: false, error: "گزارش یافت نشد." };

    const parsed = updateSchema.safeParse({
      ...input,
      healthStatus: VALID_HEALTH_STATUSES.includes(
        input.healthStatus as (typeof VALID_HEALTH_STATUSES)[number]
      )
        ? input.healthStatus
        : existing.health,
      isPublished: input.isPublished ?? existing.isPublished,
    });
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "مقادیر گزارش معتبر نیست.",
      };
    }

    const d = parsed.data;
    const now = new Date();

    let nextHistoryJson = existing.editHistoryJson || "[]";
    if (existing.isPublished) {
      let arr: unknown[] = [];
      try {
        const prev = JSON.parse(existing.editHistoryJson || "[]");
        if (Array.isArray(prev)) arr = prev;
      } catch {
        arr = [];
      }
      arr.unshift({
        editedAt: now.toISOString(),
        healthStatus: existing.health,
        summary: existing.summary,
        completedItems: existing.completedItems,
        inProgressItems: existing.inProgressItems,
        nextSteps: existing.nextSteps,
        blockers: existing.blockers,
        clientNeeds: existing.clientNeeds,
        deadlineNote: existing.deadlineNote,
      });
      nextHistoryJson = JSON.stringify(arr.slice(0, 15));
    }

    const becamePublished = !existing.isPublished && d.isPublished;

    await db.projectUpdate.update({
      where: { id: updateId },
      data: {
        health: d.healthStatus,
        summary: d.summary,
        completedItems: d.completedItems,
        inProgressItems: d.inProgressItems,
        nextSteps: d.nextSteps,
        blockers: d.blockers,
        clientNeeds: d.clientNeeds,
        deadlineNote: d.deadlineNote,
        isPublished: d.isPublished,
        publishedAt: d.isPublished ? existing.publishedAt ?? now : null,
        editHistoryJson: nextHistoryJson,
      },
    });

    if (d.isPublished) {
      await db.project.update({
        where: { id: projectId },
        data: {
          healthStatus: d.healthStatus,
          healthUpdatedAt: now,
        },
      });
    }

    if (becamePublished) {
      await logActivity({
        projectId,
        type: "UPDATE_PUBLISHED",
        title: "گزارش وضعیت هفتگی منتشر شد",
        actorId: user.id,
        isPrivate: false,
      });
      await notifyClientOfPublishedUpdate({
        projectId,
        actorId: user.id,
        hasClientNeeds: Boolean(d.clientNeeds.trim()),
      });
    }

    revalidateUpdateViews(projectId);
    return { ok: true };
  } catch {
    return { ok: false, error: "ویرایش گزارش هفتگی انجام نشد." };
  }
}

export async function publishProjectUpdate(
  projectId: string,
  updateId: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    const user = await requireDeveloper();
    await requireProjectOwner(projectId, user);

    const existing = await db.projectUpdate.findFirst({
      where: { id: updateId, projectId },
    });
    if (!existing) return { ok: false, error: "گزارش یافت نشد." };

    const now = new Date();
    const nextPublished = !existing.isPublished;

    await db.projectUpdate.update({
      where: { id: updateId },
      data: {
        isPublished: nextPublished,
        publishedAt: nextPublished ? existing.publishedAt ?? now : null,
      },
    });

    if (nextPublished) {
      await db.project.update({
        where: { id: projectId },
        data: {
          healthStatus: existing.health,
          healthUpdatedAt: now,
        },
      });
      await logActivity({
        projectId,
        type: "UPDATE_PUBLISHED",
        title: "گزارش وضعیت هفتگی منتشر شد",
        actorId: user.id,
        isPrivate: false,
      });
      await notifyClientOfPublishedUpdate({
        projectId,
        actorId: user.id,
        hasClientNeeds: Boolean(existing.clientNeeds.trim()),
      });
    }

    revalidateUpdateViews(projectId);
    return { ok: true };
  } catch {
    return { ok: false, error: "تغییر وضعیت انتشار انجام نشد." };
  }
}

export async function deleteProjectUpdate(
  projectId: string,
  updateId: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    const user = await requireDeveloper();
    await requireProjectOwner(projectId, user);
    await db.projectUpdate.deleteMany({ where: { id: updateId, projectId } });
    revalidateUpdateViews(projectId);
    return { ok: true };
  } catch {
    return { ok: false, error: "حذف گزارش انجام نشد." };
  }
}
