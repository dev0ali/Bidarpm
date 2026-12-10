"use client";

import { useEffect, useState } from "react";
import { HelpCircle, X } from "lucide-react";
import { faNum } from "@/lib/format";

const STEPS = [
  "مشاهده وضعیت پروژه",
  "دیدن آخرین گزارش پیشرفت",
  "پاسخ به سؤال یا درخواست تأیید",
];

/**
 * بنر راهنمای سریع نمای نظارت (کرم، قابل بستن) — جایگزین کارت راهنمای قبلی
 * از همان کلید ذخیره‌سازی onboarding استفاده می‌کند تا تنظیم کاربر قبلی حفظ شود.
 */
export function QuickGuideBanner({ userId }: { userId: string }) {
  const storageKey = `beidar:client-onboarding-dismissed:${userId}`;
  const [dismissed, setDismissed] = useState(true);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const saved = window.localStorage.getItem(storageKey) === "1";
    setDismissed(saved);
    setHydrated(true);
  }, [storageKey]);

  if (!hydrated || dismissed) return null;

  function handleDismiss() {
    window.localStorage.setItem(storageKey, "1");
    setDismissed(true);
  }

  return (
    <section
      className="relative rounded-2xl border border-amber-200/80 bg-[#fdf6e7] p-5"
      aria-labelledby="client-quick-guide-title"
    >
      <div className="flex items-start gap-3.5">
        <span
          aria-hidden="true"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-gold/25 text-amber-700"
        >
          <HelpCircle className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1 space-y-2">
          <h2 id="client-quick-guide-title" className="text-sm font-bold text-foreground">
            راهنمای سریع پیگیری و نظارت بر پروژه
          </h2>
          <p className="text-sm leading-6 text-muted-foreground">
            روند پروژه، گزارش‌های منتشرشده و مواردی را که نیاز به پاسخ شما دارند دنبال کنید.
            برای پرسیدن سؤال از بخش گفت‌وگو استفاده کنید.
          </p>
        </div>
        <button
          type="button"
          onClick={handleDismiss}
          className="shrink-0 rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-amber-100/70 hover:text-foreground"
          aria-label="بستن راهنما"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="mt-3.5 flex flex-wrap gap-2">
        {STEPS.map((step, i) => (
          <span
            key={step}
            className="inline-flex items-center rounded-full border border-amber-200/90 bg-white px-3 py-1.5 text-xs font-medium text-foreground"
          >
            {faNum(i + 1)}. {step}
          </span>
        ))}
      </div>
    </section>
  );
}
