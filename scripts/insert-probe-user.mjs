// Insert a temporary probe user (mustChangePassword=1) into a COPY of the db.
// Uses python via child_process for the SQLite update (better-sqlite3 not installed).
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
const require = createRequire("/home/z/my-project/package.json");
const bcrypt = require("bcryptjs");

const hash = bcrypt.hashSync("Probe-Temp-166x!", 12);
const now = Date.now();
const py = `
import sqlite3, sys
conn = sqlite3.connect('/home/z/my-project/.deploy-tmp/test-verify.db')
try:
    conn.execute("""INSERT INTO User (id, email, name, passwordHash, role, globalRole, accountStatus,
      jobTitle, aiEnabled, sessionVersion, mustChangePassword, notificationPrefsJson, uiPrefsJson,
      createdAt, updatedAt)
     VALUES ('probe-v166-user-0001', 'v166-probe@bidar.local', 'کاربر آزمون حذف‌شدنی', ?, 'DEVELOPER', 'SITE_ADMIN', 'ACTIVE',
      'آزمون', 0, 0, 1, '{}', '{}', ?, ?)""", (sys.argv[1], sys.argv[2], sys.argv[2]))
    conn.commit()
    print('probe user inserted')
except sqlite3.IntegrityError as e:
    print('already present:', e)
conn.close()
`;
const out = execFileSync("python3", ["-c", py, hash, String(now)], { encoding: "utf8" });
console.log(out.trim());
