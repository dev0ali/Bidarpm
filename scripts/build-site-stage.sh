#!/bin/bash
# ساخت stage جدید برای دیپلوی ZCode Sites (هر بار از صفر)
set -euo pipefail
cd "$(dirname "$0")/.."
STAGE=.zcode-site/stage
rm -rf .zcode-site
mkdir -p "$STAGE"
cp -a .next/standalone/. "$STAGE"/
cd "$STAGE"
# حذف موارد غیر-runtime و رازها (هرگز .env بسته‌بندی نمی‌شود)
rm -rf docs download dev.log AGENTS.md Caddyfile bun.lock skills examples \
  .env .env.local public/*.zip
# دیتابیس: snapshot فعلی سندباکس (قبل از دیپلوی، پشتیبان بگیرید!)
cp ../../db/custom.db db/custom.db
# اسکریپت راه‌اندازی از قالب
cp ${STAGE_START_SCRIPT:-../../scripts/zcode-start.sh} start.sh
chmod +x start.sh

# --- رفع باگ بسته‌بندی @prisma در ZCode Sites ---
# .next/node_modules/@prisma/client-XXXX سیم‌لینک به node_modules/@prisma/client است.
# بسته‌بند سیم‌لینک‌ها را دنبال می‌کند و پوشهٔ مقصد را «بازدید‌شده» علامت می‌زند،
# در نتیجه پکیج واقعی node_modules/@prisma/client اصلاً وارد بسته نمی‌شود و
# در cloud خطای "Cannot find module @prisma/client/runtime/library.js" می‌گیریم.
# راه‌حل: سیم‌لینک را با پکیج مینیمال واقعی (package.json + main) جایگزین می‌کنیم
# تا هر دو مسیر به‌صورت فایل واقعی بسته‌بندی شوند.
find .next/node_modules -type l 2>/dev/null | while read -r link; do
  target="$(readlink -f "$link")"
  rm "$link"
  mkdir -p "$link"
  cp "$target/package.json" "$link/package.json" 2>/dev/null || true
  main_js="$(node -e "try{console.log(require('$target/package.json').main||'')}catch(e){}")"
  for f in default.js index.js; do
    if [ -f "$target/$f" ]; then cp "$target/$f" "$link/$f"; fi
  done
done
echo "[stage] سیم‌لینک‌های node_modules واقعی شدند: $(find .next/node_modules -type l | wc -l) باقی مانده"
echo "[stage] آماده شد: $(du -sh . | cut -f1), $(find . -type f | wc -l) فایل"
