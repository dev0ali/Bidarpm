"use client";

import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function AppErrorBoundary({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main
      dir="rtl"
      className="flex min-h-[70vh] flex-col items-center justify-center gap-4 px-4 text-center"
    >
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-destructive/10 text-destructive">
        <AlertTriangle className="h-6 w-6" aria-hidden="true" />
      </div>
      <div className="space-y-1.5">
        <h1 className="text-xl font-semibold text-foreground">در پردازش این بخش مشکلی پیش آمد</h1>
        <p className="max-w-md text-sm leading-7 text-muted-foreground">
          احتمالاً یک خطای موقت رخ داده است. صفحه را دوباره بارگذاری کنید یا به داشبورد برگردید.
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2">
        <Button type="button" onClick={() => reset()}>
          تلاش مجدد
        </Button>
        <Button asChild variant="outline">
          <Link href="/dashboard">رفتن به داشبورد</Link>
        </Button>
      </div>
    </main>
  );
}
