import assert from "node:assert/strict";
import crypto from "node:crypto";
import test, { after, before } from "node:test";
import { db } from "./db";
import { generateTempPassword, TEMP_PASSWORD_ALPHABET } from "./password-temp";
import {
  SESSION_MAX_AGE_ADMIN_SEC,
  SESSION_MAX_AGE_MEMBER_SEC,
  isSessionExpiredForRole,
} from "./auth";
import { formatRetryAfterFa } from "./rate-limit";
import { validateFile } from "./attachments";
import { requireSiteAdmin } from "./admin";
import type { SessionUser } from "./session";

const SUFFIX = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

function fakeUser(role: "MEMBER" | "SITE_ADMIN"): SessionUser {
  return {
    id: `u-${SUFFIX}`,
    name: "کاربر تست",
    email: `sec-${SUFFIX}@example.test`,
    role: "DEVELOPER",
    globalRole: role,
    accountStatus: "ACTIVE",
    aiEnabled: true,
    mustChangePassword: false,
  };
}

let testUserId = "";

before(async () => {
  const user = await db.user.create({
    data: {
      email: `sec-test-${SUFFIX}@example.test`,
      name: "تست امنیت ۱.۶.۹.۶",
      passwordHash: "not-used",
    },
  });
  testUserId = user.id;
});

after(async () => {
  if (testUserId) {
    await db.passwordReset.deleteMany({ where: { userId: testUserId } });
    await db.user.deleteMany({ where: { id: testUserId } });
  }
});

test("generateTempPassword: طول دقیق ۸ کاراکتر، الفبای ایمن و تصادفی بودن", () => {
  const seen = new Set<string>();
  for (let i = 0; i < 12; i++) {
    const pw = generateTempPassword();
    assert.equal(pw.length, 8);
    for (const ch of pw) {
      assert.ok(TEMP_PASSWORD_ALPHABET.includes(ch), `کاراکتر خارج از الفبای مجاز: ${ch}`);
      assert.ok(!["0", "O", "1", "l", "I"].includes(ch), `کاراکتر مبهم نباید تولید شود: ${ch}`);
    }
    seen.add(pw);
  }
  assert.ok(seen.size >= 10, "رمزهای موقت تولیدشده باید تصادفی و متمایز باشند");
});

test("سقف عمر نشست بر اساس نقش: مدیر ۲۴ ساعت، عضو ۷ روز", () => {
  const now = 1_750_000_000_000;
  assert.equal(SESSION_MAX_AGE_ADMIN_SEC, 24 * 60 * 60);
  assert.equal(SESSION_MAX_AGE_MEMBER_SEC, 7 * 24 * 60 * 60);

  // عضو عادی در ۶ روز هنوز معتبر، بعد از ۷ روز منقضی
  assert.equal(isSessionExpiredForRole(now - 6 * 24 * 60 * 60 * 1000, "MEMBER", now), false);
  assert.equal(
    isSessionExpiredForRole(now - (SESSION_MAX_AGE_MEMBER_SEC * 1000 + 1000), "MEMBER", now),
    true
  );

  // مدیر سامانه در ۲۳ ساعت هنوز معتبر، بعد از ۲۴ ساعت منقضی
  assert.equal(isSessionExpiredForRole(now - 23 * 60 * 60 * 1000, "SITE_ADMIN", now), false);
  assert.equal(
    isSessionExpiredForRole(now - (SESSION_MAX_AGE_ADMIN_SEC * 1000 + 1000), "SITE_ADMIN", now),
    true
  );
});

test("formatRetryAfterFa: تبدیل دقیق مدت انتظار به ثانیه و دقیقه فارسی", () => {
  assert.equal(formatRetryAfterFa(0), "چند لحظه");
  assert.equal(formatRetryAfterFa(30), "۳۰ ثانیه");
  assert.equal(formatRetryAfterFa(90), "۲ دقیقه");
  assert.equal(formatRetryAfterFa(900), "۱۵ دقیقه");
});

test("validateFile: رد فایل جعلی (پسوند PNG با محتوای SVG یا ناقص) و پذیرش PNG واقعی", () => {
  const svgSpoof = validateFile(
    "evil.png",
    "image/png",
    Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>")
  );
  assert.equal(svgSpoof.ok, false);

  const mimeMismatch = validateFile(
    "doc.pdf",
    "text/html",
    Buffer.from("%PDF-1.7 fake body")
  );
  assert.equal(mimeMismatch.ok, false);

  const truncated = validateFile("tiny.png", "image/png", Buffer.from([0x89, 0x50, 0x4e]));
  assert.equal(truncated.ok, false);

  const validPng = validateFile(
    "valid.png",
    "image/png",
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00])
  );
  assert.equal(validPng.ok, true);
});

test("مصرف یک‌بارمصرف توکن بازیابی رمز: تلاش هم‌زمان دوم رد می‌شود", async () => {
  const rawToken = crypto.randomBytes(24).toString("hex");
  const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
  const record = await db.passwordReset.create({
    data: {
      userId: testUserId,
      tokenHash,
      expiresAt: new Date(Date.now() + 60 * 60 * 1000),
    },
  });

  const firstClaim = await db.passwordReset.updateMany({
    where: { id: record.id, usedAt: null, expiresAt: { gte: new Date() } },
    data: { usedAt: new Date() },
  });
  const secondClaim = await db.passwordReset.updateMany({
    where: { id: record.id, usedAt: null, expiresAt: { gte: new Date() } },
    data: { usedAt: new Date() },
  });

  assert.equal(firstClaim.count, 1);
  assert.equal(secondClaim.count, 0);
});

test("افزایش sessionVersion در دیتابیس برای باطل‌سازی فوری نشست کاربر", async () => {
  const beforeUser = await db.user.findUniqueOrThrow({
    where: { id: testUserId },
    select: { sessionVersion: true },
  });
  const updated = await db.user.update({
    where: { id: testUserId },
    data: { sessionVersion: { increment: 1 } },
    select: { sessionVersion: true },
  });
  assert.equal(updated.sessionVersion, beforeUser.sessionVersion + 1);
});

test("کنترل دسترسی مدیر سامانه: کاربر MEMBER با requireSiteAdmin رد می‌شود", async () => {
  await assert.rejects(() => requireSiteAdmin(fakeUser("MEMBER")));
  await requireSiteAdmin(fakeUser("SITE_ADMIN"));
});
