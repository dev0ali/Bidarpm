import { cn } from "@/lib/utils";

/**
 * بنر خوش‌آمد داشبورد (نمای کلی و پروژه‌های تحت نظارت)
 * بر پایهٔ الگوی بازطراحی نسخهٔ ۱.۴: گرادیان بنفش برند، دکمه‌های قرصی و نشان وضعیت
 */
export type HeroStatusTone = "ok" | "warn" | "danger";

export function DashboardHero({
  dateLabel,
  greeting,
  message,
  actions,
  statusPill,
  className,
}: {
  dateLabel: string;
  greeting: string;
  message: string;
  actions?: React.ReactNode;
  statusPill?: { label: string; tone: HeroStatusTone } | null;
  className?: string;
}) {
  return (
    <section
      className={cn(
        "relative overflow-hidden rounded-3xl p-5 text-white shadow-[0_14px_34px_-12px_rgba(49,11,62,0.38)] md:p-7",
        className
      )}
      style={{
        background:
          "linear-gradient(135deg, #4b0862 0%, #6b1380 55%, #842393 100%)",
      }}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -left-20 -top-24 h-64 w-64 rounded-full bg-white/10 blur-3xl"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 left-1/4 h-56 w-56 rounded-full bg-brand-gold/25 blur-3xl"
      />

      <div className="relative flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0 space-y-2">
          <p className="text-xs font-medium text-white/70 tabular-nums">{dateLabel}</p>
          <h1 className="text-2xl font-extrabold leading-tight md:text-[1.75rem]">
            {greeting}
          </h1>
          <p className="max-w-xl text-sm leading-7 text-white/85">{message}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 lg:shrink-0 lg:pb-1 lg:justify-end">
          {actions}
          {statusPill && <HeroStatusPill label={statusPill.label} tone={statusPill.tone} />}
        </div>
      </div>
    </section>
  );
}

function HeroStatusPill({ label, tone }: { label: string; tone: HeroStatusTone }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold",
        tone === "ok" && "border-emerald-200/30 bg-emerald-400/15 text-emerald-50",
        tone === "warn" && "border-amber-200/30 bg-amber-400/15 text-amber-50",
        tone === "danger" && "border-rose-200/30 bg-rose-400/15 text-rose-50"
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "h-1.5 w-1.5 rounded-full",
          tone === "ok" && "bg-emerald-300",
          tone === "warn" && "bg-amber-300",
          tone === "danger" && "bg-rose-300"
        )}
      />
      {label}
    </span>
  );
}
