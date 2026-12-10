#!/usr/bin/env node
/**
 * آماده‌سازی دیتابیس آزمون و اجرای تست‌های واحد — v1.6.9 (BDR-169-04 / BDR-169-24)
 *
 * ۱) یک دیتابیس SQLite آزمونِ تازه در db/test.db ساخته می‌شود (gitignore است
 *    و هر بار از نو ساخته می‌شود؛ دیتابیس اصلی لمس نمی‌شود).
 * ۲) اسکیمای فعلی با `prisma db push` روی همان دیتابیس اعمال می‌شود.
 * ۳) تست‌های `src/lib/*.test.ts` با tsx و node:test اجرا می‌شوند.
 */
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TEST_DB = path.join(ROOT, "db", "test.db");
const TEST_URL = `file:${TEST_DB}`;

// ۱) دیتابیس آزمون تازه
for (const suffix of ["", "-wal", "-shm"]) {
  fs.rmSync(TEST_DB + suffix, { force: true });
}
fs.mkdirSync(path.dirname(TEST_DB), { recursive: true });

// ۲) اعمال اسکیما روی دیتابیس آزمون (بدون لمس دیتابیس اصلی)
execFileSync("npx", ["prisma", "db", "push", "--skip-generate"], {
  cwd: ROOT,
  stdio: "inherit",
  env: { ...process.env, DATABASE_URL: TEST_URL },
});

// ۳) اجرای تست‌ها با tsx + node:test
const result = spawnSync("npx", ["tsx", "--test", "src/lib/*.test.ts"], {
  cwd: ROOT,
  stdio: "inherit",
  env: { ...process.env, DATABASE_URL: TEST_URL },
});
process.exit(result.status ?? 1);
