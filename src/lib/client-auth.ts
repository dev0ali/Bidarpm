/**
 * ورود با ایمیل و رمز بدون استفاده از helper کلی next-auth.
 *
 * چرا؟ helper `signIn` پیش از ارسال، فهرست Providerها را با fetch می‌گیرد و در قطع
 * ارتباط، مسیر مرورگر را به صفحهٔ خطای next-auth تغییر می‌دهد؛ این رفتار در سند
 * ۱.۶.۳ (B163-01) به‌عنوان از دست رفتن فرم گزارش شده است. این تابع فقط دو درخواست
 * CSRF و Callback را انجام می‌دهد و خطا را به فرم برمی‌گرداند.
 */
export type LoginResult = { ok: boolean; error?: string };

export async function loginWithPassword(
  email: string,
  password: string,
  callbackUrl: string
): Promise<LoginResult> {
  const csrfRes = await fetch("/api/auth/csrf", {
    credentials: "same-origin",
    headers: { Accept: "application/json" },
  });
  if (!csrfRes.ok) throw new Error("CSRF_REQUEST_FAILED");
  const csrf = (await csrfRes.json()) as { csrfToken?: string };
  if (!csrf.csrfToken) throw new Error("CSRF_TOKEN_MISSING");

  const body = new URLSearchParams({
    csrfToken: csrf.csrfToken,
    email,
    password,
    callbackUrl,
    json: "true",
  });

  const res = await fetch("/api/auth/callback/credentials", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
    credentials: "same-origin",
  });

  let data: { url?: string; error?: string } = {};
  try {
    data = (await res.json()) as { url?: string; error?: string };
  } catch {
    data = {};
  }

  if (res.ok && data.url) return { ok: true };
  return { ok: false, error: "ایمیل یا رمز عبور درست نیست." };
}
