"use client";

import { useCallback, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

/**
 * BDR-169-38 §2: دکمهٔ کانال پشتیبانی در HTML اولیه href="#" و
 * data-channel="configured" دارد؛ نشانی واقعی فقط پس از اولین تعامل کاربر
 * (فوکوس یا کلیک) از /api/support-contact گرفته و روی دکمه نشانده می‌شود.
 * هیچ نشانی‌ای در HTML اولیه یا باندل ثابت چاپ نمی‌شود.
 */
export function SupportContactButton({
  fallbackLabel = "تماس با پشتیبانی",
  variant = "default",
  className,
}: {
  fallbackLabel?: string;
  variant?: "default" | "outline";
  className?: string;
}) {
  const [href, setHref] = useState<string | null>(null);
  const [label, setLabel] = useState(fallbackLabel);
  const fetching = useRef(false);

  const resolveChannel = useCallback(() => {
    if (fetching.current) return;
    fetching.current = true;
    fetch("/api/support-contact", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { kind?: string; href?: string | null; label?: string } | null) => {
        if (!data) return;
        if (data.label) setLabel(data.label);
        if (data.href) setHref(data.href);
      })
      .catch(() => {
        // بی‌صدا می‌ماند؛ کاربر دوباره کلیک/فوکوس می‌کند و تلاش بعدی انجام می‌شود.
        fetching.current = false;
      });
  }, []);

  return (
    <Button
      asChild
      variant={variant}
      className={className}
      onFocus={resolveChannel}
      onMouseEnter={resolveChannel}
    >
      <a
        href={href ?? "#"}
        data-channel="configured"
        aria-live="polite"
        onClick={(e) => {
          if (!href) {
            // هنوز نشانی تنظیم نشده: پروسهٔ دریافت را راه بیندازید و ناوبری را متوقف کنید.
            e.preventDefault();
            resolveChannel();
          }
        }}
      >
        {label}
      </a>
    </Button>
  );
}
