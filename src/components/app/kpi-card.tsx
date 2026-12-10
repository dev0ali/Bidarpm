import Link from "next/link";
import { cn } from "@/lib/utils";
import { Card, CardContent } from "@/components/ui/card";

export type KpiTone = "neutral" | "purple" | "info" | "success" | "warn" | "danger" | "pink";

/**
 * BDR-169-40: کارت KPI با جملهٔ معنی.
 * چهار بخش ثابت: برچسب (۱۳px)، عدد درشت (۳۰px دسکتاپ / ۲۴px موبایل، tabular-nums)،
 * جملهٔ معنی یک‌خطی خاکستری (۱۳px) و لینک مقصد — کل کارت کلیک‌پذیر است.
 * tone فقط برای کارت‌های هشدار (مثلاً «دیررس» وقتی بزرگ‌تر از صفر است) به کار می‌رود؛
 * بقیهٔ کارت‌ها همیشه خنثی‌اند.
 */
const toneClasses: Record<KpiTone, string> = {
  neutral: "border-border",
  purple: "border-primary/30 bg-brand-soft/25",
  info: "border-sky-200 bg-sky-50/50",
  success: "border-emerald-200 bg-emerald-50/50",
  warn: "border-amber-200 bg-amber-50/60",
  danger: "border-rose-200 bg-rose-50/60",
  pink: "border-pink-200 bg-pink-50/50",
};

const iconToneClasses: Record<KpiTone, string> = {
  neutral: "bg-muted text-muted-foreground",
  purple: "bg-brand-soft text-primary",
  info: "bg-sky-50 text-sky-700",
  success: "bg-emerald-50 text-emerald-700",
  warn: "bg-amber-100 text-amber-700",
  danger: "bg-rose-100 text-rose-700",
  pink: "bg-pink-50 text-pink-700",
};

export function KpiCard({
  label,
  value,
  meaning,
  href,
  tone = "neutral",
  icon,
  className,
}: {
  label: string;
  value: string;
  /** جملهٔ معنی — می‌گوید این عدد چه چیزی را می‌شمارد */
  meaning: string;
  /** لینک مقصد؛ وقتی داده شود کل کارت کلیک‌پذیر می‌شود */
  href?: string;
  tone?: KpiTone;
  icon?: React.ReactNode;
  className?: string;
}) {
  const card = (
    <Card
      className={cn(
        "gap-0 rounded-2xl border py-0 transition-colors",
        toneClasses[tone],
        href && "hover:border-primary/40",
        className
      )}
    >
      <CardContent className="flex items-center justify-between gap-2.5 px-3.5 py-3 sm:gap-3 sm:px-5 sm:py-4">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-muted-foreground sm:text-[13px]">{label}</p>
          <p className="mt-1.5 text-2xl font-extrabold leading-none text-foreground tabular-nums md:text-[1.875rem]">
            {value}
          </p>
          <p className="mt-1.5 line-clamp-2 text-xs leading-snug text-muted-foreground sm:text-[13px]">
            {meaning}
          </p>
        </div>
        {icon && (
          <div
            aria-hidden="true"
            className={cn(
              "flex h-9 w-9 shrink-0 items-center justify-center rounded-full sm:h-11 sm:w-11",
              iconToneClasses[tone]
            )}
          >
            {icon}
          </div>
        )}
      </CardContent>
    </Card>
  );

  if (href) {
    return (
      <Link
        href={href}
        className="block rounded-2xl focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        {card}
      </Link>
    );
  }
  return card;
}
