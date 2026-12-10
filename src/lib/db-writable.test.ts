import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { isSqliteWritable, resolveSqliteDbPath } from "./db-writable";

test("resolveSqliteDbPath: strips query strings and hash fragments from file URLs", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "bidar-dbpath-"));
  try {
    const dbFile = path.join(root, "db", "custom.db");
    fs.mkdirSync(path.dirname(dbFile), { recursive: true });
    fs.writeFileSync(dbFile, "SQLite format 3\0");

    assert.equal(
      resolveSqliteDbPath({ url: `file:${dbFile}?connection_limit=1#frag`, cwd: root }),
      dbFile
    );
    assert.equal(
      resolveSqliteDbPath({ url: `file://${dbFile}?mode=ro`, cwd: root }),
      dbFile
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("resolveSqliteDbPath: resolves relative paths from cwd, prisma/, and standalone parent directories", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "bidar-standalone-"));
  try {
    const dbFile = path.join(root, "db", "custom.db");
    const prismaDb = path.join(root, "prisma", "dev.db");
    const standaloneCwd = path.join(root, ".next", "standalone");
    fs.mkdirSync(path.dirname(dbFile), { recursive: true });
    fs.mkdirSync(path.dirname(prismaDb), { recursive: true });
    fs.mkdirSync(standaloneCwd, { recursive: true });
    fs.writeFileSync(dbFile, "SQLite format 3\0");
    fs.writeFileSync(prismaDb, "SQLite format 3\0");

    assert.equal(
      resolveSqliteDbPath({ url: "file:./db/custom.db", cwd: standaloneCwd }),
      dbFile
    );
    assert.equal(
      resolveSqliteDbPath({ url: "file:./dev.db", cwd: standaloneCwd }),
      prismaDb
    );
    assert.equal(
      resolveSqliteDbPath({ url: "", cwd: standaloneCwd }),
      dbFile
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("resolveSqliteDbPath: falls back to cwd/db when absolute DATABASE_URL points to another container root", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "bidar-relocated-"));
  try {
    const dbFile = path.join(root, "db", "custom.db");
    fs.mkdirSync(path.dirname(dbFile), { recursive: true });
    fs.writeFileSync(dbFile, "SQLite format 3\0");

    assert.equal(
      resolveSqliteDbPath({ url: "file:/nonexistent-root/db/custom.db", cwd: root }),
      dbFile
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("resolveSqliteDbPath: returns null for non-file database URLs", () => {
  assert.equal(
    resolveSqliteDbPath({ url: "postgresql://user:pass@localhost:5432/beidar" }),
    null
  );
});

test("isSqliteWritable: verifies parent directory writability when DB file does not yet exist", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "bidar-writable-"));
  try {
    const missingInWritableDir = path.join(root, "new-dir", "custom.db");
    assert.equal(isSqliteWritable(missingInWritableDir), true);

    const blockedAsFile = path.join(root, "blocked-parent");
    fs.writeFileSync(blockedAsFile, "not a directory");
    assert.equal(isSqliteWritable(path.join(blockedAsFile, "custom.db")), false);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
