#!/usr/bin/env python3
"""ایجاد پشتیبان سازگار از دیتابیس «فعلی زمان اجرا» پروژه بیدار.

منبع پشتیبان همیشه دیتابیسی است که برنامه واقعاً به آن متصل است:
۱) مسیر داخل متغیر محیطی DATABASE_URL (file:...)
۲) در نبود آن، دیتابیس پیش‌فرض پایدار پروژه (db/custom.db)
۳) و در نبود آن، فایل prisma/dev.db

خروجی: prisma/backups/backup-<timestamp>.db با نام تاریخ‌دار؛
پس از ساخت، سلامت نسخهٔ پشتیبان با PRAGMA quick_check بررسی می‌شود.
"""
from __future__ import annotations

import datetime as dt
import os
import sqlite3
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ENV_DB = os.path.join(ROOT, "db", "custom.db")
LEGACY_DB = os.path.join(ROOT, "prisma", "dev.db")
BACKUP_DIR = os.path.join(ROOT, "prisma", "backups")


def resolve_runtime_db() -> str:
    """دیتابیس فعال زمان اجرا — همان چیزی که Prisma واقعاً استفاده می‌کند."""
    url = os.environ.get("DATABASE_URL", "")
    if url.startswith("file:"):
        raw = url[len("file:"):]
        raw = raw.split("?", 1)[0]
        if raw:
            # Prisma resolves relative SQLite URLs against the schema directory.
            # Keep the backup source identical to the database used by Prisma.
            return raw if os.path.isabs(raw) else os.path.normpath(os.path.join(ROOT, "prisma", raw))
    if os.path.exists(ENV_DB):
        return ENV_DB
    return LEGACY_DB


def main() -> int:
    source_path = resolve_runtime_db()
    if not os.path.exists(source_path):
        print(f"source database not found: {source_path}", file=sys.stderr)
        return 1

    os.makedirs(BACKUP_DIR, exist_ok=True)
    stamp = dt.datetime.now().strftime("%Y%m%d-%H%M%S")
    target = os.path.join(BACKUP_DIR, f"backup-{stamp}.db")

    # Backup رسمی SQLite: حتی با تراکنش فعال، تصویر سازگار تهیه می‌کند.
    source = sqlite3.connect(f"file:{source_path}?mode=ro", uri=True)
    destination = sqlite3.connect(target)
    try:
        source.backup(destination)
    finally:
        destination.close()
        source.close()

    size = os.path.getsize(target)
    if size == 0:
        print("backup is empty", file=sys.stderr)
        os.remove(target)
        return 1

    # بررسی سلامت نسخهٔ پشتیبان
    check = sqlite3.connect(target)
    try:
        result = check.execute("PRAGMA quick_check").fetchone()
    finally:
        check.close()
    if not result or result[0] != "ok":
        print(f"backup failed integrity check: {result}", file=sys.stderr)
        return 1

    # مجوز حداقلی
    os.chmod(target, 0o600)

    print(f"runtime db: {source_path}")
    print(f"backup created: {target} ({size} bytes, quick_check=ok)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
