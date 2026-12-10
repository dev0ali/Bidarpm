#!/usr/bin/env python3
"""تست Backup/Restore روی مسیر آزمایشی جدا — بدون دست زدن به دیتابیس اصلی.

مراحل:
۱) Backup سازگار از دیتابیس «فعلی زمان اجرا» (DATABASE_URL → db/custom.db → prisma/dev.db)
۲) Restore روی فایل آزمایشی جدا در prisma/backups/
۳) PRAGMA quick_check روی نسخهٔ Restore شده
۴) مقایسهٔ تعداد رکوردهای جدول‌های اصلی با نسخهٔ مبدأ
فایل آزمایشی پس از تأیید حذف می‌شود؛ دیتابیس اصلی هرگز تغییر نمی‌کند.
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

TABLES = [
    "User",
    "Project",
    "ProjectMember",
    "ProjectInvitation",
    "Task",
    "Document",
    "DailyLog",
    "ActivityLog",
    "Conversation",
    "Message",
    "Notification",
    "SecurityEvent",
]


def resolve_runtime_db() -> str:
    """دیتابیس فعال زمان اجرا — همان مسیری که برنامه واقعاً استفاده می‌کند."""
    url = os.environ.get("DATABASE_URL", "")
    if url.startswith("file:"):
        raw = url[len("file:"):]
        raw = raw.split("?", 1)[0]
        if raw:
            return raw if os.path.isabs(raw) else os.path.join(os.getcwd(), raw)
    if os.path.exists(ENV_DB):
        return ENV_DB
    return LEGACY_DB


def counts(connection: sqlite3.Connection) -> dict[str, int]:
    result = {}
    for table in TABLES:
        result[table] = connection.execute(f'SELECT COUNT(*) FROM "{table}"').fetchone()[0]
    return result


def main() -> int:
    source_path = resolve_runtime_db()
    if not os.path.exists(source_path):
        print(f"source database not found: {source_path}", file=sys.stderr)
        return 1

    os.makedirs(BACKUP_DIR, exist_ok=True)
    stamp = dt.datetime.now().strftime("%Y%m%d-%H%M%S")
    backup_path = os.path.join(BACKUP_DIR, f"restore-test-{stamp}.db")

    print(f"runtime db: {source_path}")

    # ۱) Backup رسمی SQLite (سازگار حتی با تراکنش فعال)
    source = sqlite3.connect(f"file:{source_path}?mode=ro", uri=True)
    backup = sqlite3.connect(backup_path)
    try:
        source.backup(backup)
    finally:
        backup.close()
        source.close()

    # ۲) سلامت نسخهٔ Restore شده
    restored = sqlite3.connect(backup_path)
    try:
        check = restored.execute("PRAGMA quick_check").fetchone()
        if not check or check[0] != "ok":
            print(f"restore failed integrity check: {check}", file=sys.stderr)
            return 1
        after = counts(restored)
    finally:
        restored.close()

    # ۳) مقایسهٔ تعداد رکوردها با مبدأ
    original = sqlite3.connect(f"file:{source_path}?mode=ro", uri=True)
    try:
        before = counts(original)
    finally:
        original.close()

    ok = True
    for table in TABLES:
        match = before[table] == after[table]
        ok = ok and match
        print(f"{'PASS' if match else 'FAIL'}  {table}: {before[table]} -> {after[table]}")

    if ok:
        print(f"quick_check on restored copy: ok")
        print(f"restore verified: {backup_path}")
        os.remove(backup_path)
        print("temporary restore file removed")
        return 0

    print("restore verification failed; temporary file kept for inspection", file=sys.stderr)
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
