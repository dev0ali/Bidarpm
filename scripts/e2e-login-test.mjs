// تست ورود سرتاسری با NextAuth credentials — روی یک آدرس مشخص
// رمز فقط از آرگومان یا env — طبق انضباط BDR-169 (بدون نگه‌داری رمز در فایل)
const BASE = process.argv[2] || "http://127.0.0.1:3000";
const EMAIL = process.argv[3] || "dev@example.com";
const PASSWORD = process.argv[4] || process.env.QA_LOGIN_PASSWORD || "";
if (!PASSWORD) {
  console.error("usage: node scripts/e2e-login-test.mjs <base> <email> <password>");
  process.exit(2);
}

// ۱) CSRF
const csrfRes = await fetch(`${BASE}/api/auth/csrf`, { redirect: "manual" });
const csrf = await csrfRes.json();
const cookies = (csrfRes.headers.getSetCookie?.() ?? []).map((c) => c.split(";")[0]);
console.log("csrf ok:", Boolean(csrf.csrfToken), "| cookies:", cookies.length);

// ۲) POST credentials callback
const body = new URLSearchParams({
  csrfToken: csrf.csrfToken,
  email: EMAIL,
  password: PASSWORD,
  callbackUrl: `${BASE}/`,
  json: "true",
});
const loginRes = await fetch(`${BASE}/api/auth/callback/credentials`, {
  method: "POST",
  headers: {
    "Content-Type": "application/x-www-form-urlencoded",
    Cookie: cookies.join("; "),
  },
  body: body.toString(),
  redirect: "manual",
});
const loginCookies = (loginRes.headers.getSetCookie?.() ?? []);
const sessionCookie = loginCookies.find((c) => c.includes("session-token"));
const location = loginRes.headers.get("location") || "";
console.log("login status:", loginRes.status, "| session-cookie:", Boolean(sessionCookie), "| redirect:", location);

// ۳) GET / با کوکی نشست
if (sessionCookie) {
  const all = [...cookies, sessionCookie.split(";")[0]].join("; ");
  const home = await fetch(`${BASE}/`, { headers: { Cookie: all }, redirect: "manual" });
  console.log("GET / with session:", home.status, "| location:", home.headers.get("location") || "-");
  const session = await fetch(`${BASE}/api/auth/session`, { headers: { Cookie: all } });
  const s = await session.json();
  console.log("session user:", s?.user?.email ?? "(none)", "| role:", s?.user?.role ?? s?.user?.globalRole ?? "-");
}
