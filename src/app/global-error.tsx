"use client";

export default function GlobalErrorBoundary({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="fa" dir="rtl">
      <body className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background px-4 text-center text-foreground">
        <h1 className="text-xl font-semibold">در بارگذاری سامانه مشکلی پیش آمد</h1>
        <p className="max-w-md text-sm leading-7 text-muted-foreground">
          خطای غیرمنتظره‌ای رخ داد. لطفاً دوباره تلاش کنید یا به صفحهٔ اصلی برگردید.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => reset()}
            className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition hover:opacity-90"
          >
            تلاش مجدد
          </button>
          <a
            href="/dashboard"
            className="rounded-lg border border-border bg-card px-4 py-2 text-sm font-medium text-foreground transition hover:bg-muted"
          >
            رفتن به داشبورد
          </a>
        </div>
      </body>
    </html>
  );
}
