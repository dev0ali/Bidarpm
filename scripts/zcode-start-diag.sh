#!/bin/bash
# نسخهٔ تشخیصی start.sh — فقط وضعیت متغیرها را گزارش می‌کند (بدون مقادیر)
set -uo pipefail
cd "$(dirname "$0")"

export PORT="${PORT:-3000}"
export HOSTNAME=0.0.0.0
export NODE_ENV=production

DIAG="public/diag.txt"
{
  echo "time=$(date -Is)"
  echo "pwd=$(pwd)"
  echo "bash=$BASH_VERSION"
  echo "node=$(command -v node) ($(node --version 2>/dev/null))"
  echo "app_writable=$(touch .diag-test 2>/dev/null && rm -f .diag-test && echo yes || echo no)"
  echo "db_writable=$(touch db/.diag-test 2>/dev/null && rm -f db/.diag-test && echo yes || echo no)"
} > "$DIAG" 2>&1 || true

RUNTIME_ENV="db/runtime.env"
if [ ! -f "$RUNTIME_ENV" ]; then
  mkdir -p db >> "$DIAG" 2>&1
  node - "$RUNTIME_ENV" <<'NODE' >> "$DIAG" 2>&1
const fs = require("fs");
const crypto = require("crypto");
const out = process.argv[2];
fs.writeFileSync(out, [
  `NEXTAUTH_SECRET=${crypto.randomBytes(32).toString("hex")}`,
  `ENC_KEY=${crypto.randomBytes(32).toString("hex")}`,
].join("\n") + "\n", { mode: 0o600 });
NODE
  echo "heredoc_exit=$?" >> "$DIAG"
fi
echo "runtime_env=$([ -f "$RUNTIME_ENV" ] && echo present || echo MISSING)" >> "$DIAG" || true
set -a
. "./$RUNTIME_ENV" >> "$DIAG" 2>&1 || echo "source_failed=$?" >> "$DIAG"
set +a
echo "nextauth_secret_set=$([ -n "${NEXTAUTH_SECRET:-}" ] && echo yes || echo no)" >> "$DIAG" || true
echo "enc_key_set=$([ -n "${ENC_KEY:-}" ] && echo yes || echo no)" >> "$DIAG" || true
echo "db_url=${DATABASE_URL:-unset}" >> "$DIAG" || true
echo "public_url=${SITE_PUBLIC_URL:-unset}" >> "$DIAG" || true

export DATABASE_URL="${DATABASE_URL:-file:$(pwd)/db/custom.db}"
export SITE_PUBLIC_URL="${SITE_PUBLIC_URL:-https://bidar-868f.zai-ai.site}"
export NEXTAUTH_URL="$SITE_PUBLIC_URL"

exec node server.js
