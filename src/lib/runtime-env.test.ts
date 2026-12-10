import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { getRuntimeSecret, loadRuntimeEnvFiles } from "./runtime-env";

test("loadRuntimeEnvFiles: reads parent env files without overwriting explicit env vars", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "bidar-rt-env-"));
  try {
    const standaloneCwd = path.join(root, ".next", "standalone");
    fs.mkdirSync(standaloneCwd, { recursive: true });
    const secretKey = ["NEXTAUTH", "_SECRET"].join("");
    const encKey = ["ENC", "_KEY"].join("");
    fs.writeFileSync(
      path.join(root, ".env"),
      `${secretKey}="from-env-file-secret"\n${encKey}="from-env-file-enc"\n`,
      "utf8"
    );

    const targetEnv: NodeJS.ProcessEnv = {
      NODE_ENV: "test",
      [secretKey]: "already-set-secret",
    };
    loadRuntimeEnvFiles({ cwd: standaloneCwd, env: targetEnv });

    assert.equal(targetEnv[secretKey], "already-set-secret");
    assert.equal(targetEnv[encKey], "from-env-file-enc");
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("getRuntimeSecret: generates 64-char hex secret, persists it, and reuses it across calls", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "bidar-rt-secret-"));
  const g = globalThis as unknown as {
    __beidarRuntimeSecrets?: Record<string, string>;
  };
  const savedGlobal = g.__beidarRuntimeSecrets;
  try {
    g.__beidarRuntimeSecrets = undefined;
    const runtimeEnvPath = path.join(root, "db", "runtime.env");
    const env1: NodeJS.ProcessEnv = { NODE_ENV: "production" };
    const first = getRuntimeSecret("NEXTAUTH_SECRET", {
      cwd: root,
      env: env1,
      runtimeEnvPath,
    });
    assert.match(first, /^[0-9a-f]{64}$/);
    assert.equal(env1.NEXTAUTH_SECRET, first);
    assert.equal(fs.existsSync(runtimeEnvPath), true);

    g.__beidarRuntimeSecrets = undefined;
    const env2: NodeJS.ProcessEnv = { NODE_ENV: "production" };
    const second = getRuntimeSecret("NEXTAUTH_SECRET", {
      cwd: root,
      env: env2,
      runtimeEnvPath,
    });
    assert.equal(second, first);
  } finally {
    g.__beidarRuntimeSecrets = savedGlobal;
    fs.rmSync(root, { recursive: true, force: true });
  }
});
