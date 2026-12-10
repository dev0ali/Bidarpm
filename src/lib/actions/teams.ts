"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { requireSiteAdmin, logAdminEvent } from "@/lib/admin";
import type { ActionState } from "@/lib/actions/auth";

/** ایجاد تیم/دپارتمان — فقط مدیر سامانه. */
export async function createTeam(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const actor = await requireUser();
  await requireSiteAdmin(actor);

  const name = String(formData.get("name") || "").trim();
  const description = String(formData.get("description") || "").trim().slice(0, 300);
  if (name.length < 2) return { ok: false, error: "نام تیم باید حداقل ۲ حرف باشد." };

  const clash = await db.team.findUnique({ where: { name } });
  if (clash) return { ok: false, error: "تیمی با این نام از قبل وجود دارد." };

  const team = await db.team.create({ data: { name, description } });
  await logAdminEvent({
    actorId: actor.id,
    actionType: "TEAM_CREATED",
    targetType: "team",
    targetId: team.id,
    detail: name,
  });

  revalidatePath("/admin/teams");
  return { ok: true, success: `تیم «${name}» ساخته شد.` };
}

/** ویرایش نام و توضیح تیم + فعال/غیرفعال‌سازی. */
export async function updateTeam(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const actor = await requireUser();
  await requireSiteAdmin(actor);

  const teamId = String(formData.get("teamId") || "");
  const name = String(formData.get("name") || "").trim();
  const description = String(formData.get("description") || "").trim().slice(0, 300);
  const isActive = formData.get("isActive") === "1";
  if (name.length < 2) return { ok: false, error: "نام تیم باید حداقل ۲ حرف باشد." };

  const team = await db.team.findUnique({ where: { id: teamId } });
  if (!team) return { ok: false, error: "تیم یافت نشد." };

  if (name !== team.name) {
    const clash = await db.team.findUnique({ where: { name } });
    if (clash) return { ok: false, error: "تیمی با این نام از قبل وجود دارد." };
  }

  await db.team.update({
    where: { id: teamId },
    data: { name, description, isActive },
  });
  await logAdminEvent({
    actorId: actor.id,
    actionType: "TEAM_UPDATED",
    targetType: "team",
    targetId: teamId,
    detail: name,
  });

  revalidatePath("/admin/teams");
  return { ok: true, success: "تیم به‌روزرسانی شد." };
}

/** افزودن عضو به تیم. */
export async function addTeamMember(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const actor = await requireUser();
  await requireSiteAdmin(actor);

  const teamId = String(formData.get("teamId") || "");
  const userId = String(formData.get("userId") || "");
  if (!teamId || !userId) return { ok: false, error: "تیم یا کاربر انتخاب نشده است." };

  const [team, user] = await Promise.all([
    db.team.findUnique({ where: { id: teamId } }),
    db.user.findUnique({ where: { id: userId, accountStatus: "ACTIVE" } }),
  ]);
  if (!team) return { ok: false, error: "تیم یافت نشد." };
  if (!user) return { ok: false, error: "کاربر فعال یافت نشد." };

  await db.teamMember.upsert({
    where: { teamId_userId: { teamId, userId } },
    update: {},
    create: { teamId, userId },
  });
  await logAdminEvent({
    actorId: actor.id,
    actionType: "TEAM_MEMBER_ADDED",
    targetType: "team",
    targetId: teamId,
    detail: user.email,
  });

  revalidatePath("/admin/teams");
  return { ok: true, success: `«${user.displayName || user.name}» به تیم اضافه شد.` };
}

/** حذف عضویت از تیم — تاریخچه حفظ می‌شود؛ فقط رابطه حذف می‌شود. */
export async function removeTeamMember(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const actor = await requireUser();
  await requireSiteAdmin(actor);

  const teamId = String(formData.get("teamId") || "");
  const userId = String(formData.get("userId") || "");

  await db.teamMember.deleteMany({ where: { teamId, userId } });
  await logAdminEvent({
    actorId: actor.id,
    actionType: "TEAM_MEMBER_REMOVED",
    targetType: "team",
    targetId: teamId,
    detail: userId,
  });

  revalidatePath("/admin/teams");
  return { ok: true, success: "عضو از تیم حذف شد." };
}
