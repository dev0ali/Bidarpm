// BDR-169-22 (v1.6.9) — کارت موبایل مشترک جدول‌های پنل مدیر سامانه.
// در عرض کمتر از md (۷۶۸px) جدول‌ها به فهرست کارتی تبدیل می‌شوند: ۲–۳ ستون
// مهم به‌صورت مستقیم و باقی ستون‌ها زیر بخش «جزئیات». این جزء سروری است و
// به کلاینت نیاز ندارد؛ الگوی دو مارک‌آپ (کارتی برای موبایل، جدول برای دسکتاپ)
// عمداً ساده و مقاوم نگه داشته شده است.

import { cn } from "@/lib/utils";

export type AdminCardField = {
  label: string;
  value: React.ReactNode;
};

export function AdminMobileCard({
  title,
  subtitle,
  badges,
  fields,
  details,
  actions,
  className,
}: {
  /** عنوان رکورد — معمولاً مهم‌ترین ستون جدول */
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  /** نشان‌های کنار عنوان (مثل Badge وضعیت) */
  badges?: React.ReactNode;
  /** ۲–۳ ستون مهم که مستقیم دیده می‌شوند */
  fields?: AdminCardField[];
  /** ستون‌های باقی‌مانده که زیر «جزئیات» می‌آیند */
  details?: AdminCardField[];
  /** دکمه‌های عملیات سطر */
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <article
      className={cn(
        "rounded-xl border border-border/90 bg-card p-4 shadow-[0_1px_2px_rgba(48,20,56,0.04)]",
        className
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <h3 className="text-sm font-bold leading-6">{title}</h3>
            {badges}
          </div>
          {subtitle ? (
            <p className="mt-0.5 truncate text-xs text-muted-foreground">{subtitle}</p>
          ) : null}
        </div>
      </div>

      {fields && fields.length > 0 ? (
        <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2">
          {fields.map((f) => (
            <div key={f.label} className="min-w-0">
              <dt className="text-xs text-muted-foreground">{f.label}</dt>
              <dd className="mt-0.5 truncate text-sm">{f.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}

      {details && details.length > 0 ? (
        <details className="mt-3 rounded-lg border border-border/70 bg-muted/30 px-3 py-2">
          <summary className="cursor-pointer text-xs font-medium text-muted-foreground select-none">
            جزئیات
          </summary>
          <dl className="mt-2 space-y-1.5">
            {details.map((f) => (
              <div key={f.label} className="flex items-baseline justify-between gap-2">
                <dt className="shrink-0 text-xs text-muted-foreground">{f.label}</dt>
                <dd className="min-w-0 text-left text-xs leading-5">{f.value}</dd>
              </div>
            ))}
          </dl>
        </details>
      ) : null}

      {actions ? <div className="mt-3 border-t border-border/70 pt-3">{actions}</div> : null}
    </article>
  );
}

/** پوشش «جزئیات» موبایل برای متن‌های چندخطی (مثل یادداشت مدیر). */
export function AdminMobileMultiLine({ text }: { text: string }) {
  return <span className="block text-right leading-6 break-words">{text}</span>;
}
