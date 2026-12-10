import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-xl p-8 text-center">
      <h1 className="text-xl font-semibold leading-snug">صفحه یا پروژهٔ مورد نظر پیدا نشد</h1>
      <p className="mt-2 text-sm leading-7 text-muted-foreground">
        ممکن است آدرس تغییر کرده باشد یا حساب شما به این بخش دسترسی نداشته باشد.
      </p>
      <Link
        href="/"
        className="mt-4 inline-block rounded text-sm font-medium text-primary underline decoration-primary/40 underline-offset-4 hover:decoration-primary"
      >
        بازگشت به خانه
      </Link>
    </div>
  );
}
