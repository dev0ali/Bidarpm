import crypto from "node:crypto";
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();

function loadEnv(filePath) {
  if (!fs.existsSync(filePath)) return;
  try {
    const content = fs.readFileSync(filePath, "utf8");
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
      if (val && !process.env[key]) {
        process.env[key] = val;
      }
    }
  } catch {
    // ignore unreadable env files
  }
}

try {
  await import("./ensure-runtime-env.mjs");
} catch (err) {
  console.warn("[start-server] ensure-runtime-env skipped:", err?.message || err);
}

loadEnv(path.join(root, ".env.local"));
loadEnv(path.join(root, ".env"));
loadEnv(path.join(root, "db", "runtime.env"));

if (!process.env.NEXTAUTH_SECRET?.trim()) {
  process.env.NEXTAUTH_SECRET = crypto.randomBytes(32).toString("hex");
}
if (!process.env.ENC_KEY?.trim()) {
  process.env.ENC_KEY = crypto.randomBytes(32).toString("hex");
}

const defaultDbPath = path.join(root, "db", "custom.db");
if (!process.env.DATABASE_URL?.trim()) {
  process.env.DATABASE_URL = `file:${defaultDbPath}`;
} else if (process.env.DATABASE_URL.startsWith("file:")) {
  const configured = process.env.DATABASE_URL.slice("file:".length).split("?")[0];
  if (configured && path.isAbsolute(configured) && !fs.existsSync(configured) && fs.existsSync(defaultDbPath)) {
    process.env.DATABASE_URL = `file:${defaultDbPath}`;
  }
}

try {
  const dbDir = path.dirname(defaultDbPath);
  if (!fs.existsSync(dbDir)) {
    fs.mkdirSync(dbDir, { recursive: true, mode: 0o700 });
  }
} catch {
  // filesystem may be read-only; runtime fallback will handle it
}

const prismaCli = path.join(root, "node_modules", "prisma", "build", "index.js");
if (fs.existsSync(prismaCli)) {
  try {
    execFileSync(process.execPath, [prismaCli, "migrate", "deploy"], {
      cwd: root,
      stdio: "inherit",
      env: process.env,
    });
  } catch (err) {
    console.warn("[start-server] prisma migrate deploy did not succeed at startup:", err?.message || err);
  }
}

const port = String(process.env.PORT || "3000");
const standaloneServer = path.join(root, ".next", "standalone", "server.js");

if (fs.existsSync(standaloneServer)) {
  if (!fs.existsSync(path.join(root, ".next", "standalone", ".next", "static"))) {
    try {
      await import("./prepare-standalone-env.mjs");
    } catch (err) {
      console.warn("[start-server] prepare-standalone-env skipped:", err?.message || err);
    }
  }

  const child = spawn(process.execPath, [standaloneServer], {
    cwd: path.dirname(standaloneServer),
    stdio: "inherit",
    env: {
      ...process.env,
      NODE_ENV: "production",
      PORT: port,
      HOSTNAME: "0.0.0.0",
    },
  });

  for (const sig of ["SIGINT", "SIGTERM"]) {
    process.on(sig, () => child.kill(sig));
  }
  child.on("exit", (code) => process.exit(code ?? 0));
} else {
  const nextCli = path.join(root, "node_modules", "next", "dist", "bin", "next");
  const child = spawn(process.execPath, [nextCli, "start", "-p", port, "-H", "0.0.0.0"], {
    cwd: root,
    stdio: "inherit",
    env: {
      ...process.env,
      NODE_ENV: "production",
    },
  });

  for (const sig of ["SIGINT", "SIGTERM"]) {
    process.on(sig, () => child.kill(sig));
  }
  child.on("exit", (code) => process.exit(code ?? 0));
}
