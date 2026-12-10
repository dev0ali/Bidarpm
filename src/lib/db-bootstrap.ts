import fs from "node:fs";
import path from "node:path";
import type { PrismaClient } from "@prisma/client";

/**
 * تجزیهٔ امن فایل‌های SQL مهاجرت به دستورات منفرد (پشتیبانی از رشته‌ها و کامنت‌ها)
 * تا در نبود یا خالی‌بودن دیتابیس SQLite، اسکیما بدون نیاز به CLI آماده شود.
 */
export function splitSqlStatements(sql: string): string[] {
  const statements: string[] = [];
  let current = "";
  let inSingle = false;
  let inDouble = false;
  let inLineComment = false;
  let inBlockComment = false;

  for (let i = 0; i < sql.length; i += 1) {
    const ch = sql[i];
    const next = sql[i + 1] ?? "";

    if (inLineComment) {
      if (ch === "\n") {
        inLineComment = false;
        current += ch;
      }
      continue;
    }

    if (inBlockComment) {
      if (ch === "*" && next === "/") {
        inBlockComment = false;
        i += 1;
      }
      continue;
    }

    if (!inSingle && !inDouble) {
      if (ch === "-" && next === "-") {
        inLineComment = true;
        i += 1;
        continue;
      }
      if (ch === "/" && next === "*") {
        inBlockComment = true;
        i += 1;
        continue;
      }
    }

    if (ch === "'" && !inDouble) {
      current += ch;
      if (inSingle && next === "'") {
        current += next;
        i += 1;
      } else {
        inSingle = !inSingle;
      }
      continue;
    }

    if (ch === '"' && !inSingle) {
      current += ch;
      if (inDouble && next === '"') {
        current += next;
        i += 1;
      } else {
        inDouble = !inDouble;
      }
      continue;
    }

    if (ch === ";" && !inSingle && !inDouble) {
      const trimmed = current.trim();
      if (trimmed) statements.push(trimmed);
      current = "";
      continue;
    }

    current += ch;
  }

  const tail = current.trim();
  if (tail) statements.push(tail);
  return statements;
}

export function findMigrationsDir(cwd: string = process.cwd()): string | null {
  let dir = cwd;
  for (let depth = 0; depth < 4; depth += 1) {
    const candidate = path.resolve(/*turbopackIgnore: true*/ dir, "prisma", "migrations");
    try {
      if (fs.existsSync(/*turbopackIgnore: true*/ candidate)) return candidate;
    } catch {
      // ادامه به والد
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return null;
}

export async function ensureSqliteSchemaReady(db: PrismaClient): Promise<boolean> {
  const existing = (await db.$queryRawUnsafe<Array<{ name: string }>>(
    "SELECT name FROM sqlite_master WHERE type='table' AND name='AppSetting' LIMIT 1"
  )) as Array<{ name: string }>;

  if (existing.length > 0) return false;

  const migrationsDir = findMigrationsDir();
  if (!migrationsDir) {
    console.warn("[db-bootstrap] prisma/migrations directory not found; skipping auto-migration.");
    return false;
  }

  const entries = fs
    .readdirSync(/*turbopackIgnore: true*/ migrationsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b));

  for (const name of entries) {
    const sqlPath = path.join(/*turbopackIgnore: true*/ migrationsDir, name, "migration.sql");
    if (!fs.existsSync(/*turbopackIgnore: true*/ sqlPath)) continue;
    const rawSql = fs.readFileSync(/*turbopackIgnore: true*/ sqlPath, "utf8");
    const statements = splitSqlStatements(rawSql);
    for (const stmt of statements) {
      await db.$executeRawUnsafe(stmt);
    }
  }

  console.warn(
    `[db-bootstrap] initialized empty SQLite schema (${entries.length} migrations applied).`
  );
  return true;
}
