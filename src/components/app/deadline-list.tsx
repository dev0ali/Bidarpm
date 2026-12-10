import Link from "next/link";
import { cn } from "@/lib/utils";
import { APP_TIMEZONE, faNum } from "@/lib/format";

const faDayNumber = new Intl.DateTimeFormat("fa-IR", {
  day: "numeric",
  timeZone: APP_TIMEZONE,
});
const faMonthShort = new Intl.DateTimeFormat("fa-IR", {
  month: "short",
  timeZone: APP_TIMEZONE,
});

export type DeadlineItem = {
  id: string;
  title: string;
  projectName: string;
  dueDate: Date;
  /** تعداد روز باقی‌مانده؛ null یعنی نامشخص */
  daysLeft: number | null;
  href: string;
};

function daysLeftLabel(days: number | null): string {
  if (days === null) return "";
  if (days === 0) return "امروز";
  if (days === 1) return "فردا";
  return `${faNum(days)} روز مانده`;
}

/**
 * فهرست کارهای نزدیک به موعد با بلوک تاریخ شمسی (عدد روز + نام ماه)
 */
export function DeadlineList({
  items,
  emptyText = "وظیفهٔ نزدیک به موعدی ثبت نشده است.",
}: {
  items: DeadlineItem[];
  emptyText?: string;
}) {
  if (items.length === 0) {
    return <p className="text-sm text-muted-foreground">{emptyText}</p>;
  }

  return (
    <div className="space-y-4">
      {items.map((t) => {
        const left = daysLeftLabel(t.daysLeft);
        return (
          <div key={t.id} className="flex items-center gap-3">
            <div
              className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl bg-brand-soft leading-none"
              aria-hidden="true"
            >
              <span className="text-base font-extrabold text-primary tabular-nums">
                {faDayNumber.format(t.dueDate)}
              </span>
              <span className="mt-1 text-xs text-muted-foreground">
                {faMonthShort.format(t.dueDate)}
              </span>
            </div>
            <div className="min-w-0">
              <Link
                href={t.href}
                className="block truncate text-sm font-semibold text-foreground hover:text-primary hover:underline"
              >
                {t.title}
              </Link>
              <p
                className={cn(
                  "mt-0.5 text-xs text-muted-foreground tabular-nums",
                  t.daysLeft !== null && t.daysLeft <= 3 && "text-status-waitingdata-fg"
                )}
              >
                {left ? `${left} · ` : ""}
                {t.projectName}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
