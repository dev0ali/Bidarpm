import { NextResponse, type NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";
import { ensureRuntimeAuthSecret } from "@/lib/runtime-env";

// BDR-169-21: حذف unsafe-inline از script-src با nonce یک‌بارمصرف به ازای هر درخواست.
// فقط احراز هویت در proxy بررسی می‌شود؛ نقش‌ها در سمت سرور (صفحات و اکشن‌ها) اعمال می‌شوند.

/** مسیرهای عمومی — CSP رویشان اعمال می‌شود اما ریدایرکت ورود ندارند. */
const PUBLIC_PAGES = [
  "/login",
  "/register",
  "/forgot-password",
  "/reset-status",
  "/reset-password",
  "/auth-error",
  "/signin-issue",
  "/invite",
];

function isPublicPage(pathname: string): boolean {
  return PUBLIC_PAGES.some((p) => pathname === p || pathname.startsWith(p + "/"));
}

/**
 * BDR-169-21 §3: سیاست هدف برای اسکریپت‌ها:
 * script-src 'self' 'nonce-{NONCE}' 'strict-dynamic'
 * style-src 'self' 'unsafe-inline' (ریسک پذیرفته‌شدهٔ سند؛ ثبت‌شده در توضیح PR)
 * frame-ancestors: در Production قابل سخت‌گیری با متغیر محیطی FRAME_ANCESTORS='none'؛
 * پیش‌فرض فهرست مجاز محیط پیش‌نمایش و دامنه‌های معرفی‌شده حفظ شده است.
 */
function buildCsp(nonce: string, isDev: boolean): string {
  const scriptSrc = isDev
    ? "script-src 'self' 'unsafe-inline' 'unsafe-eval';"
    : `script-src 'self' 'nonce-${nonce}' 'strict-dynamic';`;
  const frameAncestors =
    process.env.FRAME_ANCESTORS?.trim() ||
    "'self' https://aistudio.google.com https://*.google.com https://*.ai.studio https://*.run.app https://*.zai-ai.site https://*.space-z.ai";
  return (
    "default-src 'self'; base-uri 'self'; " +
    `frame-ancestors ${frameAncestors}; ` +
    "form-action 'self'; " +
    "img-src 'self' data: blob:; font-src 'self' data:; style-src 'self' 'unsafe-inline'; " +
    scriptSrc +
    " connect-src 'self'; object-src 'none'"
  );
}

export async function proxy(req: NextRequest) {
  // nonce تصادفی ۱۲۸ بیتی برای هر درخواست
  const nonce = Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString("base64");
  const csp = buildCsp(nonce, process.env.NODE_ENV === "development");

  const requestHeaders = new Headers(req.headers);
  // Next.js با دیدن nonce در سرصفحهٔ CSP درخواست، آن را روی اسکریپت‌های خودش می‌گذارد.
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  const finish = (response: NextResponse) => {
    response.headers.set("Content-Security-Policy", csp);
    response.headers.set("x-nonce", nonce);
    response.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
    return response;
  };

  if (isPublicPage(req.nextUrl.pathname)) {
    return finish(NextResponse.next({ request: { headers: requestHeaders } }));
  }

  // BDR-169-52: هدایت دائمی (۳۰۸) مسیرهای قدیمی به مقصد واحد «صندوق و پیام‌ها».
  // این هدایت در proxy انجام می‌شود تا پیش از رندر صفحه و با کد وضعیت واقعی ۳۰۸ برگردد.
  if (req.nextUrl.pathname === "/inbox") {
    return finish(NextResponse.redirect(new URL("/requests", req.url), 308));
  }
  if (req.nextUrl.pathname === "/messages" && !req.nextUrl.searchParams.get("with")) {
    const target = new URL("/requests", req.url);
    target.searchParams.set("tab", "messages");
    const room = req.nextUrl.searchParams.get("room");
    if (room) target.searchParams.set("room", room);
    return finish(NextResponse.redirect(target, 308));
  }

  const secret = ensureRuntimeAuthSecret();
  const cookieName = req.cookies.has("__Secure-next-auth.session-token")
    ? "__Secure-next-auth.session-token"
    : "next-auth.session-token";

  const token = await getToken({
    req,
    secret,
    cookieName,
  });

  if (!token?.uid) {
    // BDR-169-65 (v1.6.9.8): درخواست API بدون نشست پاسخ ساخت‌یافتهٔ 401 JSON می‌گیرد،
    // نه هدایت به صفحهٔ ورود؛ مصرف‌کنندهٔ API و تست خودکار باید خطای احراز هویت را
    // واضح ببینند. روت خودش نیز همین قرارداد را دارد.
    if (req.nextUrl.pathname.startsWith("/api/")) {
      return finish(
        NextResponse.json({ ok: false, error: "UNAUTHENTICATED" }, { status: 401 })
      );
    }
    const loginUrl = new URL("/login", req.url);
    loginUrl.searchParams.set(
      "callbackUrl",
      req.nextUrl.pathname + req.nextUrl.search
    );
    // اگر کوکی نشست وجود دارد اما توکن معتبر نیست، کاربر به‌خاطر انقضا/تغییر نشست برگشته است.
    if (req.cookies.has(cookieName)) {
      loginUrl.searchParams.set("expired", "1");
    }
    return finish(NextResponse.redirect(loginUrl));
  }

  // B164-09: تا تغییر رمز موقت، هیچ صفحه یا مسیر اجرایی دیگری باز نمی‌شود.
  if (
    Boolean(token.mustChangePassword) &&
    req.nextUrl.pathname !== "/change-password"
  ) {
    return finish(NextResponse.redirect(new URL("/change-password", req.url)));
  }

  return finish(NextResponse.next({ request: { headers: requestHeaders } }));
}

export const config = {
  matcher: [
    "/",
    "/dashboard/:path*",
    "/projects/:path*",
    "/tasks/:path*",
    "/requests/:path*",
    "/calendar/:path*",
    "/reports/:path*",
    "/client/:path*",
    "/notifications/:path*",
    "/settings/:path*",
    "/admin/:path*",
    "/messages/:path*",
    "/people/:path*",
    "/inbox/:path*",
    "/profile/:path*",
    "/api/files/:path*",
    // BDR-169-21: صفحات عمومی هم CSP با nonce می‌گیرند (بدون ریدایرکت ورود)
    "/login",
    "/register",
    "/forgot-password",
    "/reset-status",
    "/reset-password",
    "/auth-error",
    "/signin-issue",
    "/invite/:path*",
    "/change-password",
  ],
};
