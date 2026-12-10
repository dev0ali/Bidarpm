"use server";

// BDR-169-22 (v1.6.9) — درخواست‌های بازیابی رمز؛ رد درخواست فقط با دلیل الزامی
// (بررسی در سرور) و صدور لینک یک‌بارمصرف ۶۰ دقیقه‌ای.

import { revalidatePath } from "next/cache";
import { randomInt } from "node:crypto";
import { z } from "zod";
import { db } from "@/lib/db";
import { formatRetryAfterFa, rateLimit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/request";
import { logSecurityEvent } from "@/lib/security-log";
import { requireUser } from "@/lib/session";
import { requireSiteAdmin, logAdminEvent } from "@/lib/admin";
import { issuePasswordResetToken, buildResetLink } from "@/lib/password-reset";
import { ADMIN_MESSAGES } from "@/lib/constants";

export type ResetRequestState = {
  ok: boolean;
  error?: string;
  success?: string;
  fieldErrors?: Record<string, string[]>;
  trackingCode?: string;
};

const requestSchema = z.object({
  email: z.email("ایمیل معتبر وارد کنید"),
  note: z.string().trim().max(500, "توضیح درخواست باید کوتاه‌تر از ۵۰۰ حرف باشد").optional().default(""),
});

async function generateTrackingCode(): Promise<string> {
  for (let attempt = 0; attempt < 20; attempt++) {
    // Eight decimal digits from a cryptographically secure RNG.
    const code = `PR-${randomInt(10_000_000, 100_000_000)}`;
    const exists = await db.passwordResetRequest.findUnique({
      where: { trackingCode: code },
      select: { id: true },
    });
    if (!exists) return code;
  }
  throw new Error("Unable to allocate a unique password-reset tracking code.");
}

/**
 * ثبت درخواست بازیابی رمز از مسیر عمومی — بدون ورود (B-02).
 * پاسخ در همهٔ حالت‌ها یکسان است تا وجود یا نبود حساب افشا نشود.
 * اگر درخواست در انتظار بررسی برای همین ایمیل وجود داشته باشد، ردیف تازه ساخته
 * نمی‌شود؛ کد پیگیری آن چرخانده می‌شود تا با دانستن ایمیل، کد قبلی قابل بازیابی نباشد.
 */
export async function requestPasswordReset(
  _prev: ResetRequestState,
  formData: FormData
): Promise<ResetRequestState> {
  const parsed = requestSchema.safeParse({
    email: String(formData.get("email") || "").trim().toLowerCase(),
    note: String(formData.get("note") || ""),
  });
  if (!parsed.success) {
    return {
      ok: false,
      error: "لطفاً خطاهای فرم را برطرف کنید.",
      fieldErrors: parsed.error.flatten().fieldErrors as Record<string, string[]>,
    };
  }

  try {
    // Rate limit must run before any lookup; otherwise repeated requests for a
    // known email could bypass the limit and retrieve an existing tracking code.
    const ip = await getClientIp();
    const ipLimit = await rateLimit(`reset-request-ip:${ip}`, 10, 60 * 60 * 1000);
    if (!ipLimit.ok) {
      return {
        ok: false,
        error: `تعداد درخواست‌ها زیاد بوده؛ حدود ${formatRetryAfterFa(ipLimit.retryAfterSec)} بعد دوباره تلاش کنید.`,
      };
    }
    const emailLimit = await rateLimit(`reset-request-email:${parsed.data.email}`, 3, 60 * 60 * 1000);
    if (!emailLimit.ok) {
      return {
        ok: false,
        error: `برای این ایمیل درخواست ثبت شده است؛ در صورت نیاز حدود ${formatRetryAfterFa(emailLimit.retryAfterSec)} بعد دوباره درخواست دهید.`,
      };
    }

    // Rotate the tracking code when a pending request already exists. The
    // caller always receives a fresh code; a prior code cannot be rediscovered
    // merely by knowing the email address.
    const existing = await db.passwordResetRequest.findFirst({
      where: { email: parsed.data.email, status: "PENDING" },
      orderBy: { createdAt: "desc" },
      select: { id: true },
    });
    const trackingCode = await generateTrackingCode();
    if (existing) {
      await db.passwordResetRequest.update({
        where: { id: existing.id },
        data: {
          trackingCode,
          note: parsed.data.note,
          ip,
          createdAt: new Date(),
        },
      });
    } else {
      await db.passwordResetRequest.create({
        data: {
          email: parsed.data.email,
          note: parsed.data.note,
          ip,
          trackingCode,
        },
      });
    }

    await logSecurityEvent({
      type: "PASSWORD_RESET_REQUESTED",
      email: parsed.data.email,
      ip,
      detail: `public-form:${trackingCode}`,
    });

    return {
      ok: true,
      trackingCode,
      success:
        `درخواست شما با کد پیگیری ${trackingCode} ثبت شد. مدیر سامانه آن را بررسی می‌کند و معمولاً ظرف یک روز کاری لینک تعیین رمز را به شما می‌دهد. ` +
        "برای پیگیری، این کد را به مدیر سامانه سازمان خود اعلام کنید.",
    };
  } catch (error) {
    console.error("[password-reset-request] failed:", error);
    return {
      ok: false,
      error: "ثبت درخواست انجام نشد. دوباره تلاش کنید؛ اگر مشکل ادامه داشت، با پشتیبانی تماس بگیرید.",
    };
  }
}

export type IssueResetLinkResult = {
  ok: boolean;
  error?: string;
  link?: string;
  expiresAt?: string;
  email?: string;
};

/**
 * صدور لینک یک‌بارمصرف برای یک درخواست — فقط مدیر سامانه.
 * لینک خام فقط یک‌بار به فراخوانی برمی‌گردد و در دیتابیس فقط Hash آن ذخیره می‌شود.
 * اگر حسابی با ایمیل درخواست وجود نداشته باشد، درخواست بسته می‌شود و خطا برمی‌گردد.
 */
export async function issueResetLinkForRequest(
  requestId: string
): Promise<IssueResetLinkResult> {
  const actor = await requireUser();
  await requireSiteAdmin(actor);

  const request = await db.passwordResetRequest.findUnique({ where: { id: requestId } });
  if (!request) return { ok: false, error: "درخواست یافت نشد." };
  if (request.status === "PROCESSED") {
    return { ok: false, error: "برای این درخواست قبلاً لینک بازیابی صادر شده است." };
  }

  const user = await db.user.findUnique({
    where: { email: request.email },
    select: { id: true, accountStatus: true },
  });

  if (!user || user.accountStatus !== "ACTIVE") {
    await db.passwordResetRequest.update({
      where: { id: request.id },
      data: {
        status: "CLOSED",
        processedAt: new Date(),
        processedById: actor.id,
        adminNote: user ? "حساب تعلیق یا غیرفعال شده است." : "حسابی با این ایمیل یافت نشد.",
      },
    });
    await logAdminEvent({
      actorId: actor.id,
      actionType: "PASSWORD_RESET_REQUEST_CLOSED",
      targetType: "passwordResetRequest",
      targetId: request.id,
      detail: user ? "inactive-account" : "no-account",
    });
    return {
      ok: false,
      error: user
        ? "حساب این کاربر فعال نیست؛ ابتدا وضعیت حساب را بررسی کنید."
        : "حسابی با این ایمیل یافت نشد؛ درخواست بسته شد.",
    };
  }

  const { token, expiresAt } = await issuePasswordResetToken(user.id);

  await db.passwordResetRequest.update({
    where: { id: request.id },
    data: {
      status: "PROCESSED",
      processedAt: new Date(),
      processedById: actor.id,
      adminNote: "لینک یک‌بارمصرف ۶۰ دقیقه‌ای صادر شد.",
    },
  });

  await logAdminEvent({
    actorId: actor.id,
    actionType: "PASSWORD_RESET_LINK_ISSUED",
    targetType: "passwordResetRequest",
    targetId: request.id,
    detail: `user=${user.id}`,
  });
  await logSecurityEvent({
    type: "PASSWORD_RESET_LINK_ISSUED",
    userId: user.id,
    email: request.email,
    detail: "admin-request",
  });

  revalidatePath("/admin/password-resets");
  revalidatePath("/admin");

  return {
    ok: true,
    link: buildResetLink(token),
    expiresAt: expiresAt.toISOString(),
    email: request.email,
  };
}

/**
 * رد دستی درخواست با دلیل الزامی — فقط مدیر سامانه (BDR-169-22 §3).
 * دلیل رد در سرور هم بررسی می‌شود؛ فرم خالی هرگز پذیرفته نیست.
 */
export async function closePasswordResetRequest(
  requestId: string,
  note: string
): Promise<{ ok: boolean; error?: string }> {
  const actor = await requireUser();
  await requireSiteAdmin(actor);

  const trimmedNote = note.trim();
  if (!trimmedNote) {
    return { ok: false, error: ADMIN_MESSAGES.rejectReasonRequired };
  }

  const request = await db.passwordResetRequest.findUnique({ where: { id: requestId } });
  if (!request) return { ok: false, error: "درخواست یافت نشد." };
  if (request.status === "PROCESSED") {
    return { ok: false, error: "درخواست پردازش‌شده را نمی‌توان بست." };
  }

  await db.passwordResetRequest.update({
    where: { id: request.id },
    data: {
      status: "CLOSED",
      processedAt: new Date(),
      processedById: actor.id,
      adminNote: trimmedNote.slice(0, 500),
    },
  });

  await logAdminEvent({
    actorId: actor.id,
    actionType: "PASSWORD_RESET_REQUEST_CLOSED",
    targetType: "passwordResetRequest",
    targetId: request.id,
    detail: `reason=${trimmedNote.slice(0, 120)}`,
  });

  revalidatePath("/admin/password-resets");
  revalidatePath("/admin");
  return { ok: true };
}

export async function countPendingPasswordResetRequests(): Promise<number> {
  return db.passwordResetRequest.count({ where: { status: "PENDING" } });
}

export async function countOverduePasswordResetRequests(hours = 24): Promise<number> {
  const cutoff = new Date(Date.now() - Math.max(1, hours) * 60 * 60 * 1000);
  return db.passwordResetRequest.count({
    where: { status: "PENDING", createdAt: { lt: cutoff } },
  });
}

/** بستن درخواست‌های در انتظارِ قدیمی‌تر از ۱۴ روز توسط مدیر سامانه. */
export async function closeStalePasswordResetRequests(
  daysOld = 14
): Promise<{ ok: boolean; closed?: number; error?: string }> {
  const actor = await requireUser();
  await requireSiteAdmin(actor);

  const safeDays = Math.max(1, Math.min(90, Math.floor(daysOld)));
  const cutoff = new Date(Date.now() - safeDays * 24 * 60 * 60 * 1000);

  const result = await db.passwordResetRequest.updateMany({
    where: {
      status: "PENDING",
      createdAt: { lt: cutoff },
    },
    data: {
      status: "CLOSED",
      processedAt: new Date(),
      processedById: actor.id,
      adminNote: `بسته‌شدن به‌دلیل گذشت بیش از ${safeDays} روز بدون پیگیری`,
    },
  });

  if (result.count > 0) {
    await logAdminEvent({
      actorId: actor.id,
      actionType: "PASSWORD_RESET_STALE_CLOSED",
      targetType: "passwordResetRequest",
      targetId: `older-than-${safeDays}d`,
      detail: `closed=${result.count}`,
    });
  }

  revalidatePath("/admin/password-resets");
  revalidatePath("/admin");
  return { ok: true, closed: result.count };
}
