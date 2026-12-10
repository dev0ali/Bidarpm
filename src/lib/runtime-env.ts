import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const globalForRuntimeEnv = globalThis as unknown as {
  __beidarRuntimeSecrets?: Partial<Record<"NEXTAUTH_SECRET" | "ENC_KEY", string>>;
  __beidarRuntimeWarned?: Set<string>;
};

function parseEnvContent(content: string): Map<string, string> {
  const map = new Map<string, string>();
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    if (!key) continue;
    let val = trimmed.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (val) map.set(key, val);
  }
  return map;
}

function candidateRoots(cwd: string, extraDirs: string[] = []): string[] {
  const dirs: string[] = [];
  const push = (d: string) => {
    const norm = path.normalize(d);
    if (!dirs.includes(norm)) dirs.push(norm);
  };
  let cur = cwd;
  for (let depth = 0; depth < 3; depth++) {
    push(cur);
    const parent = path.dirname(cur);
    if (parent === cur) break;
    cur = parent;
  }
  for (const extra of extraDirs) {
    if (extra) push(extra);
  }
  return dirs;
}

function applyMissingFromFile(filePath: string, targetEnv: NodeJS.ProcessEnv): void {
  try {
    if (!fs.existsSync(/*turbopackIgnore: true*/ filePath)) return;
    const parsed = parseEnvContent(
      fs.readFileSync(/*turbopackIgnore: true*/ filePath, "utf8")
    );
    for (const [k, v] of parsed.entries()) {
      if (!targetEnv[k]?.trim()) {
        targetEnv[k] = v;
      }
    }
  } catch {
    // نادیده‌گرفتن خطای خواندن فایل محیطی اختیاری
  }
}

export function loadRuntimeEnvFiles(options?: {
  cwd?: string;
  extraDirs?: string[];
  env?: NodeJS.ProcessEnv;
}): void {
  const cwd = options?.cwd ?? process.cwd();
  const targetEnv = options?.env ?? process.env;
  const roots = candidateRoots(cwd, options?.extraDirs);

  for (const root of roots) {
    for (const rel of [".env.local", ".env", path.join("db", "runtime.env")]) {
      applyMissingFromFile(
        path.resolve(/*turbopackIgnore: true*/ root, rel),
        targetEnv
      );
    }
  }

  applyMissingFromFile(
    path.join(/*turbopackIgnore: true*/ os.tmpdir(), "beidar-project-management-runtime.env"),
    targetEnv
  );
}

function tryPersistSecret(
  key: "NEXTAUTH_SECRET" | "ENC_KEY",
  value: string,
  candidates: string[]
): void {
  for (const filePath of candidates) {
    try {
      const dir = path.dirname(filePath);
      fs.mkdirSync(/*turbopackIgnore: true*/ dir, { recursive: true, mode: 0o700 });
      const existing = fs.existsSync(/*turbopackIgnore: true*/ filePath)
        ? parseEnvContent(fs.readFileSync(/*turbopackIgnore: true*/ filePath, "utf8"))
        : new Map<string, string>();
      if (!existing.get(key)) {
        existing.set(key, value);
      }
      const lines = Array.from(existing.entries()).map(([k, v]) => `${k}="${v}"`);
      const tmpFile = `${filePath}.tmp-${process.pid}-${Date.now()}`;
      fs.writeFileSync(/*turbopackIgnore: true*/ tmpFile, lines.join("\n") + "\n", {
        mode: 0o600,
      });
      fs.chmodSync(/*turbopackIgnore: true*/ tmpFile, 0o600);
      fs.renameSync(/*turbopackIgnore: true*/ tmpFile, /*turbopackIgnore: true*/ filePath);
      return;
    } catch {
      // محل نوشتن ممکن است فقط-خواندنی باشد؛ گزینهٔ بعدی بررسی می‌شود.
    }
  }
}

function warnOnce(key: string, message: string): void {
  if (!globalForRuntimeEnv.__beidarRuntimeWarned) {
    globalForRuntimeEnv.__beidarRuntimeWarned = new Set();
  }
  if (globalForRuntimeEnv.__beidarRuntimeWarned.has(key)) return;
  globalForRuntimeEnv.__beidarRuntimeWarned.add(key);
  console.warn(message);
}

export function getRuntimeSecret(
  key: "NEXTAUTH_SECRET" | "ENC_KEY",
  options?: {
    cwd?: string;
    env?: NodeJS.ProcessEnv;
    runtimeEnvPath?: string;
  }
): string {
  const targetEnv = options?.env ?? process.env;
  const cwd = options?.cwd ?? process.cwd();

  const direct = targetEnv[key]?.trim();
  if (direct) return direct;

  loadRuntimeEnvFiles({ cwd, env: targetEnv });
  const loaded = targetEnv[key]?.trim();
  if (loaded) return loaded;

  if (!globalForRuntimeEnv.__beidarRuntimeSecrets) {
    globalForRuntimeEnv.__beidarRuntimeSecrets = {};
  }
  const cached = globalForRuntimeEnv.__beidarRuntimeSecrets[key];
  if (cached) {
    targetEnv[key] = cached;
    return cached;
  }

  const generated = crypto.randomBytes(32).toString("hex");
  const persistTargets = [
    ...(options?.runtimeEnvPath ? [options.runtimeEnvPath] : []),
    path.resolve(/*turbopackIgnore: true*/ cwd, "db", "runtime.env"),
    path.join(/*turbopackIgnore: true*/ os.tmpdir(), "beidar-project-management-runtime.env"),
  ];
  tryPersistSecret(key, generated, persistTargets);

  // اگر فرایند دیگری هم‌زمان کلید را نوشته بود همان را بردار تا نشست‌ها هم‌خوان بمانند.
  loadRuntimeEnvFiles({ cwd, env: targetEnv });
  const finalVal = targetEnv[key]?.trim() || generated;
  targetEnv[key] = finalVal;
  globalForRuntimeEnv.__beidarRuntimeSecrets[key] = finalVal;

  if (targetEnv.NODE_ENV === "production") {
    warnOnce(
      key,
      `[runtime-env] ${key} was not set in environment; using runtime-provisioned secret.`
    );
  }
  return finalVal;
}

export function ensureRuntimeAuthSecret(): string {
  return getRuntimeSecret("NEXTAUTH_SECRET");
}

export function ensureRuntimeEncKey(): string {
  return getRuntimeSecret("ENC_KEY");
}
