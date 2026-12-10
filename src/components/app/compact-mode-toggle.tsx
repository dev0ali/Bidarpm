"use client";

import { useEffect, useState } from "react";
import { Switch } from "@/components/ui/switch";

/**
 * BDR-169-35 §7: «نمایش فشرده» — ارتفاع ردیف جدول‌ها و کارت‌های کانبان ~۲۵٪ کم می‌شود.
 * ترجیح کاربر در localStorage ذخیره می‌شود؛ در موبایل اعمال نمی‌شود (حفظ ناحیهٔ لمس ۴۴px).
 */
export function CompactModeToggle() {
  const [compact, setCompact] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem("compact-mode") === "1";
    setCompact(saved);
    document.documentElement.classList.toggle("compact", saved);
  }, []);

  function toggle(next: boolean) {
    setCompact(next);
    localStorage.setItem("compact-mode", next ? "1" : "0");
    document.documentElement.classList.toggle("compact", next);
  }

  return (
    <div className="flex items-start justify-between gap-3 rounded-lg border bg-white p-3">
      <div className="min-w-0">
        <p className="text-sm font-medium text-foreground">نمایش فشرده</p>
        <p className="mt-0.5 text-xs leading-5 text-muted-foreground">
          ارتفاع ردیف جدول‌ها و کارت‌های کانبان حدود یک‌چهارم کم می‌شود؛ فقط در دسکتاپ اعمال
          می‌شود و پس از بارگذاری مجدد حفظ می‌ماند.
        </p>
      </div>
      <Switch
        dir="ltr"
        checked={compact}
        onCheckedChange={toggle}
        aria-label="نمایش فشرده"
        className="mt-0.5 shrink-0"
      />
    </div>
  );
}
