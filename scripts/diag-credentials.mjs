// تشخیص مشکل ورود: مقایسهٔ رمزهای اعلام‌شده با هش‌های rotation-v169.sql و وضعیت فعلی DB
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";

const p = new PrismaClient();

// رمزها فقط از طریق env — طبق انضباط BDR-169 (بدون نگه‌داری رمز در فایل)
const REQUIRED = ["QA_DEV_PASSWORD", "QA_CLIENT_PASSWORD", "QA_DEMO_PASSWORD"];
for (const k of REQUIRED) {
  if (!process.env[k]) {
    console.error(`missing env: ${k}`);
    process.exit(2);
  }
}
const PROVIDED = {
  dev: process.env.QA_DEV_PASSWORD,
  client: process.env.QA_CLIENT_PASSWORD,
  demo: process.env.QA_DEMO_PASSWORD,
};

const SQL_HASHES = {
  dev: "$2b$12$xOSZYutkRFkp4jDBR8e08.NWMD4omXT04avSbDyTrfJetzk6EAG6G",
  client: "$2b$12$tGgCFM4Lur/38zUq9tWu1.ng/k9GaVsB2IyAOgeDSvLZlVY6Jsb62",
  demo: "$2b$12$ctJYJdIx.opjhu8Mk2o4XeTotE5zfeYcVR4GPRqw1F7RTh3eIaVe.",
};

const EMAILS = {
  dev: "dev@example.com",
  client: "client@example.com",
  demo: ["reza@bidar.local", "neda@bidar.local", "ali@bidar.local", "maryam@bidar.local",
    "kaveh@bidar.local", "elham@bidar.local", "pouya@bidar.local", "negar@bidar.local"],
};

const verify = (pw, hash) => bcrypt.compareSync(pw, hash);

console.log("=== ۱) رمزهای اعلام‌شده در برابر هش‌های داخل rotation-v169.sql ===");
for (const k of Object.keys(PROVIDED)) {
  console.log(`${k}: ${verify(PROVIDED[k], SQL_HASHES[k]) ? "MATCH" : "NO-MATCH"}`);
}

console.log("\n=== ۲) وضعیت فعلی DB محلی ===");
for (const [k, emails] of Object.entries(EMAILS)) {
  const list = Array.isArray(emails) ? emails : [emails];
  for (const email of list) {
    const u = await p.user.findUnique({
      where: { email },
      select: { email: true, accountStatus: true, mustChangePassword: true, passwordHash: true, sessionVersion: true },
    });
    if (!u) { console.log(`${email}: NOT FOUND`); continue; }
    const matchProvided = verify(PROVIDED[k], u.passwordHash);
    console.log(
      `${email}: status=${u.accountStatus} mustChange=${u.mustChangePassword} ` +
      `hashPrefix=${u.passwordHash.slice(0, 12)}… providedPasswordWorks=${matchProvided}`
    );
  }
}

console.log("\n=== ۳) نشانگر چرخش رمز در SecurityEvent ===");
const marker = await p.securityEvent.count({
  where: { type: "PASSWORD_RESET", detail: "credential-rotation:v1.6.9" },
});
console.log(`marker rows: ${marker}`);

await p.$disconnect();
