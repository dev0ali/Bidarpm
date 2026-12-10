// بررسی هدایت ۳۰۸ مسیرهای قدیمی با نشست واقعی (BDR-169-52)
const BASE = process.argv[2] || "http://127.0.0.1:3000";
const EMAIL = process.argv[3] || "dev@example.com";
const PASSWORD = process.argv[4] || process.env.QA_LOGIN_PASSWORD || "";
if (!PASSWORD) { console.error("password required"); process.exit(2); }

const csrfRes = await fetch(`${BASE}/api/auth/csrf`, { redirect: "manual" });
const csrf = await csrfRes.json();
const cookies = (csrfRes.headers.getSetCookie?.() ?? []).map((c) => c.split(";")[0]);
const body = new URLSearchParams({ csrfToken: csrf.csrfToken, email: EMAIL, password: PASSWORD, callbackUrl: `${BASE}/`, json: "true" });
const loginRes = await fetch(`${BASE}/api/auth/callback/credentials`, {
  method: "POST",
  headers: { "Content-Type": "application/x-www-form-urlencoded", Cookie: cookies.join("; ") },
  body: body.toString(),
  redirect: "manual",
});
const sessionCookie = (loginRes.headers.getSetCookie?.() ?? []).find((c) => c.includes("session-token"));
const all = [...cookies, sessionCookie.split(";")[0]].join("; ");

for (const path of ["/messages", "/inbox", "/messages?room=abc"]) {
  const res = await fetch(`${BASE}${path}`, { headers: { Cookie: all }, redirect: "manual" });
  console.log(path, "->", res.status, res.headers.get("location") || "-");
}
