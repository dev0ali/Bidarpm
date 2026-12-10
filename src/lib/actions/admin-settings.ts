"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/session";
import { requireSiteAdmin, logAdminEvent } from "@/lib/admin";
import {
  setSetting,
  allowMemberProjectCreation,
  getSupportContact,
  sanitizeSupportContact,
} from "@/lib/settings";
import type { ActionState } from "@/lib/actions/auth";

/** تنظیمات عمومی سامانه — فقط مدیر سامانه (v1.5، فاز ۷). */
export async function saveGeneralSettings(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const actor = await requireUser();
  await requireSiteAdmin(actor);

  const allowCreate = formData.get("allowMemberProjectCreation") === "on";
  const maxFileMb = Math.max(1, Math.min(200, Number(formData.get("maxFileMb") || 25)));
  const maxArchiveMb = Math.max(1, Math.min(500, Number(formData.get("maxArchiveMb") || 50)));
  const maxFilesPerMessage = Math.max(1, Math.min(50, Number(formData.get("maxFilesPerMessage") || 10)));
  const supportContact = sanitizeSupportContact(String(formData.get("supportContact") || ""));

  await setSetting("ALLOW_MEMBER_PROJECT_CREATION", allowCreate ? "true" : "false");
  await setSetting("MAX_FILE_MB", String(maxFileMb));
  await setSetting("MAX_ARCHIVE_MB", String(maxArchiveMb));
  await setSetting("MAX_FILES_PER_MESSAGE", String(maxFilesPerMessage));
  await setSetting("SUPPORT_CONTACT", supportContact);

  await logAdminEvent({
    actorId: actor.id,
    actionType: "SETTINGS_UPDATED",
    targetType: "settings",
    targetId: "general",
    detail: `project-creation=${allowCreate ? "on" : "off"}, file=${maxFileMb}MB, support=${supportContact ? "set" : "clear"}`,
  });

  revalidatePath("/admin/settings");
  return { ok: true, success: "تنظیمات عمومی ذخیره شد." };
}

export async function getGeneralSettings(): Promise<{
  allowMemberProjectCreation: boolean;
  maxFileMb: number;
  maxArchiveMb: number;
  maxFilesPerMessage: number;
  supportContact: string;
}> {
  const actor = await requireUser();
  await requireSiteAdmin(actor);
  const { fileLimits } = await import("@/lib/settings");
  const limits = await fileLimits();
  return {
    allowMemberProjectCreation: await allowMemberProjectCreation(),
    maxFileMb: limits.maxFileMb,
    maxArchiveMb: limits.maxArchiveMb,
    maxFilesPerMessage: limits.maxPerMessage,
    supportContact: await getSupportContact(),
  };
}

/** بایگانی/بازگردانی پروژه از پنل Admin — با ثبت رویداد مدیریتی. */
export async function adminSetProjectArchived(
  projectId: string,
  archived: boolean
): Promise<{ ok: boolean; error?: string }> {
  const actor = await requireUser();
  await requireSiteAdmin(actor);

  const project = await db_project(projectId);
  if (!project) return { ok: false, error: "پروژه یافت نشد." };

  const { db } = await import("@/lib/db");
  await db.project.update({
    where: { id: projectId },
    data: {
      status: archived ? "ARCHIVED" : "ACTIVE",
      archivedAt: archived ? new Date() : null,
    },
  });

  await logAdminEvent({
    actorId: actor.id,
    actionType: archived ? "PROJECT_ARCHIVED" : "PROJECT_RESTORED",
    targetType: "project",
    targetId: projectId,
    detail: project.name,
  });

  revalidatePath("/admin/projects");
  revalidatePath("/admin");
  return { ok: true };
}

async function db_project(projectId: string) {
  const { db } = await import("@/lib/db");
  return db.project.findUnique({ where: { id: projectId }, select: { name: true } });
}
