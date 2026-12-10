"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireDeveloper } from "@/lib/session";
import { requireProjectOwner } from "@/lib/access";
import { logActivity, notifyProjectMembers } from "@/lib/notify";
import { isoToDate } from "@/lib/format";
import type { ActionState } from "@/lib/actions/auth";

async function assertOwner(projectId: string) {
  const user = await requireDeveloper();
  await requireProjectOwner(projectId, user);
  return user;
}

export async function createDailyLog(
  projectId: string,
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const user = await assertOwner(projectId);
  const doneText = String(formData.get("doneText") || "").trim();
  const nextText = String(formData.get("nextText") || "").trim();
  const blockerText = String(formData.get("blockerText") || "").trim();
  const logDateRaw = String(formData.get("logDate") || "").trim();
  const publish = formData.get("publish") === "on";

  if (doneText.length < 3) {
    return { ok: false, error: "وظایف انجام‌شدهٔ امروز را بنویسید." };
  }

  const parsedLogDate = isoToDate(logDateRaw) ?? new Date();

  const createdLog = await db.dailyLog.create({
    data: {
      projectId,
      doneText,
      nextText,
      blockerText,
      logDate: parsedLogDate,
      isPublished: publish,
      createdById: user.id,
    },
  });

  if (publish) {
    await logActivity({
      projectId,
      type: "LOG_PUBLISHED",
      title: "گزارش روزانه منتشر شد",
      actorId: user.id,
    });
    await notifyProjectMembers({
      projectId,
      actorId: user.id,
      type: "LOG_PUBLISHED",
      title: "گزارش روزانهٔ جدید منتشر شد",
      link: `/projects/${projectId}?tab=logs&log=${createdLog.id}`,
      clientLink: `/client/projects/${projectId}?tab=logs&log=${createdLog.id}`,
    });
  } else {
    await logActivity({
      projectId,
      type: "LOG_CREATED",
      title: "پیش‌نویس گزارش روزانه ثبت شد",
      actorId: user.id,
      isPrivate: true,
    });
  }

  revalidatePath(`/projects/${projectId}`);
  revalidatePath(`/client/projects/${projectId}`);
  revalidatePath("/dashboard");
  return { ok: true, success: publish ? "گزارش منتشر شد." : "پیش‌نویس ذخیره شد." };
}

export async function updateDailyLog(
  projectId: string,
  logId: string,
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const user = await assertOwner(projectId);
  const existing = await db.dailyLog.findFirst({ where: { id: logId, projectId } });
  if (!existing) return { ok: false, error: "گزارش یافت نشد." };

  const doneText = String(formData.get("doneText") || "").trim();
  const nextText = String(formData.get("nextText") || "").trim();
  const blockerText = String(formData.get("blockerText") || "").trim();
  const logDateRaw = String(formData.get("logDate") || "").trim();

  if (doneText.length < 3) {
    return { ok: false, error: "متن وظایف انجام‌شده باید حداقل ۳ نویسه باشد." };
  }

  const parsedLogDate = isoToDate(logDateRaw) ?? existing.logDate;

  await db.dailyLog.update({
    where: { id: existing.id },
    data: {
      doneText,
      nextText,
      blockerText,
      logDate: parsedLogDate,
    },
  });

  await logActivity({
    projectId,
    type: "LOG_UPDATED",
    title: existing.isPublished ? "یک گزارش منتشرشده اصلاح شد" : "پیش‌نویس گزارش روزانه ویرایش شد",
    actorId: user.id,
    isPrivate: !existing.isPublished,
  });

  revalidatePath(`/projects/${projectId}`);
  revalidatePath(`/client/projects/${projectId}`);
  revalidatePath("/dashboard");
  return { ok: true, success: "گزارش روزانه به‌روزرسانی شد." };
}

export async function toggleLogPublished(
  projectId: string,
  logId: string
): Promise<void> {
  const user = await assertOwner(projectId);
  const log = await db.dailyLog.findFirst({ where: { id: logId, projectId } });
  if (!log) return;

  const next = !log.isPublished;
  await db.dailyLog.update({ where: { id: log.id }, data: { isPublished: next } });

  if (next) {
    await logActivity({
      projectId,
      type: "LOG_PUBLISHED",
      title: "گزارش روزانه منتشر شد",
      actorId: user.id,
    });
    await notifyProjectMembers({
      projectId,
      actorId: user.id,
      type: "LOG_PUBLISHED",
      title: "گزارش روزانهٔ جدید منتشر شد",
      link: `/projects/${projectId}?tab=logs&log=${log.id}`,
      clientLink: `/client/projects/${projectId}?tab=logs&log=${log.id}`,
    });
  }

  revalidatePath(`/projects/${projectId}`);
  revalidatePath(`/client/projects/${projectId}`);
  revalidatePath("/dashboard");
}

export async function deleteDailyLog(
  projectId: string,
  logId: string
): Promise<void> {
  const user = await assertOwner(projectId);
  const log = await db.dailyLog.findFirst({ where: { id: logId, projectId } });
  if (!log) return;
  await db.dailyLog.delete({ where: { id: log.id } });
  await logActivity({
    projectId,
    type: "LOG_DELETED",
    title: "یک گزارش روزانه حذف شد",
    actorId: user.id,
    isPrivate: true,
  });
  revalidatePath(`/projects/${projectId}`);
  revalidatePath(`/client/projects/${projectId}`);
  revalidatePath("/dashboard");
}
