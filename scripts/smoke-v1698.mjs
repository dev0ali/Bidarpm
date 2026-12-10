// BDR-169-62 §6 (v1.6.9.8) — Smoke Test پس از استقرار.
//
// بررسی‌ها:
//  ۱) /api/auth/providers نباید 127.0.0.1 یا localhost داشته باشد.
//  ۲) ورود با حساب مدیر سامانه موفق شود.
//  ۳) خروج و ورود مجدد موفق شود.
//  ۴) ورود ناموفق رد شود (پاسخ خطای NextAuth با json:true در body است، نه status).
//
// اعتبارنامه‌ها فقط از متغیر محیطی خوانده می‌شوند:
//  BIDAR_ADMIN_EMAIL, BIDAR_ADMIN_PASSWORD, BIDAR_BASE_URL
//
// اجرا:  BIDAR_ADMIN_EMAIL=... BIDAR_ADMIN_PASSWORD=... node scripts/smoke-v1698.mjs

const BASE = (process.env.BIDAR_BASE_URL || "http://127.0.0.1:3000").replace(/\/$/, "");
const ADMIN_EMAIL = process.env.BIDAR_ADMIN_EMAIL || "";
const ADMIN_PASSWORD = process.env.BIDAR_ADMIN_PASSWORD || "";

const results = [];
function report(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
}

/**
 * کوکی‌جار ساده — نشست csrf و توکن‌ها را بین درخواست‌ها حفظ می‌کند
 * (بدون این، اعتبارسنجی CSRF دوجزئی NextAuth رد می‌شود).
 */
class CookieJar {
  constructor() {
    this.jar = new Map();
  }
  absorb(res) {
    const list =
      typeof res.headers.getSetCookie === "function"
        ? res.headers.getSetCookie()
        : [res.headers.get("set-cookie") || ""];
    for (const line of list) {
      const [pair] = line.split(";");
      const eq = pair.indexOf("=");
      if (eq > 0) this.jar.set(pair.slice(0, eq).trim(), pair.slice(eq + 1).trim());
    }
  }
  get header() {
    return Array.from(this.jar.entries())
      .map(([k, v]) => `${k}=${v}`)
      .join("; ");
  }
  get sessionCookieLine() {
    for (const [name, value] of this.jar.entries()) {
      if (name === "next-auth.session-token" || name === "__Secure-next-auth.session-token") {
        return `${name}=${value}`;
      }
    }
    return null;
  }
  hasSession() {
    return Boolean(this.sessionCookieLine);
  }
  clear() {
    this.jar.clear();
  }
}

async function login(email, password, jar) {
  jar.clear();
  const csrfRes = await fetch(`${BASE}/api/auth/csrf`);
  jar.absorb(csrfRes);
  const csrf = await csrfRes.json();
  const body = new URLSearchParams({
    csrfToken: csrf.csrfToken,
    email,
    password,
    callbackUrl: `${BASE}/check-role`,
    json: "true",
  });
  const res = await fetch(`${BASE}/api/auth/callback/credentials`, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Cookie: jar.header,
    },
    body,
    redirect: "manual",
  });
  jar.absorb(res);
  const text = await res.text();
  let data = {};
  try {
    data = JSON.parse(text);
  } catch {
    data = {};
  }
  return {
    ok: jar.hasSession() && !data.error,
    jar,
    error: data.error || null,
  };
}

async function main() {
  // ۱) Providerها نباید URL محلی داشته باشند.
  const providersRes = await fetch(`${BASE}/api/auth/providers`);
  const raw = await providersRes.text();
  const hasLocal =
    raw.includes("127.0.0.1") || raw.includes("//localhost") || raw.includes("http://localhost");
  report(
    "api/auth/providers بدون URL محلی",
    providersRes.ok && !hasLocal,
    hasLocal ? "شناسهٔ localhost/127.0.0.1 در پاسخ یافت شد" : ""
  );

  if (!ADMIN_EMAIL || !ADMIN_PASSWORD) {
    console.log(
      "\nاطلاعات ورود (BIDAR_ADMIN_EMAIL/BIDAR_ADMIN_PASSWORD) داده نشد؛ فقط بررسی Provider اجرا شد."
    );
    return finish();
  }

  // ۲) ورود مدیر سامانه.
  const first = await login(ADMIN_EMAIL, ADMIN_PASSWORD, new CookieJar());
  report("ورود مدیر سامانه", first.ok, first.error ? `خطا: ${first.error}` : "");

  if (first.ok && first.jar.sessionCookieLine) {
    // نشست معتبر است؟
    const sessionRes = await fetch(`${BASE}/api/auth/session`, {
      headers: { Cookie: first.jar.sessionCookieLine },
    });
    const session = await sessionRes.json();
    report("نشست پس از ورود معتبر است", Boolean(session?.user?.email));

    // ۳) خروج و ورود مجدد.
    const csrf2Res = await fetch(`${BASE}/api/auth/csrf`);
    first.jar.absorb(csrf2Res);
    const csrf2 = await csrf2Res.json();
    const signout = await fetch(`${BASE}/api/auth/signout`, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Cookie: first.jar.header,
      },
      body: new URLSearchParams({ csrfToken: csrf2.csrfToken, json: "true" }),
      redirect: "manual",
    });
    first.jar.absorb(signout);
    report(
      "خروج موفق",
      signout.ok || signout.status === 302 || signout.status === 303
    );

    const second = await login(ADMIN_EMAIL, ADMIN_PASSWORD, new CookieJar());
    report("ورود مجدد پس از خروج", second.ok, second.error ? `خطا: ${second.error}` : "");
  }

  // ۴) ورود ناموفق باید رد شود (خطای CredentialsSignin در body می‌آید).
  const bad = await login(ADMIN_EMAIL, "wrong-password-not-real", new CookieJar());
  report("ورود ناموفق رد می‌شود", !bad.ok);

  return finish();
}

function finish() {
  const failed = results.filter((r) => !r.ok);
  console.log(`\nخلاصه: ${results.length - failed.length}/${results.length} موفق`);
  if (failed.length > 0) process.exit(1);
}

main().catch((err) => {
  console.error("Smoke test خطا خورد:", err?.message || err);
  process.exit(1);
});
