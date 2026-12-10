// BDR-169-22 (v1.6.9) — وضعیت سامانه برای پنل مدیر: نوع ذخیره‌سازی پایگاه داده،
// آخرین پشتیبان و وضعیت مهاجرت‌ها. جزء سروری است و مسیر کامل دیتابیس هرگز
// نمایش داده نمی‌شود؛ فقط برچسب «پایدار / ذخیره‌سازی موقت».
// BDR-169-63 (v1.6.9.8): چهار مقدار نسخه/ساخت/انتشار + هشدار ناهم‌خوانی مستندات.

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { HardDrive, Database, ShieldCheck, History, GitCommitHorizontal, AlertTriangle } from "lucide-react";
import { db } from "@/lib/db";
import { resolveSqliteDbPath } from "@/lib/db-writable";
import { ADMIN_STORAGE_KIND_LABELS, APP_VERSION, APP_VERSION_LABEL } from "@/lib/constants";
import { faNum, formatDateTime, formatRelative } from "@/lib/format";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export type DatabaseStorageKind = "stable" | "temporary";

/**
 * تشخیص نوع ذخیره‌سازی از روی مسیر حل‌شدهٔ SQLite (DATABASE_URL).
 * منطق همان است که src/lib/db.ts برای انتخاب دیتابیس استفاده می‌کند.
 */
export function resolveDatabaseStorageKind(): DatabaseStorageKind {
  const existing = resolveSqliteDbPath();
  if (existing) {
    return existing.includes("/tmp") || existing.includes("/var/folders")
      ? "temporary"
      : "stable";
  }
  const url =
    process.env.DATABASE_URL ||
    `file:${path.resolve(process.cwd(), "prisma/dev.db")}`;
  if (!url.startsWith("file:")) return "stable";
  const raw = url.slice("file:".length).split("?")[0];
  if (!raw) return "stable";
  const resolved = path.isAbsolute(raw)
    ? raw
    : path.resolve(process.cwd(), "prisma", raw);
  // مسیرهای موقت سیستم (tmp در لینوکس، var/folders در macOS).
  return resolved.includes("/tmp") || resolved.includes("/var/folders")
    ? "temporary"
    : "stable";
}

/**
 * BDR-169-63 §4: چهار مقدار کارت وضعیت سامانه.
 *  - نسخهٔ package (APP_VERSION از package.json)
 *  - نسخهٔ فوتر/فاز استقرار — آخرین سند CHANGELOG
 *  - زمان build (BUILD_TIME محیط؛ در نبود آن زمان شروع فرایند)
 *  - شناسهٔ انتشار (RELEASE_ID محیط؛ در نبود آن commit hash جاری)
 */
function readLatestChangelogVersion(): string | null {
  try {
    const changelog = fs.readFileSync(path.join(process.cwd(), "CHANGELOG.md"), "utf8");
    const match = changelog.match(/^## v(\d+\.\d+\.\d+(?:\.\d+)?)\s/m);
    return match ? match[1] : null;
  } catch {
    return null;
  }
}

function readBuildTime(): Date | null {
  const raw = process.env.BUILD_TIME;
  if (raw) {
    const d = new Date(raw);
    if (!Number.isNaN(d.getTime())) return d;
  }
  return null;
}

function readReleaseId(): string | null {
  if (process.env.RELEASE_ID) return process.env.RELEASE_ID;
  try {
    return execFileSync("git", ["rev-parse", "--short", "HEAD"], {
      cwd: process.cwd(),
      stdio: ["ignore", "pipe", "ignore"],
      timeout: 2000,
    })
      .toString()
      .trim();
  } catch {
    return null;
  }
}

/** آخرین زمان پشتیبان‌گیری — از db/backups و prisma/backups (خروجی scripts/backup-db.py). */
export async function findLastBackupTime(): Promise<Date | null> {
  const dirs = ["db/backups", "prisma/backups"].map((d) =>
    path.resolve(/*turbopackIgnore: true*/ process.cwd(), d)
  );
  let newest: Date | null = null;
  for (const dir of dirs) {
    try {
      const entries = fs.readdirSync(/*turbopackIgnore: true*/ dir, {
        withFileTypes: true,
      });
      for (const entry of entries) {
        if (!entry.isFile()) continue;
        if (!/\.(db|sqlite)$/i.test(entry.name)) continue;
        const mtime = fs.statSync(
          /*turbopackIgnore: true*/ path.join(/*turbopackIgnore: true*/ dir, entry.name)
        ).mtime;
        if (!newest || mtime > newest) newest = mtime;
      }
    } catch {
      // نبود پوشهٔ پشتیبان طبیعی است.
    }
  }
  return newest;
}

export type MigrationStatus =
  | { status: "ok"; total: number; applied: number }
  | { status: "error"; message: string };

/** شمارش مهاجرت‌های اعمال‌شده از جدول داخلی Prisma؛ خطاها مهار می‌شوند. */
export async function getMigrationStatus(): Promise<MigrationStatus> {
  try {
    const rows = await db.$queryRawUnsafe<
      Array<{ total: number | bigint; applied: number | bigint }>
    >(
      "SELECT COUNT(*) AS total, COALESCE(SUM(CASE WHEN finished_at IS NOT NULL THEN 1 ELSE 0 END), 0) AS applied FROM _prisma_migrations"
    );
    const row = rows[0];
    if (!row) return { status: "ok", total: 0, applied: 0 };
    return { status: "ok", total: Number(row.total), applied: Number(row.applied) };
  } catch (error) {
    console.error("[admin-system] خواندن وضعیت مهاجرت‌ها ناموفق بود:", error);
    return { status: "error", message: "خواندن جدول مهاجرت‌ها ممکن نشد." };
  }
}

/** کارت «وضعیت سامانه» در تنظیمات مدیر — BDR-169-22 §8. */
export async function SystemStatusCard() {
  const storageKind = resolveDatabaseStorageKind();
  const lastBackup = await findLastBackupTime();
  const migrations = await getMigrationStatus();
  const isTemporary = storageKind === "temporary";

  // BDR-169-63 §5: تشخیص ناهم‌خوانی نسخهٔ مستندات با نسخهٔ اجرا.
  const changelogVersion = readLatestChangelogVersion();
  const releaseId = readReleaseId();
  const buildTime = readBuildTime();
  const versionMismatch = Boolean(changelogVersion && changelogVersion !== APP_VERSION);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-sm font-bold">
          <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
          وضعیت سامانه
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {versionMismatch ? (
          <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/60 p-3 text-xs leading-6 text-amber-800">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              نسخهٔ مستندات با نسخهٔ اجرا هم‌خوان نیست؛ اجرای برنامه {APP_VERSION_LABEL} است اما
              آخرین سند CHANGELOG نسخهٔ {faNum(changelogVersion ?? "?")} را ثبت کرده است.
            </span>
          </div>
        ) : null}

        <div className="flex items-center justify-between gap-3 rounded-xl border p-3">
          <span className="flex items-center gap-2 text-muted-foreground">
            <History className="h-4 w-4" aria-hidden="true" />
            نسخهٔ برنامه
          </span>
          <span className="font-medium">{APP_VERSION_LABEL}</span>
        </div>

        <div className="flex items-center justify-between gap-3 rounded-xl border p-3">
          <span className="flex items-center gap-2 text-muted-foreground">
            <History className="h-4 w-4" aria-hidden="true" />
            نسخهٔ مستندات (فوتر/CHANGELOG)
          </span>
          <span className={"font-medium" + (versionMismatch ? " text-amber-800" : "")}>
            {changelogVersion ? `نسخهٔ ${faNum(changelogVersion)}` : "ثبت نشده"}
          </span>
        </div>

        <div className="flex items-center justify-between gap-3 rounded-xl border p-3">
          <span className="flex items-center gap-2 text-muted-foreground">
            <History className="h-4 w-4" aria-hidden="true" />
            زمان build
          </span>
          {buildTime ? (
            <span className="text-left">
              <span className="block font-medium">{formatRelative(buildTime)}</span>
              <span className="block text-xs text-muted-foreground">{formatDateTime(buildTime)}</span>
            </span>
          ) : (
            <span className="text-xs text-muted-foreground">در محیط توسعه لحظه‌ای</span>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 rounded-xl border p-3">
          <span className="flex items-center gap-2 text-muted-foreground">
            <GitCommitHorizontal className="h-4 w-4" aria-hidden="true" />
            شناسهٔ انتشار
          </span>
          <span className="font-medium" dir="ltr">{releaseId ?? "ثبت نشده"}</span>
        </div>

        <div
          className={
            isTemporary
              ? "flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/60 p-3"
              : "flex items-center justify-between gap-3 rounded-xl border p-3"
          }
        >
          <span className="flex items-center gap-2 text-muted-foreground">
            <Database className="h-4 w-4" aria-hidden="true" />
            ذخیره‌سازی پایگاه داده
          </span>
          {isTemporary ? (
            <span className="font-medium text-amber-800">
              {ADMIN_STORAGE_KIND_LABELS.temporary}
            </span>
          ) : (
            <span className="font-medium">{ADMIN_STORAGE_KIND_LABELS.stable}</span>
          )}
        </div>
        {isTemporary ? (
          <p className="text-xs leading-6 text-amber-800">
            مسیر فعلی پایگاه داده موقتی است؛ با ری‌استارت محیط اجرا داده‌ها ممکن
            است از بین بروند. پایگاه دادهٔ پایدار را در DATABASE_URL تنظیم کنید.
          </p>
        ) : null}

        <div className="flex items-center justify-between gap-3 rounded-xl border p-3">
          <span className="flex items-center gap-2 text-muted-foreground">
            <HardDrive className="h-4 w-4" aria-hidden="true" />
            آخرین پشتیبان
          </span>
          {lastBackup ? (
            <span className="text-left">
              <span className="block font-medium">{formatRelative(lastBackup)}</span>
              <span className="block text-xs text-muted-foreground">
                {formatDateTime(lastBackup)}
              </span>
            </span>
          ) : (
            <span className="text-xs text-muted-foreground">
              پشتیبان ثبت‌شده‌ای یافت نشد
            </span>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 rounded-xl border p-3">
          <span className="flex items-center gap-2 text-muted-foreground">
            <Database className="h-4 w-4" aria-hidden="true" />
            مهاجرت‌های پایگاه داده
          </span>
          {migrations.status === "ok" ? (
            <span className="font-medium">
              {faNum(migrations.applied)} از {faNum(migrations.total)} مهاجرت اعمال شده
            </span>
          ) : (
            <span className="text-xs text-amber-800">{migrations.message}</span>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
