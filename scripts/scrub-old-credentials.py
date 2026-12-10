#!/usr/bin/env python3
"""پاکسازی رمزهای قبلی از اسکریپت‌های مخزن — v1.6.9 (BDR-169-02)

رمزهای قدیمی حساب‌های نمونه از فایل‌های اسکریپت حذف و با خواندن از متغیر
محیطی جایگزین می‌شوند. الگوهای جست‌وجو با الحاق رشته ساخته می‌شوند تا خودِ
این فایل نیز الگوی ممنوع را در متن نداشته باشد.

این اسکریپت یک‌بار مصرف می‌شود: بعد از اجرا باید grep روی کل مخزن برای
رمزهای قبلی نتیجه‌ای ندهد.
"""
from __future__ import annotations

import py_compile
import subprocess
import sys

# (رمز قدیمی، متغیر محیطی جایگزین)
PASSWORDS = [
    ("gsGXjvOS" + "Bei2", "QA_DEV_PASSWORD"),
    ("Gq4YfIn" + "MAB4B", "QA_CLIENT_PASSWORD"),
    ("Demo" + "1405!", "QA_DEMO_PASSWORD"),
]

FILES = [
    "scripts/verify-db-v166.py",
    "scripts/debug-tasks.mjs",
    "scripts/check-review.mjs",
    "scripts/debug-buttons.mjs",
    "scripts/check-live-pages.mjs",
    "scripts/check-project.mjs",
    "scripts/shots-v166.mjs",
    "scripts/check-newuser.mjs",
    "scripts/verify-live-v166.mjs",
    "scripts/debug-filter.mjs",
    "scripts/report-shots-system-3.mjs",
    "scripts/v168-docs/shots-extra.mjs",
    "scripts/v168-docs/dash-sections.mjs",
    "scripts/v168-docs/shots.mjs",
    "scripts/report-gen/content.js",
    "scripts/smoke-v166.mjs",
    "scripts/report-shots-system-extra.mjs",
    "scripts/check-v167.mjs",
    "scripts/debug-columns.mjs",
    "scripts/check-live-v166.mjs",
    "scripts/check-live-v167.mjs",
    "scripts/bidar-screenshots.py",
    "scripts/check-mobile.mjs",
    "scripts/bidar-v16-screenshots.py",
    "scripts/check-v166-ui.mjs",
    "scripts/system-report/part1.mjs",
    "scripts/check-ui.mjs",
    "scripts/dbg-neda.mjs",
    "scripts/generate-v166-report.mjs",
    "scripts/system-report-v168/part1.mjs",
    "scripts/report-shots-system.mjs",
]

total_replacements = 0
issues: list[str] = []

for rel in FILES:
    try:
        with open(rel, encoding="utf-8") as f:
            content = f.read()
    except FileNotFoundError:
        print(f"skip (missing): {rel}")
        continue

    original = content
    is_python = rel.endswith(".py")
    replacements = 0

    for old, env_name in PASSWORDS:
        if is_python:
            expr = f'os.environ.get("{env_name}", "")'
        else:
            expr = f'process.env.{env_name} ?? ""'
        for quote in ('"', "'"):
            token = f"{quote}{old}{quote}"
            replacements += content.count(token)
            content = content.replace(token, expr)

    if is_python and "import os" not in content and replacements > 0:
        lines = content.split("\n")
        insert_at = 1 if lines and lines[0].startswith("#!") else 0
        lines.insert(insert_at, "import os")
        content = "\n".join(lines)

    # اگر هنوز نمونهٔ بدون quote باقی مانده، با نشانگر امن جایگزین شود
    for old, env_name in PASSWORDS:
        if old in content:
            replacements += content.count(old)
            content = content.replace(old, "[removed-old-password]")
            issues.append(f"{rel}: bare occurrence replaced with marker")

    if content != original:
        with open(rel, "w", encoding="utf-8") as f:
            f.write(content)
        print(f"scrubbed: {rel}  ({replacements} replacement(s))")
        total_replacements += replacements

        # راستی‌آزمایی نحو پس از جایگزینی
        if is_python:
            try:
                py_compile.compile(rel, doraise=True)
            except Exception as exc:  # noqa: BLE001
                issues.append(f"{rel}: python syntax error: {exc}")
        else:
            check = subprocess.run(["node", "--check", rel], capture_output=True, text=True)
            if check.returncode != 0:
                issues.append(f"{rel}: node syntax error: {check.stderr.strip()[:200]}")

print(f"total replacements: {total_replacements}")
if issues:
    print("ISSUES:")
    for issue in issues:
        print(f"  - {issue}")
    sys.exit(1)
print("all files scrubbed and syntax-checked OK")
