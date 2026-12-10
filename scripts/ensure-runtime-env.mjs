import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const envLocalPath = path.join(root, ".env.local");
const envPath = path.join(root, ".env");
const dbPath = path.join(root, "db", "custom.db");

function parseEnv(content) {
  const map = new Map();
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const idx = trimmed.indexOf("=");
    if (idx === -1) continue;
    const key = trimmed.slice(0, idx).trim();
    let val = trimmed.slice(idx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    map.set(key, val);
  }
  return map;
}

function readExistingEnv() {
  const merged = new Map();
  for (const p of [envPath, envLocalPath]) {
    if (fs.existsSync(p)) {
      const parsed = parseEnv(fs.readFileSync(p, "utf8"));
      for (const [k, v] of parsed.entries()) merged.set(k, v);
    }
  }
  return merged;
}

const existing = readExistingEnv();
const dbUrl =
  existing.get("DATABASE_URL") ||
  process.env.DATABASE_URL ||
  `file:${dbPath}`;

const nextauthSecret =
  existing.get("NEXTAUTH_SECRET") ||
  process.env.NEXTAUTH_SECRET ||
  crypto.randomBytes(32).toString("hex");

// Backward compatibility: v1.6.4 derived the encryption key from
// NEXTAUTH_SECRET when ENC_KEY was absent. Preserve that key so existing
// encrypted integration secrets remain decryptable after upgrading.
const legacyNextauthSecret = existing.get("NEXTAUTH_SECRET") || process.env.NEXTAUTH_SECRET;
const encKey =
  existing.get("ENC_KEY") ||
  process.env.ENC_KEY ||
  legacyNextauthSecret ||
  crypto.randomBytes(32).toString("hex");

const nextauthUrl =
  existing.get("NEXTAUTH_URL") ||
  process.env.NEXTAUTH_URL ||
  process.env.APP_URL ||
  "http://127.0.0.1:3000";

const geminiModel =
  existing.get("GEMINI_MODEL") ||
  process.env.GEMINI_MODEL ||
  "gemini-4-hydrogen";

const requiredEnv = new Map([
  ["DATABASE_URL", dbUrl],
  ["NEXTAUTH_URL", nextauthUrl],
  ["NEXTAUTH_SECRET", nextauthSecret],
  ["ENC_KEY", encKey],
  ["GEMINI_MODEL", geminiModel],
]);

function ensureEnvFile(filePath) {
  const current = fs.existsSync(filePath) ? fs.readFileSync(filePath, "utf8") : "";
  const parsed = parseEnv(current);
  const additions = [];
  for (const [key, value] of requiredEnv) {
    if (!parsed.get(key)?.trim()) {
      const escaped = String(value).replaceAll("\\", "\\\\").replaceAll('"', '\\"');
      additions.push(`${key}="${escaped}"`);
    }
  }
  const next = [current.trimEnd(), ...additions].filter(Boolean).join("\n") + "\n";
  fs.writeFileSync(filePath, next, { mode: 0o600 });
  try {
    fs.chmodSync(filePath, 0o600);
  } catch {
    // Windows and some mounted filesystems do not support POSIX permissions.
  }
}

// Preserve existing settings and fill missing values in both files.
// Prisma CLI reads .env by default when running migrate deploy.
ensureEnvFile(envLocalPath);
ensureEnvFile(envPath);

if (!process.env.DATABASE_URL) process.env.DATABASE_URL = dbUrl;
if (!process.env.NEXTAUTH_SECRET) process.env.NEXTAUTH_SECRET = nextauthSecret;
if (!process.env.ENC_KEY) process.env.ENC_KEY = encKey;
if (!process.env.NEXTAUTH_URL) process.env.NEXTAUTH_URL = nextauthUrl;
if (!process.env.GEMINI_MODEL) process.env.GEMINI_MODEL = geminiModel;
