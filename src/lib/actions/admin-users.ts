"use server";

// BDR-169-22 (v1.6.9) — ساخت کاربر توسط مدیر سامانه با فرم سه‌مرحله‌ای.
// رمز موقت فقط سمت سرور ساخته می‌شود، یک‌بار در نتیجهٔ اکشن برمی‌گردد و
// هرگز در لاگ، AdminAuditEvent یا پیام‌های رابط ثبت نمی‌شود.

import { revalidatePath } from "next/cache";
import crypto from "node:crypto";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { requireSiteAdmin, logAdminEvent } from "@/lib/admin";
import { normalizeProjectRole, type ProjectRole } from "@/lib/project-roles";
import type { ActionState } from "@/lib/actions/auth";
import { generateTempPassword } from "@/lib/password-temp";

export type CreateUserState = ActionState & {
  tempPassword?: string;
  userEmail?: string;
};

const createSchema = z.object({
  name: z.string().trim().min(2, "نام باید حداقل ۲ حرف باشد"),
  email: z.email("ایمیل معتبر وارد کنید"),
  username: z.string().trim().max(30, "نام کاربری حداکثر ۳۰ حرف است").optional().default(""),
  jobTitle: z.string().trim().max(100, "سمت شغلی حداکثر ۱۰۰ حرف است").optional().default(""),
  globalRole: z.enum(["MEMBER", "SITE_ADMIN"]).optional().default("MEMBER"),
  projectId: z.string().optional().default(""),
  projectRole: z.enum(["PROJECT_MANAGER", "OBSERVER", "EXECUTOR"]).optional(),
});

async function uniqueUsername(email: string): Promise<string> {
  const localPart = email.split("@")[0].replace(/[^a-zA-Z0-9._-]/g, "").slice(0, 30);
  let username = localPart || `user${Date.now().toString(36)}`;
  for (let attempt = 0; attempt < 8; attempt++) {
    const clash = await db.user.findUnique({ where: { username }, select: { id: true } });
    if (!clash) return username;
    username = `${localPart}${Date.now().toString(36).slice(-4)}`;
  }
  return `user${crypto.randomBytes(4).toString("hex")}`;
}

/**
 * ساخت کاربر توسط مدیر سامانه با رمز موقت (B164-09).
 * رمز موقت انقضا ندارد؛ کاربر در اولین ورود مجبور به تغییر آن است.
 */
export async function adminCreateUser(
  _prev: CreateUserState,
  formData: FormData
): Promise<CreateUserState> {
  const actor = await requireUser();
  await requireSiteAdmin(actor);

  const parsed = createSchema.safeParse({
    name: String(formData.get("name") || "").trim(),
    email: String(formData.get("email") || "").trim().toLowerCase(),
    username: String(formData.get("username") || "").trim(),
    jobTitle: String(formData.get("jobTitle") || "").trim(),
    globalRole: String(formData.get("globalRole") || "") === "SITE_ADMIN" ? "SITE_ADMIN" : "MEMBER",
    projectId: String(formData.get("projectId") || ""),
    projectRole: String(formData.get("projectRole") || "") || undefined,
  });
  if (!parsed.success) {
    return {
      ok: false,
      error: "لطفاً خطاهای فرم را برطرف کنید.",
      fieldErrors: parsed.error.flatten().fieldErrors as Record<string, string[]>,
    };
  }

  const data = parsed.data;
  const existing = await db.user.findUnique({ where: { email: data.email }, select: { id: true } });
  if (existing) {
    return { ok: false, error: "این ایمیل قبلاً در سامانه ثبت شده است." };
  }

  if (data.projectId) {
    const project = await db.project.findFirst({
      where: { id: data.projectId, status: { not: "ARCHIVED" } },
      select: { id: true, name: true },
    });
    if (!project) return { ok: false, error: "پروژهٔ انتخاب‌شده یافت نشد." };
  }

  const tempPassword = generateTempPassword();
  const passwordHash = await bcrypt.hash(tempPassword, 12);
  const username = data.username || (await uniqueUsername(data.email));
  const usernameClash = await db.user.findUnique({ where: { username }, select: { id: true } });
  if (usernameClash) {
    return { ok: false, error: "این نام کاربری قبلاً گرفته شده است؛ نام دیگری انتخاب کنید." };
  }

  const role = data.projectRole
    ? (normalizeProjectRole(data.projectRole) as ProjectRole)
    : null;

  try {
    await db.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          name: data.name,
          email: data.email,
          username,
          jobTitle: data.jobTitle || null,
          passwordHash,
          role: "DEVELOPER",
          globalRole: data.globalRole,
          accountStatus: "ACTIVE",
          mustChangePassword: true,
        },
        select: { id: true },
      });

      if (data.projectId && role && role !== "PENDING") {
        await tx.projectMember.create({
          data: {
            projectId: data.projectId,
            userId: created.id,
            role,
            isActive: true,
            addedById: actor.id,
          },
        });
      }
    });
  } catch (error) {
    console.error("[admin-create-user] failed:", error);
    return {
      ok: false,
      error: "ساخت کاربر انجام نشد. دوباره تلاش کنید؛ اگر مشکل ادامه داشت، پشتیبانی را بررسی کنید.",
    };
  }

  await logAdminEvent({
    actorId: actor.id,
    actionType: "USER_CREATED",
    targetType: "user",
    targetId: data.email,
    // فقط فراداده؛ رمز موقت هرگز در رویداد مدیریتی ثبت نمی‌شود.
    detail: `globalRole=${data.globalRole}; project=${data.projectId || "-"}; role=${role || "-"}`,
  });

  revalidatePath("/admin/users");
  revalidatePath("/admin");
  return {
    ok: true,
    success: "کاربر ساخته شد. رمز موقت را فقط یک‌بار به کاربر بدهید.",
    tempPassword,
    userEmail: data.email,
  };
}
