#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"

# ZCode Sites runtime contract: single HTTP service on 0.0.0.0:$PORT (default 3000)
export PORT="${PORT:-3000}"
# bash auto-sets HOSTNAME to the system hostname; Next standalone binds to it — force 0.0.0.0
export HOSTNAME=0.0.0.0
export NODE_ENV=production

# ---- Runtime secrets (never packaged; generated once, stored beside the DB) ----
# On the site instance disk they persist across restarts; on redeploy they are
# regenerated together with the packaged database — secrets and data live and die together.
RUNTIME_ENV="db/runtime.env"
if [ ! -f "$RUNTIME_ENV" ]; then
  mkdir -p db
  node - "$RUNTIME_ENV" <<'NODE'
const fs = require("fs");
const crypto = require("crypto");
const out = process.argv[2];
fs.writeFileSync(out, [
  `NEXTAUTH_SECRET=${crypto.randomBytes(32).toString("hex")}`,
  `ENC_KEY=${crypto.randomBytes(32).toString("hex")}`,
].join("\n") + "\n", { mode: 0o600 });
NODE
fi
set -a
. "./$RUNTIME_ENV"
set +a

# ---- Database: SQLite file shipped pre-migrated (all 18 migrations applied) ----
export DATABASE_URL="${DATABASE_URL:-file:$(pwd)/db/custom.db}"

# ---- Public base URL (پس از نخستین دیپلوی، آدرس پایدار سایت اینجا ثابت می‌شود) ----
export SITE_PUBLIC_URL="${SITE_PUBLIC_URL:-https://bidar-868f.zai-ai.site}"
export NEXTAUTH_URL="$SITE_PUBLIC_URL"

exec node server.js
