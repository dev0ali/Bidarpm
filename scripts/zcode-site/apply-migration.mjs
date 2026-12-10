// Idempotent in-place upgrade of an older database; the SQL file is argv[2].
import { PrismaClient } from "@prisma/client";
import { readFileSync } from "node:fs";

const file = process.argv[2];
if (!file) {
  console.error("usage: node apply-migration.mjs <sql-file>");
  process.exit(1);
}
const db = new PrismaClient();
const sql = readFileSync(file, "utf8");
const statements = sql
  .split(/;\s*\n/)
  .map((s) => s.replace(/^\s*--.*$/gm, "").trim())
  .filter((s) => s.length > 0);

let applied = 0;
let skipped = 0;
for (const statement of statements) {
  try {
    await db.$executeRawUnsafe(statement);
    applied += 1;
  } catch (error) {
    const message = String(error?.message ?? error);
    if (/duplicate column|already exists/i.test(message)) {
      skipped += 1;
      continue;
    }
    console.error("[migration] failed statement:", message.slice(0, 200));
    throw error;
  }
}
console.log(`[migration] applied=${applied} skipped=${skipped}`);
await db.$disconnect();
