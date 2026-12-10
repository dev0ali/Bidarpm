#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""بسته‌سازی v1.6.8: کل کد منبع + Snapshot سازگار دیتابیس SQLite + SOURCE-INFO تازه."""
import os
import sqlite3
import zipfile
import tempfile
import datetime

ROOT = "/home/z/my-project"
OUT = os.path.join(ROOT, "download", "bidar-v1.6.8-source-db.zip")

EXCLUDE_DIRS = {
    "node_modules", ".next", ".next-dev", ".git", ".zcode-site",
    "download", "upload", "skills", "out", "build", "coverage",
    ".turbo", ".cache", "__pycache__",
    ".aistudio", "tool-results", "mini-services", ".zscripts",
}
EXCLUDE_PREFIXES = ("scripts/report-assets/", "db/backups/", ".backup-")
EXCLUDE_SUFFIXES = (".zip", ".log", ".tsbuildinfo", ".pyc", ".db-wal", ".db-shm", ".db-journal")
EXCLUDE_FILES = {
    ".DS_Store", "db/custom.db", "SOURCE-INFO.txt", "probe-live.txt",
    "database-dump.sql", ".zcode-site.json",
}


def is_excluded(rel: str) -> bool:
    top = rel.split("/", 1)[0]
    if top in EXCLUDE_DIRS:
        return True
    if rel.startswith(EXCLUDE_PREFIXES):
        return True
    if rel.endswith(EXCLUDE_SUFFIXES):
        return True
    if rel in EXCLUDE_FILES:
        return True
    return False


def human(n: float) -> str:
    x = float(n)
    for u in ("B", "KB", "MB", "GB"):
        if x < 1024 or u == "GB":
            return f"{int(x)} {u}" if u == "B" else f"{x:.1f} {u}"
        x /= 1024.0
    return f"{x:.1f} GB"


# ---------- 1) Snapshot سازگار از دیتابیس ----------
src_db = os.path.join(ROOT, "db", "custom.db")
tmpdir = tempfile.mkdtemp(prefix="bidar-zip-")
snap = os.path.join(tmpdir, "custom.db")
con = sqlite3.connect(f"file:{src_db}?mode=ro", uri=True)
dst = sqlite3.connect(snap)
with dst:
    con.backup(dst)
con.close()
chk = sqlite3.connect(snap)
integrity = chk.execute("PRAGMA integrity_check").fetchone()[0]

TABLES = [
    "User", "Project", "ProjectMember", "Task", "Document", "DocumentVersion",
    "Team", "TeamMember", "Conversation", "Message", "Notification",
    "FileAttachment", "Idea", "Release", "Milestone", "ProjectEvent",
    "PasswordResetRequest", "AutomationRule", "SavedView", "ChatMessage", "TaskReview",
]
counts = {}
for t in TABLES:
    try:
        counts[t] = chk.execute(f'SELECT COUNT(*) FROM "{t}"').fetchone()[0]
    except Exception:
        counts[t] = None
chk.close()

db_size = os.path.getsize(snap)

# ---------- 2) آمار پروژه ----------
n_models = sum(1 for line in open(os.path.join(ROOT, "prisma", "schema.prisma"), encoding="utf-8")
               if line.startswith("model "))
mig_dir = os.path.join(ROOT, "prisma", "migrations")
n_migs = sum(1 for d in os.listdir(mig_dir)
             if os.path.exists(os.path.join(mig_dir, d, "migration.sql")))
commit = os.popen("git -C %s rev-parse --short HEAD" % ROOT).read().strip()
now = datetime.datetime.now().strftime("%Y-%m-%d %H:%M")

# ---------- 3) SOURCE-INFO تازه ----------
rows = "\n".join(f"  - {t}: {c:,}" for t, c in counts.items() if c is not None)
manifest = f"""بیدار (Bidar) — بستهٔ کد منبع و دیتابیس
================================================

نسخه:               1.6.8
تاریخ بسته‌سازی:     {now} (Asia/Tehran)
commit پایه (HEAD):  {commit}
نوع بسته:            کل درخت کاری پروژه + Snapshot سازگار دیتابیس SQLite

محتویات اصلی
------------
  src/                 کد اپلیکیشن (Next.js 16 App Router، TypeScript، Tailwind 4، RTL با فونت Vazirmatn)
  prisma/              schema.prisma با {n_models} مدل + {n_migs} migration
  db/custom.db         دیتابیس SQLite (Snapshot سازگار، {human(db_size)}) — نتیجهٔ integrity_check: {integrity}
  scripts/             اسکریپت‌های اجرا، بکاپ، seed و نگهداری
  public/              فایل‌های استاتیک (لوگو، برند، robots)
  .env / .env.local    پیکربندی محیطی اجرا (محرمانه — بخش هشدار امنیتی را ببینید)
  tests/ ، examples/   تست‌های کمکی و نمونه‌ها
  README.md ، CHANGELOG.md ، PROJECT_SPEC.md و مستندات نسخه‌های پیشین در ریشه

آمار دیتابیس (تعداد رکورد)
--------------------------
{rows}

موارد حذف‌شدهٔ عمدی
-------------------
  node_modules/             وابستگی‌ها (نصب مجدد: bun install --frozen-lockfile یا npm install)
  .next/                    خروجی build
  .git/                     تاریخچهٔ گیت
  skills/ ، download/ ، upload/ ، .zcode-site/ ، .zscripts/ ، mini-services/
  .aistudio/ ، tool-results/    حافظهٔ نهان ابزارها و آرتیفکت‌های موقت
  .backup-projectdesk-v1.1.tar.gz    بکاپ خیلی قدیمی (عصر v1.1)
  database-dump.sql         dump قدیمی دیتابیس (Snapshot تازه در db/custom.db موجود است)
  scripts/report-assets/    اسکرین‌شات‌های گزارش‌ها (حدود 23MB)
  db/backups/               بکاپ‌های قدیمی SQLite
  *.zip                     بسته‌های پیشین (مانند public/bidar-v1.6.7-source.zip)

راه‌اندازی سریع
---------------
  1) bun install --frozen-lockfile    (یا npm install)
  2) فایل‌های .env و .env.local همراه بسته هستند؛ NEXTAUTH_URL را با آدرس اجرای خود
     هماهنگ کنید. اگر env موجود نباشد، scripts/ensure-runtime-env.mjs مقدارهای
     تصادفی پایدار می‌سازد.
  3) bun run build
  4) bun run start                    (prisma migrate deploy خودکار اجرا می‌شود)
  حالت توسعه: npm run dev

نکته‌های دیتابیس
----------------
  - Snapshot با SQLite Backup API گرفته شده؛ فایل‌های WAL/SHM لازم نیست و حذف شده‌اند.
  - داده‌های نمونهٔ فعلی درون دیتابیس موجود است؛ برای seed مجدد:
      DEMO_SEED_PASSWORD='یک-رمز-قوی' bunx tsx scripts/seed-v16-demo.ts
  - migrationها هنگام start به‌صورت خودکار اعمال می‌شوند (prisma migrate deploy).

هشدار امنیتی
------------
  فایل‌های .env و .env.local حاوی NEXTAUTH_SECRET و ENC_KEY هستند و دیتابیس شامل
  hash رمز کاربران است. این بسته را در مخزن عمومی، سایت عمومی یا فضای ابری عمومی
  قرار ندهید و فقط برای نصب و استقرار خودتان استفاده کنید.
"""
manifest_path = os.path.join(tmpdir, "SOURCE-INFO.txt")
with open(manifest_path, "w", encoding="utf-8", newline="\n") as f:
    f.write(manifest)

# ---------- 4) ساخت ZIP ----------
if os.path.exists(OUT):
    os.remove(OUT)
zf = zipfile.ZipFile(OUT, "w", zipfile.ZIP_DEFLATED, compresslevel=9)
n_files, raw_total = 0, 0
per_dir = {}
for dirpath, dirnames, filenames in os.walk(ROOT):
    rel_dir = os.path.relpath(dirpath, ROOT).replace(os.sep, "/")
    keep = []
    for d in dirnames:
        rel = d if rel_dir == "." else f"{rel_dir}/{d}"
        if rel.split("/", 1)[0] in EXCLUDE_DIRS:
            continue
        if f"{rel}/".startswith(EXCLUDE_PREFIXES):
            continue
        keep.append(d)
    dirnames[:] = keep
    for fn in sorted(filenames):
        rel = fn if rel_dir == "." else f"{rel_dir}/{fn}"
        if is_excluded(rel):
            continue
        full = os.path.join(dirpath, fn)
        if os.path.islink(full):
            continue
        size = os.path.getsize(full)
        zf.write(full, rel)
        n_files += 1
        raw_total += size
        top = rel.split("/", 1)[0]
        per_dir[top] = per_dir.get(top, 0) + size

zf.write(snap, "db/custom.db")
n_files += 1
raw_total += db_size
per_dir["db"] = per_dir.get("db", 0) + db_size
zf.write(manifest_path, "SOURCE-INFO.txt")
n_files += 1
zf.close()

# ---------- 5) راستی‌آزمایی ----------
with zipfile.ZipFile(OUT) as z:
    bad = z.testzip()
    infos = z.infolist()
    unpr = sum(i.file_size for i in infos)
    names = set(i.filename for i in infos)
    required = [
        "db/custom.db", "prisma/schema.prisma", "src/lib/auth.ts", "src/lib/team-scope.ts",
        "package.json", "bun.lock", ".env", ".env.local", "SOURCE-INFO.txt",
        "scripts/dev-runner.mjs", "scripts/ensure-runtime-env.mjs", "public/logo.svg",
        "src/app/(app)/pending-role/page.tsx", "prisma/migrations/20261208000000_v1_6_8_bdr15_document_publish/migration.sql",
    ]
    missing = [r for r in required if r not in names]

print("=== نتیجه ===")
print("bad_entry:", bad)
print("entries:", len(infos))
print("uncompressed:", human(unpr))
print("zip_size:", human(os.path.getsize(OUT)))
print("missing_required:", missing or "none")
print("--- per-top-dir (raw KB) ---")
for k in sorted(per_dir, key=lambda k: -per_dir[k]):
    print(f"  {k:20s} {per_dir[k]/1024:8.0f} KB")

# صحت دیتابیسِ داخل بسته
with zipfile.ZipFile(OUT) as z:
    with z.open("db/custom.db") as f, tempfile.NamedTemporaryFile(suffix=".db", delete=False) as t:
        t.write(f.read())
        tdb = t.name
vc = sqlite3.connect(tdb)
print("zip_db_integrity:", vc.execute("PRAGMA integrity_check").fetchone()[0])
print("zip_db_users:", vc.execute('SELECT COUNT(*) FROM "User"').fetchone()[0])
vc.close()
os.remove(tdb)
import shutil
shutil.rmtree(tmpdir, ignore_errors=True)
print("tmp cleaned:", tmpdir)
