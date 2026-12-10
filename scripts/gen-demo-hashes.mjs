#!/usr/bin/env node
/**
 * ساخت هش bcrypt برای رمز حساب‌های نمونه — v1.6.9 (BDR-169-02)
 *
 * رمز از متغیر محیطی خوانده می‌شود و در هیچ فایلی ذخیره نمی‌شود:
 *   QA_DEV_PASSWORD     رمز حساب dev@example.com
 *   QA_CLIENT_PASSWORD  رمز حساب client@example.com
 *   QA_DEMO_PASSWORD    رمز مشترک حساب‌های دمو
 *
 * اجرا:
 *   QA_DEV_PASSWORD='...' QA_CLIENT_PASSWORD='...' node scripts/gen-demo-hashes.mjs
 *
 * خروجی فقط هش است و می‌توانید آن را در ابزار Seed/Restore استفاده کنید.
 */
import process from "node:process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const bcrypt = require("bcryptjs");

const targets = [
  { label: "dev@example.com", env: "QA_DEV_PASSWORD" },
  { label: "client@example.com", env: "QA_CLIENT_PASSWORD" },
  { label: "demo-accounts", env: "QA_DEMO_PASSWORD" },
];

let missing = 0;
for (const target of targets) {
  const password = process.env[target.env];
  if (!password) {
    console.error(`متغیر محیطی ${target.env} تنظیم نشده است.`);
    missing += 1;
    continue;
  }
  console.log(`${target.label}: ${bcrypt.hashSync(password, 12)}`);
}

if (missing > 0) process.exit(1);
