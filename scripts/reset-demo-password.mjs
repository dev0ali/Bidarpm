import { createRequire } from "node:module";
const require = createRequire("/home/z/my-project/package.json");
const bcrypt = require("bcryptjs");
import Database from "better-sqlite3";

const email = process.argv[2];
const password = process.argv[3];
const db = new Database("/home/z/my-project/db/custom.db");
const hash = bcrypt.hashSync(password, 12);
const info = db
  .prepare("UPDATE User SET passwordHash = ?, mustChangePassword = 0 WHERE email = ?")
  .run(hash, email);
console.log(email, "updated rows:", info.changes);
const row = db.prepare("SELECT passwordHash FROM User WHERE email = ?").get(email);
console.log("verify:", bcrypt.compareSync(password, row.passwordHash) ? "OK" : "FAIL");
db.close();
