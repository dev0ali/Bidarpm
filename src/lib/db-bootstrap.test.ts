import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { PrismaClient } from "@prisma/client";
import { ensureSqliteSchemaReady, splitSqlStatements } from "./db-bootstrap";

test("splitSqlStatements: ignores comments and preserves semicolons inside quotes", () => {
  const sql = `
    -- Create table comment; should be ignored
    CREATE TABLE "Sample" ("id" TEXT PRIMARY KEY, "note" TEXT DEFAULT 'a;b');
    /* Multi-line
       comment; ignored */
    INSERT INTO "Sample" ("id", "note") VALUES ('1', 'hello; ''world''');
  `;
  const stmts = splitSqlStatements(sql);
  assert.equal(stmts.length, 2);
  assert.match(stmts[0], /^CREATE TABLE "Sample"/);
  assert.match(stmts[1], /'hello; ''world'''/);
});

test("ensureSqliteSchemaReady: bootstraps empty SQLite DB from prisma/migrations cleanly and is idempotent", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bidar-bootstrap-"));
  const dbPath = path.join(dir, "fresh.db");
  const client = new PrismaClient({ datasourceUrl: `file:${dbPath}` });
  try {
    const initialized = await ensureSqliteSchemaReady(client);
    assert.equal(initialized, true);

    const settingCount = await client.appSetting.count();
    const userCount = await client.user.count();
    assert.ok(settingCount >= 0);
    assert.equal(userCount, 0);

    const secondRun = await ensureSqliteSchemaReady(client);
    assert.equal(secondRun, false);
  } finally {
    await client.$disconnect();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
