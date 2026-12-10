import Link from "next/link";
import { CalendarClock } from "lucide-react";
import { StatusBadge, OverdueBadge } from "@/components/app/status-badge";
import { formatJalaliShort } from "@/lib/format";
import type { TaskStatusKey } from "@/lib/constants";
import { cn } from "@/lib/utils";

export type UpcomingListItem = {
  id: string;
  title: string;
  projectName: string;
  date: Date | string;
  status?: string | null;
  overdue: boolean;
  href: string;
};

/**
 * BDR-169-55 §5: قالب واحد «برنامهٔ پیش‌رو» — پنج موعد بعدی، دیررس‌ها اول.
 * همین قالب در داشبورد و کنار تقویم استفاده می‌شود تا دو طراحی متفاوت نداشته باشیم.
 */
export function UpcomingList({
  items,
  empty = "در ۷ روز آینده موعدی ندارید.",
  className,
}: {
  items: UpcomingListItem[];
  empty?: string;
  className?: string;
}) {
  if (items.length === 0) {
    return (
      <p
        className={cn(
          "rounded-xl border border-dashed border-border/80 bg-card/60 px-4 py-3 text-sm text-muted-foreground",
          className
        )}
      >
        {empty}
      </p>
    );
  }
  return (
    <ul className={cn("divide-y divide-border/70 rounded-2xl border bg-card px-4", className)}>
      {items.map((item) => (
        <li key={item.id}>
          <Link
            href={item.href}
            className="flex items-center justify-between gap-3 py-3 transition-colors hover:bg-muted/35"
          >
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-foreground">{item.title}</p>
              <p className="mt-0.5 truncate text-xs text-muted-foreground">{item.projectName}</p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {item.status && <StatusBadge status={item.status as TaskStatusKey} size="sm" />}
              {item.overdue && <OverdueBadge />}
              <span className="whitespace-nowrap text-xs text-muted-foreground tabular-nums">
                {formatJalaliShort(item.date)}
              </span>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** BDR-169-55: سربرگ بخش «برنامهٔ پیش‌رو» با لینک تقویم */
export function UpcomingSectionHeader({
  title,
  calendarHref = "/calendar",
}: {
  title: string;
  calendarHref?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <h2 className="flex items-center gap-1.5 text-h2 font-semibold">
        <CalendarClock className="h-4 w-4 text-primary" aria-hidden="true" />
        {title}
      </h2>
      <Link
        href={calendarHref}
        className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
      >
        تقویم
      </Link>
    </div>
  );
}

/** تبدیل آیتم دادهٔ داشبورد به آیتم قالب واحد */
export function toUpcomingListItems<
  T extends {
    id: string;
    title: string;
    projectName: string;
    date: Date | string;
    status: string | null;
    overdue: boolean;
    href: string;
  },
>(items: T[]): UpcomingListItem[] {
  return items.map((i) => ({
    id: i.id,
    title: i.title,
    projectName: i.projectName,
    date: i.date,
    status: i.status,
    overdue: i.overdue,
    href: i.href,
  }));
}
