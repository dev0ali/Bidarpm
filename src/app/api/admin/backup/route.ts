import fs from "node:fs";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/session";
import { logAdminEvent } from "@/lib/admin";
import { db } from "@/lib/db";
import { resolveSqliteDbPath } from "@/lib/db-writable";

export const runtime = "nodejs";

/**
 * دانلود پشتیبان پایگاه داده — فقط مدیر سامانه (B164-02).
 * فایل SQLite فعلی را برای بایگانی/بازگردانی برمی‌گرداند.
 * BDR-169-65 (v1.6.9.8): مسیر API بدون نشست پاسخ ساخت‌یافتهٔ 401/403 JSON می‌دهد
 * و هرگز HTML صفحهٔ ورود برنمی‌گرداند (رفتار مرورگر با نشست معتبر تغییر نکرده است).
 */
export async function GET(_req: NextRequest) {
  // درخواست API است نه صفحهٔ مرورگری — پاسخ همیشه JSON ساخت‌یافته است.
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ ok: false, error: "UNAUTHENTICATED" }, { status: 401 });
  }
  if (user.globalRole !== "SITE_ADMIN") {
    return NextResponse.json({ ok: false, error: "FORBIDDEN" }, { status: 403 });
  }

  const dbPath = resolveSqliteDbPath();
  if (!dbPath || !fs.existsSync(dbPath)) {
    return NextResponse.json({ error: "database not found" }, { status: 404 });
  }

  // همگام‌سازی آرام WAL در صورت فعال‌بودن تا آخرین تراکنش‌های ثبت‌شده در فایل اصلی باشند.
  await db.$queryRawUnsafe("PRAGMA wal_checkpoint(PASSIVE)").catch(() => undefined);

  await logAdminEvent({
    actorId: user.id,
    actionType: "DATABASE_BACKUP_DOWNLOADED",
    targetType: "database",
    targetId: "sqlite",
    detail: "admin-download",
  });

  const buffer = fs.readFileSync(dbPath);
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": "application/x-sqlite3",
      "Content-Disposition": `attachment; filename="bidar-backup-${stamp}.db"`,
      "Cache-Control": "no-store",
    },
  });
}
