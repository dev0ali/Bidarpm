import Link from "next/link";
import { CalendarClock } from "lucide-react";
import { OverdueBadge } from "@/components/app/status-badge";
import { formatJalaliShort, faNum } from "@/lib/format";
import { UPCOMING_SECTION } from "@/lib/constants";
import { cn } from "@/lib/utils";
import type { DashboardUpcomingItem } from "@/lib/dashboard-data";

type UpcomingGroupKey = keyof typeof UPCOMING_SECTION.groups;

/**
 * طرح 12-10-26 §7: «برنامهٔ پیش‌رو» فشرده و زمان‌محور —
 * گروه‌ها فقط وقتی داده دارند رندر می‌شوند؛ ترتیب ثابت: گذشته → امروز → فردا → این هفته؛
 * حداکثر ۵ مورد (لیست ورودی از قبل مرتب شده: دیررس اول، بعد نزدیک‌ترین موعد).
 */
function groupOf(item: Pick<DashboardUpcomingItem, "overdue" | "daysLeft">): UpcomingGroupKey {
  if (item.overdue) return "overdue";
  if (item.daysLeft <= 0) return "today";
  if (item.daysLeft === 1) return "tomorrow";
  return "thisWeek";
}

const GROUP_ORDER: UpcomingGroupKey[] = ["overdue", "today", "tomorrow", "thisWeek"];

const GROUP_DOT: Record<UpcomingGroupKey, string> = {
  overdue: "bg-feedback-error",
  today: "bg-primary",
  tomorrow: "bg-emerald-500",
  thisWeek: "bg-brand-gold",
};

const ITEM_DOT: Record<string, string> = {
  TASK: "bg-primary",
  MILESTONE: "bg-brand-gold",
};

export function UpcomingTimeline({
  items,
  maxItems = UPCOMING_SECTION.maxItems,
  className,
}: {
  items: DashboardUpcomingItem[];
  maxItems?: number;
  className?: string;
}) {
  const shown = items.slice(0, maxItems);

  if (shown.length === 0) {
    return (
      <p
        className={cn(
          "rounded-2xl border border-dashed border-border/80 bg-card/60 px-4 py-6 text-center text-sm text-muted-foreground",
          className
        )}
        role="status"
      >
        {UPCOMING_SECTION.empty}
      </p>
    );
  }

  const groups = GROUP_ORDER.map((key) => ({
    key,
    label: UPCOMING_SECTION.groups[key],
    items: shown.filter((item) => groupOf(item) === key),
  })).filter((g) => g.items.length > 0);

  return (
    <div
      className={cn(
        "flex h-full flex-col gap-0 rounded-2xl border border-border bg-card shadow-sm",
        className
      )}
      aria-label={UPCOMING_SECTION.title}
    >
      <div className="flex flex-wrap items-start justify-between gap-2 px-4 pb-2 pt-4">
        <div className="min-w-0">
          <h2 className="flex items-center gap-1.5 text-h3 font-semibold">
            <CalendarClock className="h-4 w-4 text-primary" aria-hidden="true" />
            {UPCOMING_SECTION.title}
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">{UPCOMING_SECTION.subtitle}</p>
        </div>
        <span className="tabular-nums rounded-full bg-muted px-2.5 py-0.5 text-xs font-semibold text-muted-foreground">
          {faNum(shown.length)} مورد
        </span>
      </div>

      <ol className="flex-1 divide-y divide-border/70">
        {groups.map((group) => (
          <li key={group.key} className="px-4 py-2.5">
            <p className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
              <span
                aria-hidden="true"
                className={cn("h-2 w-2 shrink-0 rounded-full", GROUP_DOT[group.key])}
              />
              {group.label}
            </p>
            <ul className="space-y-2.5 border-r-2 border-border/60 pr-3">
              {group.items.map((item) => (
                <li key={item.id} className="relative">
                  <span
                    aria-hidden="true"
                    className={cn(
                      "absolute -right-[19px] top-2 h-2 w-2 rounded-full ring-2 ring-card",
                      item.overdue ? "bg-feedback-error" : (ITEM_DOT[item.kind] ?? "bg-primary")
                    )}
                  />
                  <Link
                    href={item.href}
                    className="flex flex-col gap-0.5 rounded-md py-0.5 transition-colors hover:text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <span className="flex items-center gap-2">
                      <span className="tabular-nums text-xs font-medium text-muted-foreground">
                        {formatJalaliShort(item.date)}
                      </span>
                      {item.overdue && <OverdueBadge />}
                    </span>
                    <span className="line-clamp-2 text-sm font-medium leading-6 text-foreground">
                      {item.title}
                    </span>
                    <span className="truncate text-xs text-muted-foreground">
                      {item.kind === "MILESTONE" ? UPCOMING_SECTION.kinds.MILESTONE : UPCOMING_SECTION.kinds.TASK}
                      {" · "}
                      {item.projectName}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>

      <div className="border-t border-border/70 px-4 py-2.5">
        <Link
          href="/calendar"
          className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
        >
          {UPCOMING_SECTION.calendarLink}
          <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
