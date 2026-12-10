"use server";

// BDR-169-22 (v1.6.9) — اکشن‌های پنل مدیر سامانه: وضعیت حساب، نقش سراسری و
// خروجی CSV تاریخچهٔ رویدادهای مدیریتی/امنیتی (با BOM برای فارسی در Excel).

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { requireSiteAdmin, logAdminEvent, accountStatusLabel } from "@/lib/admin";
import { logSecurityEvent } from "@/lib/security-log";
import { getClientIp } from "@/lib/request";
import { notifyUser } from "@/lib/notify";
import { isoToDate } from "@/lib/format";
import type { ActionState } from "@/lib/actions/auth";

const ACCOUNT_STATUSES = ["ACTIVE", "SUSPENDED", "DISABLED"] as const;
type AccountStatus = (typeof ACCOUNT_STATUSES)[number];

export async function setUserAccountStatus(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const actor = await requireUser();
  await requireSiteAdmin(actor);

  const userId = String(formData.get("userId") || "");
  const status = String(formData.get("status") || "") as AccountStatus;
  if (!ACCOUNT_STATUSES.includes(status)) {
    return { ok: false, error: "وضعیت حساب نامعتبر است." };
  }
  if (userId === actor.id) {
    return { ok: false, error: "تغییر وضعیت حساب خودتان از این بخش مجاز نیست." };
  }

  const target = await db.user.findUnique({ where: { id: userId } });
  if (!target) return { ok: false, error: "کاربر یافت نشد." };

  try {
    await db.$transaction(async (tx) => {
      const current = await tx.user.findUnique({ where: { id: userId } });
      if (!current) throw new Error("USER_NOT_FOUND");

      if (status !== "ACTIVE") {
        if (current.globalRole === "SITE_ADMIN" && current.accountStatus === "ACTIVE") {
          const activeAdmins = await tx.user.count({
            where: { globalRole: "SITE_ADMIN", accountStatus: "ACTIVE" },
          });
          if (activeAdmins <= 1) throw new Error("LAST_ACTIVE_ADMIN");
        }
        // شمارش مالکیت داخل تراکنش تا قبل از تعلیق مدیر پروژه انجام شود.
        const managingProjects = await tx.project.count({
          where: { ownerId: userId, status: { not: "ARCHIVED" } },
        });
        if (managingProjects > 0) throw new Error(`OWNS_ACTIVE_PROJECTS:${managingProjects}`);
      }

      await tx.user.update({
        where: { id: userId },
        data: {
          accountStatus: status,
          // باطل‌سازی فوری همه نشست‌های فعال کاربر
          ...(status !== "ACTIVE" ? { sessionVersion: { increment: 1 } } : {}),
        },
      });
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "LAST_ACTIVE_ADMIN") {
      return {
        ok: false,
        error: "سامانه باید حداقل یک مدیر فعال داشته باشد؛ آخرین مدیر فعال قابل تعلیق نیست.",
      };
    }
    if (message.startsWith("OWNS_ACTIVE_PROJECTS:")) {
      const count = Number(message.split(":")[1]) || 0;
      return {
        ok: false,
        error: `این کاربر مدیرِ ${count} پروژهٔ فعال است؛ ابتدا مدیر پروژه‌ها را منتقل کنید.`,
      };
    }
    if (message === "USER_NOT_FOUND") return { ok: false, error: "کاربر یافت نشد." };
    console.error("[admin] تغییر وضعیت کاربر ناموفق بود:", error);
    return { ok: false, error: "تغییر وضعیت حساب انجام نشد." };
  }

  await logAdminEvent({
    actorId: actor.id,
    actionType: status === "ACTIVE" ? "USER_ACTIVATED" : `USER_${status}`,
    targetType: "user",
    targetId: userId,
    detail: target.email,
  });
  await logSecurityEvent({
    type: status === "ACTIVE" ? "ACCOUNT_ACTIVATED" : `ACCOUNT_${status}`,
    userId,
    email: target.email,
    ip: await getClientIp(),
    detail: `by=${actor.id}`,
  });

  if (status === "ACTIVE") {
    await notifyUser({
      userId,
      type: "ACCOUNT_ACTIVATED",
      title: "حساب شما فعال شد",
      body: "حساب کاربری شما توسط مدیر سامانه فعال شد و می‌توانید وارد شوید.",
      link: "/dashboard",
    });
  }

  revalidatePath("/admin/users");
  revalidatePath("/admin");
  return {
    ok: true,
    success: `وضعیت حساب «${target.name}» به «${accountStatusLabel(status)}» تغییر کرد.`,
  };
}

/** ارتقا یا تنزل نقش سراسری مدیر سامانه — با گارد آخرین مدیر فعال و ثبت رویداد. */
export async function setUserSiteAdmin(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const actor = await requireUser();
  await requireSiteAdmin(actor);

  const userId = String(formData.get("userId") || "");
  const makeAdmin = formData.get("makeAdmin") === "1";

  const target = await db.user.findUnique({ where: { id: userId } });
  if (!target) return { ok: false, error: "کاربر یافت نشد." };
  if (target.globalRole !== "SITE_ADMIN" && !makeAdmin) {
    return { ok: false, error: "این کاربر مدیر سامانه نیست." };
  }
  try {
    await db.$transaction(async (tx) => {
      const current = await tx.user.findUnique({ where: { id: userId } });
      if (!current) throw new Error("USER_NOT_FOUND");
      if (makeAdmin && current.accountStatus !== "ACTIVE") {
        throw new Error("ACCOUNT_NOT_ACTIVE");
      }
      if (makeAdmin && current.globalRole === "SITE_ADMIN") {
        throw new Error("ALREADY_ADMIN");
      }
      if (!makeAdmin && current.globalRole !== "SITE_ADMIN") {
        throw new Error("NOT_ADMIN");
      }
      if (!makeAdmin && current.globalRole === "SITE_ADMIN" && current.accountStatus === "ACTIVE") {
        const activeAdmins = await tx.user.count({
          where: { globalRole: "SITE_ADMIN", accountStatus: "ACTIVE" },
        });
        if (activeAdmins <= 1) throw new Error("LAST_ACTIVE_ADMIN");
      }
      await tx.user.update({
        where: { id: userId },
        data: {
          globalRole: makeAdmin ? "SITE_ADMIN" : "MEMBER",
          // باطل‌سازی نشست کاربر برای اعمال فوری تغییر سطح دسترسی
          sessionVersion: { increment: 1 },
        },
      });
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "LAST_ACTIVE_ADMIN") {
      return {
        ok: false,
        error: "سامانه باید حداقل یک مدیر فعال داشته باشد؛ آخرین مدیر فعال قابل تنزل نیست.",
      };
    }
    if (message === "USER_NOT_FOUND") return { ok: false, error: "کاربر یافت نشد." };
    if (message === "ACCOUNT_NOT_ACTIVE") return { ok: false, error: "ابتدا حساب کاربر باید فعال باشد." };
    if (message === "ALREADY_ADMIN") return { ok: false, error: "این کاربر از قبل مدیر سامانه است." };
    if (message === "NOT_ADMIN") return { ok: false, error: "این کاربر مدیر سامانه نیست." };
    console.error("[admin] تغییر نقش سراسری ناموفق بود:", error);
    return { ok: false, error: "تغییر نقش مدیر سامانه انجام نشد." };
  }

  await logAdminEvent({
    actorId: actor.id,
    actionType: makeAdmin ? "USER_PROMOTED_ADMIN" : "USER_DEMOTED_MEMBER",
    targetType: "user",
    targetId: userId,
    detail: target.email,
  });
  await logSecurityEvent({
    type: makeAdmin ? "ROLE_PROMOTED_ADMIN" : "ROLE_DEMOTED_MEMBER",
    userId,
    email: target.email,
    ip: await getClientIp(),
    detail: `by=${actor.id}`,
  });

  revalidatePath("/admin/users");
  revalidatePath("/admin");
  return {
    ok: true,
    success: makeAdmin
      ? `«${target.name}» به مدیر سامانه ارتقا یافت و باید دوباره وارد شود.`
      : `نقش مدیر سامانه از «${target.name}» گرفته شد و نشست او پایان یافت.`,
  };
}

/** پایان دادن فوری به تمام نشست‌های فعال کاربر از پنل مدیر سامانه. */
export async function invalidateUserSessions(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const actor = await requireUser();
  await requireSiteAdmin(actor);

  const userId = String(formData.get("userId") || "");
  if (!userId) return { ok: false, error: "کاربر مشخص نشده است." };
  if (userId === actor.id) {
    return { ok: false, error: "برای خروج خودتان از گزینهٔ خروج در منوی حساب استفاده کنید." };
  }

  const target = await db.user.findUnique({
    where: { id: userId },
    select: { id: true, name: true, email: true },
  });
  if (!target) return { ok: false, error: "کاربر یافت نشد." };

  await db.user.update({
    where: { id: userId },
    data: { sessionVersion: { increment: 1 } },
  });

  await logAdminEvent({
    actorId: actor.id,
    actionType: "SESSIONS_INVALIDATED",
    targetType: "user",
    targetId: userId,
    detail: target.email,
  });
  await logSecurityEvent({
    type: "SESSIONS_INVALIDATED",
    userId,
    email: target.email,
    ip: await getClientIp(),
    detail: `by=${actor.id}`,
  });

  revalidatePath("/admin/users");
  revalidatePath("/admin/audit");
  return {
    ok: true,
    success: `همهٔ نشست‌های فعال «${target.name}» بسته شد.`,
  };
}

// ---------------------------------------------------------------------------
// BDR-169-22 §6: خروجی CSV تاریخچهٔ رویدادهای مدیریتی/امنیتی — فقط مدیر سامانه.
// نقش فراخوان در سرور دوباره بررسی می‌شود؛ محتوا با BOM تولید می‌شود تا
// اکسل متن فارسی را درست باز کند.
// ---------------------------------------------------------------------------

export type AdminAuditSource = "admin" | "security";

export type AdminAuditExportFilters = {
  source: AdminAuditSource;
  eventType?: string;
  userId?: string;
  /** تاریخ شروع به شکل YYYY-MM-DD */
  from?: string;
  /** تاریخ پایان به شکل YYYY-MM-DD (شامل خود روز) */
  to?: string;
};

const CSV_HEADERS = ["زمان", "انجام‌دهنده", "نوع", "موضوع", "IP", "توضیح"];

function csvEscape(value: string): string {
  return `"${value.replace(/"/g, '""')}"`;
}

/** بازهٔ زمانی شمسی/میلادی فرم — روز پایان به‌صورت شامل محاسبه می‌شود. */
function resolveDateRange(from?: string, to?: string): {
  gte?: Date;
  lt?: Date;
} {
  const range: { gte?: Date; lt?: Date } = {};
  const fromDate = from ? isoToDate(from) : null;
  if (fromDate) range.gte = fromDate;
  const toDate = to ? isoToDate(to) : null;
  if (toDate) range.lt = new Date(toDate.getTime() + 24 * 60 * 60 * 1000);
  return range;
}

export async function exportAdminAuditCsv(
  filters: AdminAuditExportFilters
): Promise<{ ok: boolean; error?: string; csv?: string; filename?: string; rows?: number }> {
  const actor = await requireUser();
  // گارد نقش در سرور — حتی اگر دکمه فقط برای مدیر رندر شود، دوباره بررسی می‌شود.
  if (actor.globalRole !== "SITE_ADMIN") {
    return { ok: false, error: "این عملیات فقط برای مدیر سامانه مجاز است." };
  }

  const source: AdminAuditSource = filters.source === "security" ? "security" : "admin";
  const range = resolveDateRange(filters.from, filters.to);
  const createdAtFilter = {
    ...(range.gte ? { gte: range.gte } : {}),
    ...(range.lt ? { lt: range.lt } : {}),
  };

  const rows: Array<{
    createdAt: Date;
    actorName: string;
    type: string;
    subject: string;
    ip: string;
    detail: string;
  }> = [];

  if (source === "admin") {
    const events = await db.adminAuditEvent.findMany({
      where: {
        ...(filters.eventType ? { actionType: filters.eventType } : {}),
        ...(filters.userId ? { actorId: filters.userId } : {}),
        ...(Object.keys(createdAtFilter).length > 0 ? { createdAt: createdAtFilter } : {}),
      },
      orderBy: { createdAt: "desc" },
      take: 5000,
    });
    const actorIds = [...new Set(events.map((e) => e.actorId))];
    const users = await db.user.findMany({
      where: { id: { in: actorIds } },
      select: { id: true, name: true },
    });
    const nameById = new Map(users.map((u) => [u.id, u.name]));
    for (const e of events) {
      rows.push({
        createdAt: e.createdAt,
        actorName: nameById.get(e.actorId) ?? "سیستم",
        type: e.actionType,
        subject: `${e.targetType || "—"}${e.targetId ? ` (${e.targetId})` : ""}`,
        ip: "—",
        detail: e.detail || "",
      });
    }
  } else {
    const events = await db.securityEvent.findMany({
      where: {
        ...(filters.eventType ? { type: filters.eventType } : {}),
        ...(filters.userId ? { userId: filters.userId } : {}),
        ...(Object.keys(createdAtFilter).length > 0 ? { createdAt: createdAtFilter } : {}),
      },
      orderBy: { createdAt: "desc" },
      take: 5000,
    });
    const userIds = [...new Set(events.map((e) => e.userId).filter((id): id is string => !!id))];
    const users = await db.user.findMany({
      where: { id: { in: userIds } },
      select: { id: true, name: true },
    });
    const nameById = new Map(users.map((u) => [u.id, u.name]));
    for (const e of events) {
      rows.push({
        createdAt: e.createdAt,
        actorName: e.userId ? nameById.get(e.userId) ?? "کاربر حذف‌شده" : "—",
        type: e.type,
        subject: e.detail || "",
        ip: e.ip || "—",
        detail: e.emailHash ? `emailHash=${e.emailHash.slice(0, 12)}` : "",
      });
    }
  }

  // BOM در ابتدای فایل تا Excel متن فارسی را UTF-8 تشخیص دهد.
  const lines = [CSV_HEADERS.map(csvEscape).join(",")];
  for (const row of rows) {
    lines.push(
      [
        row.createdAt.toISOString(),
        row.actorName,
        row.type,
        row.subject,
        row.ip,
        row.detail,
      ]
        .map(csvEscape)
        .join(",")
    );
  }
  const csv = "\uFEFF" + lines.join("\r\n");

  await logAdminEvent({
    actorId: actor.id,
    actionType: "AUDIT_CSV_EXPORTED",
    targetType: "audit",
    targetId: source,
    detail: `rows=${rows.length}`,
  });

  return {
    ok: true,
    csv,
    filename: "admin-audit.csv",
    rows: rows.length,
  };
}
