"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, X } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export function ClientOnboarding({ userId }: { userId: string }) {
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
    <Card className="mb-6 border-primary/20 bg-brand-soft/40">
      <CardHeader className="flex flex-row items-start justify-between gap-3 pb-2">
        <CardTitle className="text-base font-semibold text-foreground">
          راهنمای سریع کار با نمای نظارت
        </CardTitle>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={handleDismiss}
          className="h-8 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground whitespace-nowrap shrink-0"
          aria-label="بستن راهنمای نظارت"
        >
          <X className="h-3.5 w-3.5" />
          <span>متوجه شدم</span>
        </Button>
      </CardHeader>
      <CardContent className="space-y-3 text-sm leading-6 text-foreground/90">
        <p>
          از اینجا می‌توانید روند انجام پروژه، گزارش‌های منتشرشده و مواردی را که نیاز به پاسخ شما دارند دنبال کنید. برای پرسیدن سؤال از بخش گفت‌وگو استفاده کنید.
        </p>
        <ul className="grid gap-2 sm:grid-cols-3">
          <li className="flex items-center gap-2 rounded-lg border bg-card px-3 py-2 text-xs font-medium">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />
            <span>مشاهده وضعیت پروژه</span>
          </li>
          <li className="flex items-center gap-2 rounded-lg border bg-card px-3 py-2 text-xs font-medium">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />
            <span>دیدن آخرین گزارش پیشرفت</span>
          </li>
          <li className="flex items-center gap-2 rounded-lg border bg-card px-3 py-2 text-xs font-medium">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />
            <span>پاسخ به سؤال یا درخواست تأیید</span>
          </li>
        </ul>
      </CardContent>
    </Card>
  );
}
