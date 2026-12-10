"use client";

import { CircleHelp } from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { BOARD_COLUMNS, TASK_STATUS, type TaskStatusKey } from "@/lib/constants";

/**
 * راهنمای وضعیت‌های وظیفه — BDR-169-12، بازآرایی BDR-169-39 §7:
 * جدول بر اساس چهار ستون برد گروه‌بندی می‌شود تا با زیرعنوان‌های ستون‌ها هماهنگ باشد.
 */
const GUIDE: Record<string, { meaning: string; who: string }> = {
  BACKLOG: { meaning: "کارِ هنوز وارد برنامه نشده؛ در درصد پیشرفت حساب نمی‌شود.", who: "مدیر پروژه، مجری" },
  NOT_STARTED: { meaning: "آمادهٔ شروع؛ مسئول و موعد مشخص شده است.", who: "مدیر پروژه، مجری" },
  CHANGES_REQUESTED: { meaning: "ناظر تغییر مشخصی خواسته است؛ دلیل روی کارت است.", who: "ناظر ثبت می‌کند؛ مجری اصلاح می‌کند" },
  IN_PROGRESS: { meaning: "کار روی آن شروع شده است.", who: "مدیر پروژه، مجری" },
  IN_REVIEW: { meaning: "برای تصمیم ناظر ارسال شده است.", who: "ناظر تصمیم می‌گیرد؛ مجری ارسال می‌کند" },
  WAITING_FOR_DATA: { meaning: "برای ادامه به اطلاعات یا پاسخ نیاز دارد.", who: "مدیر پروژه، مجری" },
  AWAITING_SUPERVISOR_APPROVAL: { meaning: "نسخهٔ اصلاح‌شده آمادهٔ تصمیم نهایی است.", who: "ناظر تصمیم می‌گیرد" },
  COMPLETED: { meaning: "کار کامل و تأیید شده است.", who: "مدیر پروژه، مجری" },
  CANCELLED: { meaning: "کار بدون انجام بسته شده است.", who: "مدیر پروژه" },
};

export function StatusGuidePopover() {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8 gap-1.5 text-xs"
          aria-label="راهنمای وضعیت‌ها"
        >
          <CircleHelp className="h-4 w-4" aria-hidden="true" />
          راهنمای وضعیت‌ها
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-96" dir="rtl">
        <p className="text-sm font-semibold">وضعیت کارها چه معنایی دارند؟</p>
        <div className="mt-2 space-y-3">
          {BOARD_COLUMNS.map((col) => (
            <div key={col.key}>
              <p className="rounded-md bg-brand-soft px-2 py-1 text-xs font-bold text-primary">
                {col.title}
                <span className="mr-1 font-medium text-muted-foreground">— {col.subtitle}</span>
              </p>
              <ul className="mt-1.5 space-y-1.5">
                {(col.statuses as readonly TaskStatusKey[]).map((s) => {
                  const item = GUIDE[s];
                  if (!item) return null;
                  return (
                    <li key={s} className="rounded-lg bg-muted/60 p-2.5 text-xs leading-5">
                      <p className="font-semibold text-foreground">{TASK_STATUS[s]?.label ?? s}</p>
                      <p className="mt-0.5 text-muted-foreground">{item.meaning}</p>
                      <p className="mt-0.5 text-muted-foreground/90">تغییر توسط: {item.who}</p>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
        <p className="mt-3 border-t pt-2 text-xs leading-5 text-muted-foreground">
          اعتبار نهایی انتقال‌ها همیشه در سرور بررسی می‌شود؛ اگر گزینه‌ای غیرفعال است،
          به این دلیل است که چرخهٔ کار اجازهٔ آن را نمی‌دهد.
        </p>
      </PopoverContent>
    </Popover>
  );
}
