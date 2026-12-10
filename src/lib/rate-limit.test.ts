import assert from "node:assert/strict";
import crypto from "node:crypto";
import test from "node:test";
import { rateLimit } from "./rate-limit";
import { db } from "./db";

/**
 * آزمون محدودسازی نرخ پایدار — v1.6.9 (BDR-169-03)
 * شمارنده‌ها در RateLimitBucket ذخیره می‌شوند؛ کلید به‌صورت sha256 است.
 */

const RUN = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

test("یازدهمین درخواست از یک کلید رد می‌شود و شمارنده در دیتابیس می‌ماند", async () => {
  const key = `test-rate-limit:${RUN}:a`;
  const results = [];
  for (let i = 0; i < 11; i += 1) {
    results.push(await rateLimit(key, 10, 60_000));
  }

  assert.equal(results[0].ok, true);
  assert.equal(results[9].ok, true, "دهمین درخواست مجاز است");
  assert.equal(results[10].ok, false, "یازدهمین درخواست رد می‌شود");
  assert.ok(results[10].retryAfterSec >= 1);

  // ماندگاری: bucket در دیتابیس موجود است و کلید به‌صورت هش (نه خام) ذخیره شده است
  const keyHash = crypto.createHash("sha256").update(key, "utf8").digest("hex");
  const bucket = await db.rateLimitBucket.findUnique({ where: { keyHash } });
  assert.ok(bucket, "bucket باید در دیتابیس ذخیره شده باشد");
  assert.equal(bucket.count, 10);
  assert.equal(bucket.keyHash.length, 64);
  assert.equal(bucket.keyHash.includes("test-rate-limit"), false);
});

test("پنجرهٔ تازه شمارنده را از یک شروع می‌کند", async () => {
  const key = `test-rate-limit:${RUN}:b`;
  const first = await rateLimit(key, 1, 60_000);
  const second = await rateLimit(key, 1, 60_000);
  assert.equal(first.ok, true);
  assert.equal(second.ok, false);
});
