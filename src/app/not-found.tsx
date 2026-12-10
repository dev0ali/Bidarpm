import Link from "next/link";

export default function GlobalNotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-3 bg-background px-4 text-center">
      <h1 className="text-xl font-semibold">صفحه یا مورد موردنظر پیدا نشد.</h1>
      <p className="max-w-md text-sm leading-7 text-muted-foreground">
        آدرس واردشده معتبر نیست، دسترسی به آن محدود شده یا مورد نظر جابه‌جا شده است.
      </p>
      <Link
        href="/dashboard"
        className="mt-1 inline-flex items-center rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition hover:opacity-90"
      >
        رفتن به داشبورد
      </Link>
    </main>
  );
}
