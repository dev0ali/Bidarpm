#!/bin/bash
# Build a fresh ZCode Sites stage for Bidar Project Manager (v1.6.9.5) from the
# standalone build. Fixes applied:
#   - strip .env files (secrets never ship; start.sh exports config)
#   - drop sharp linuxmusl variants (never loaded on Debian glibc)
#   - REPLACE SYMLINKS WITH REAL COPIES: the packer dedups visited real
#     directories, so a symlink like .next/node_modules/@prisma/client-xxx
#     -> node_modules/@prisma/client would get its target dropped from the
#     tar (the symlink is walked first, ".next" sorts before "node_modules"),
#     breaking Prisma in the cloud.
#   - write a clean production start.sh (PKG_DB_VERSION=1.6.8-seed2)
set -euo pipefail
cd /home/z/my-project

STAGE=.zcode-site/stage

echo "[1/8] fresh stage dir"
rm -rf "$STAGE"
mkdir -p "$STAGE"

echo "[2/8] copy standalone output"
cp -r .next/standalone/. "$STAGE/"

echo "[3/8] remove env files and non-runtime project files from stage"
rm -f "$STAGE/.env" "$STAGE/.env.local"
rm -rf "$STAGE/download" "$STAGE/upload" "$STAGE/skills" "$STAGE/src" "$STAGE/prisma" \
       "$STAGE/tsconfig.tsbuildinfo" "$STAGE/README.md" "$STAGE/CHANGELOG.md" \
       "$STAGE/AGENTS.md" "$STAGE/PROJECT_SPEC.md" \
       "$STAGE/BEIDAR_V1_4_EXECUTION_BLUEPRINT_FA.md" "$STAGE/BEIDAR_V1_4_IMPLEMENTATION_REPORT_FA.md" \
       "$STAGE/BEIDAR_V1_5_IMPLEMENTATION_REPORT_FA.md" "$STAGE/BEIDAR_V1_5_PHASE0_REPORT_FA.md" \
       "$STAGE/SECURITY-PATCH-V1.6.5.md" "$STAGE/SOURCE-INFO.txt" "$STAGE/Caddyfile" \
       "$STAGE/database-dump.sql" "$STAGE/tool-results" "$STAGE/tests" "$STAGE/examples" \
       "$STAGE/db" "$STAGE/scripts" "$STAGE/node_modules/.cache" 2>/dev/null || true

echo "[4/8] copy client-side static assets and public/"
cp -r .next/static "$STAGE/.next/static"
rm -rf "$STAGE/public"
mkdir -p "$STAGE/public"
cp -r public/. "$STAGE/public/"

echo "[5/8] ship the SQLite database and the v1.6→v1.6.8 migration runner"
mkdir -p "$STAGE/db" "$STAGE/scripts"
cp db/custom.db "$STAGE/db/custom.db"
cp prisma/migrations/20261206000000_v1_6_three_level_workflow/migration.sql "$STAGE/db/migration-v16.sql"
cp prisma/migrations/20261206010000_v1_6_2_password_reset_requests/migration.sql "$STAGE/db/migration-v162.sql"
cp prisma/migrations/20261206020000_v1_6_3_reset_tracking/migration.sql "$STAGE/db/migration-v163.sql"
cp prisma/migrations/20261206030000_v1_6_4_accounts/migration.sql "$STAGE/db/migration-v164.sql"
cp prisma/migrations/20261206100000_v1_6_6_redesign/migration.sql "$STAGE/db/migration-v166.sql"
cp prisma/migrations/20261208000000_v1_6_8_bdr15_document_publish/migration.sql "$STAGE/db/migration-v168.sql"
# backfill انتشار نسخه‌های سند (BDR-15) — بخشی از migration-v168 داخل بسته است.
cat >> "$STAGE/db/migration-v168.sql" << 'EOF'

-- Backfill (BDR-15): سندهای منتشرشدهٔ موجود — نسخهٔ جاری به‌عنوان منتشرشده علامت می‌خورد
UPDATE "DocumentVersion"
SET "publishedAt" = COALESCE(
  (SELECT d."updatedAt" FROM "Document" d WHERE d."id" = "DocumentVersion"."documentId"),
  "DocumentVersion"."createdAt"
),
"publishedById" = (SELECT d."updatedById" FROM "Document" d WHERE d."id" = "DocumentVersion"."documentId")
WHERE "isCurrent" = 1
  AND "documentId" IN (SELECT "id" FROM "Document" WHERE "isPublished" = 1)
  AND "publishedAt" IS NULL;
EOF
cp scripts/zcode-site/apply-migration.mjs "$STAGE/scripts/apply-migration.mjs"
# v1.6.9 (BDR-169): جدول RateLimitBucket + تعویض یک‌بارهٔ رمز حساب‌های نمونه
# (نشانگر SecurityEvent جلوگیری از اعمال مجدد را می‌کند؛ PKG_DB_VERSION عمداً
# تغییر نکرده تا دادهٔ نمونهٔ مستقر جایگزین نشود و فقط migration درجا اعمال شود).
cp scripts/rotation-v169.sql "$STAGE/db/migration-v169.sql"
# v1.6.9.3 hotfix: همگرایی حساب‌های نمونه با برگهٔ اعتبارنامه‌ها (بدون تغییر
# PKG_DB_VERSION تا دادهٔ مستقر جایگزین نشود؛ نشانگر SecurityEvent درجا idempotent است).
cp scripts/credential-fix-v1693.sql "$STAGE/db/migration-v1693-credfix.sql"

echo "[6/8] drop foreign (musl) sharp variants"
rm -rf "$STAGE/node_modules/@img/sharp-linuxmusl-x64" \
       "$STAGE/node_modules/@img/sharp-libvips-linuxmusl-x64" 2>/dev/null || true

echo "[7/8] replace every symlink with a real copy of its target"
pass=0
while true; do
  links=$(find "$STAGE" -type l || true)
  [ -z "$links" ] && break
  pass=$((pass+1))
  echo "  pass $pass:"
  while IFS= read -r link; do
    target=$(readlink -f "$link")
    echo "    $link -> $target"
    rm "$link"
    if [ -d "$target" ]; then
      cp -r "$target" "$link"
    else
      cp "$target" "$link"
    fi
  done <<< "$links"
done

echo "[8/8] write start.sh"
cp scripts/zcode-site/start.sh.tmpl "$STAGE/start.sh"
chmod +x "$STAGE/start.sh"

echo "done: $STAGE"
du -sh "$STAGE"
