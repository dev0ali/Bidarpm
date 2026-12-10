"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  FolderKanban,
  ListTodo,
  Inbox,
  CalendarDays,
  BarChart3,
  Bell,
  Settings,
  Users,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { faNum } from "@/lib/format";

export type NavItem = {
  href: string;
  label: string;
  icon: keyof typeof ICONS;
  badge?: number;
};

const ICONS: Record<string, LucideIcon> = {
  dashboard: LayoutDashboard,
  projects: FolderKanban,
  tasks: ListTodo,
  requests: Inbox,
  inbox: Inbox,
  calendar: CalendarDays,
  reports: BarChart3,
  notifications: Bell,
  settings: Settings,
  users: Users,
  teams: ShieldCheck,
};

function isNavItemActive(pathname: string, href: string): boolean {
  if (href === "/dashboard") return pathname === "/dashboard";
  if (href === "/projects") return pathname === "/projects" || pathname.startsWith("/projects/");
  if (href === "/tasks") return pathname === "/tasks" || pathname.startsWith("/tasks/");
  if (href === "/requests") return pathname === "/requests" || pathname.startsWith("/requests/");
  if (href === "/calendar") return pathname === "/calendar" || pathname.startsWith("/calendar/");
  if (href === "/reports") return pathname === "/reports" || pathname.startsWith("/reports/");
  if (href === "/client") return pathname === "/client" || pathname.startsWith("/client/projects");
  if (href === "/admin") return pathname === "/admin";
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * فهرست ناوبری یک‌ستونه — آیکون ۲۰px + برچسب، ارتفاع ردیف ۴۴px، شعاع ۸px.
 * آیتم فعال: پس‌زمینهٔ شفاف سفید + نوار ۳px طلایی سمت راست (RTL) + aria-current="page".
 * حالت‌های Hover/Active روی سطح بنفش تیره: متن سفید، آیکون یاسی، پرش نرم ۱۵۰ms.
 * BDR-169-59: در حالت جمع‌شده فقط آیکون می‌ماند و نام در title/aria-label است.
 */
export function NavLinks({
  items,
  onNavigate,
  tone = "sidebar",
}: {
  items: NavItem[];
  onNavigate?: () => void;
  tone?: "sidebar" | "light";
}) {
  const pathname = usePathname();
  const isSidebar = tone === "sidebar";

  return (
    <nav className="flex flex-col gap-1" aria-label="منوی اصلی">
      {items.map((item) => {
        const active = isNavItemActive(pathname, item.href);
        const Icon = ICONS[item.icon] ?? LayoutDashboard;
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            title={item.label}
            className={cn(
              "sidebar-nav-item relative flex min-h-[44px] items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-150 whitespace-nowrap lg:min-h-[38px] lg:py-1.5",
              isSidebar
                ? active
                  ? "bg-white/12 font-semibold text-white before:absolute before:right-0 before:top-2 before:bottom-2 before:w-[3px] before:rounded-l-full before:bg-brand-gold before:content-['']"
                  : "text-[color:var(--sidebar-fg-muted)] hover:bg-sidebar-hover hover:text-white"
                : active
                  ? "bg-primary/10 font-semibold text-primary"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
            )}
          >
            <Icon
              className={cn(
                "h-5 w-5 shrink-0 transition-colors",
                isSidebar
                  ? active
                    ? "text-brand-gold"
                    : "text-[color:var(--sidebar-fg-faint)]"
                  : active
                    ? "text-primary"
                    : "text-muted-foreground"
              )}
              aria-hidden="true"
            />
            <span className="sidebar-label flex-1 truncate">{item.label}</span>
            {item.badge && item.badge > 0 ? (
              <span
                className={cn(
                  "sidebar-collapsible tabular-nums rounded-full px-2 py-0.5 text-xs font-bold leading-none",
                  isSidebar
                    ? "bg-brand-gold text-[#3a2604]"
                    : "bg-primary/12 text-primary"
                )}
              >
                {item.badge > 99 ? "۹۹+" : faNum(item.badge)}
              </span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}
