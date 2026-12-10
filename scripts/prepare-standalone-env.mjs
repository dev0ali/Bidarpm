import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const standaloneDir = path.join(root, ".next", "standalone");

function copyDir(src, dest) {
  fs.cpSync(src, dest, { recursive: true, force: true });
}

if (fs.existsSync(standaloneDir)) {
  for (const file of [".env", ".env.local"]) {
    const src = path.join(root, file);
    const dest = path.join(standaloneDir, file);
    if (fs.existsSync(src)) {
      fs.copyFileSync(src, dest);
    }
  }

  // فایل‌های استاتیک سمت کلاینت — بدون آن‌ها CSS/JS روی standalone به ۴۰۴ می‌خورد
  const staticSrc = path.join(root, ".next", "static");
  const staticDest = path.join(standaloneDir, ".next", "static");
  if (fs.existsSync(staticSrc)) {
    copyDir(staticSrc, staticDest);
    console.log("[standalone] copied .next/static -> .next/standalone/.next/static");
  }

  const publicSrc = path.join(root, "public");
  const publicDest = path.join(standaloneDir, "public");
  if (fs.existsSync(publicSrc)) {
    copyDir(publicSrc, publicDest);
    console.log("[standalone] copied public -> .next/standalone/public");
  }

  const dbSrc = path.join(root, "db", "custom.db");
  const dbDestDir = path.join(standaloneDir, "db");
  const dbDest = path.join(dbDestDir, "custom.db");
  if (fs.existsSync(dbSrc) && !fs.existsSync(dbDest)) {
    fs.mkdirSync(dbDestDir, { recursive: true, mode: 0o700 });
    fs.copyFileSync(dbSrc, dbDest);
    fs.chmodSync(dbDest, 0o600);
    console.log("[standalone] copied db/custom.db -> .next/standalone/db/custom.db");
  }
}

