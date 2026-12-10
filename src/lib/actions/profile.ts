"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { rateLimit } from "@/lib/rate-limit";
import type { ActionState } from "@/lib/actions/auth";

const USERNAME_RE = /^[a-zA-Z0-9._-]{3,30}$/;

/** ویرایش پروفایل خود کاربر — نام نمایشی، نام کاربری، عنوان شغلی، دپارتمان و توضیح کوتاه. */
export async function updateMyProfile(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const user = await requireUser();

  const limit = await rateLimit(`profile-update:${user.id}`, 10, 15 * 60 * 1000);
  if (!limit.ok) {
    return { ok: false, error: "تعداد تلاش‌ها زیاد بوده؛ کمی بعد دوباره تلاش کنید." };
  }

  const displayName = String(formData.get("displayName") || "").trim();
  const username = String(formData.get("username") || "").trim().toLowerCase();
  const jobTitle = String(formData.get("jobTitle") || "").trim().slice(0, 100);
  const bio = String(formData.get("bio") || "").trim().slice(0, 300);
  const departmentIdRaw = String(formData.get("departmentId") || "").trim();
  const departmentId =
    departmentIdRaw && departmentIdRaw !== "NONE" ? departmentIdRaw : null;

  if (displayName && displayName.length < 2) {
    return { ok: false, error: "نام نمایشی باید حداقل ۲ حرف باشد." };
  }
  if (!USERNAME_RE.test(username)) {
    return {
      ok: false,
      error: "نام کاربری باید ۳ تا ۳۰ کاراکتر انگلیسی، عدد، نقطه، خط تیره یا زیرخط باشد.",
    };
  }
  if (departmentId) {
    const team = await db.team.findUnique({ where: { id: departmentId } });
    if (!team) return { ok: false, error: "دپارتمان انتخابی معتبر نیست." };
  }

  const clash = await db.user.findUnique({ where: { username } });
  if (clash && clash.id !== user.id) {
    return { ok: false, error: "این نام کاربری قبلاً گرفته شده است." };
  }

  await db.user.update({
    where: { id: user.id },
    data: { displayName, username, jobTitle, bio, departmentId },
  });

  revalidatePath("/profile");
  revalidatePath("/people");
  revalidatePath("/settings");
  return { ok: true, success: "پروفایل شما ذخیره شد." };
}
