"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  FolderKanban,
  Inbox,
  LayoutDashboard,
  ListTodo,
  Menu,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { faNum } from "@/lib/format";

function isActive(pathname: string, href: string) {
  if (href === "/dashboard") return pathname === "/dashboard" || pathname === "/";
  if (href === "/projects") return pathname === "/projects" || pathname.startsWith("/projects/");
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function MobileBottomNav({
  openRequestsCount,
}: {
  role?: string;
  unreadCount?: number;
  openRequestsCount: number;
}) {
  const pathname = usePathname();

  return (
    <nav
      aria-label="ناوبری سریع موبایل"
      className="fixed inset-x-0 bottom-0 z-40 grid h-[calc(4rem+env(safe-area-inset-bottom))] grid-cols-5 border-t border-border/80 bg-card/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_rgba(49,11,62,0.06)] backdrop-blur-md print:hidden lg:hidden"
    >
      <BottomLink
        href="/dashboard"
        active={isActive(pathname, "/dashboard")}
        icon={<LayoutDashboard className="h-4 w-4" />}
        label="داشبورد"
      />
      <BottomLink
        href="/projects"
        active={isActive(pathname, "/projects")}
        icon={<FolderKanban className="h-4 w-4" />}
        label="پروژه‌ها"
      />
      <BottomLink
        href="/tasks"
        active={isActive(pathname, "/tasks")}
        icon={<ListTodo className="h-4 w-4" />}
        label="وظایف"
      />
      <BottomLink
        href="/requests"
        active={isActive(pathname, "/requests")}
        icon={<Inbox className="h-4 w-4" />}
        label="صندوق"
        badge={openRequestsCount}
      />
      <button
        type="button"
        onClick={() => window.dispatchEvent(new Event("beidar:open-drawer"))}
        className="flex flex-col items-center justify-center gap-0.5 text-xs font-medium text-muted-foreground hover:text-primary"
      >
        <Menu className="h-4 w-4" />
        <span>بیشتر</span>
      </button>
    </nav>
  );
}

function BottomLink({
  href,
  active,
  icon,
  label,
  badge,
}: {
  href: string;
  active: boolean;
  icon: React.ReactNode;
  label: string;
  badge?: number;
}) {
  const srLabel =
    badge && badge > 0 ? `${label} (${faNum(badge)} مورد جدید)` : undefined;

  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      aria-label={srLabel}
      className={cn(
        "relative flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-xs font-medium transition-colors",
        active ? "text-primary" : "text-muted-foreground hover:text-foreground"
      )}
    >
      <span className="relative" aria-hidden="true">
        {icon}
        {badge && badge > 0 ? (
          <span className="absolute -left-2.5 -top-1.5 rounded-full bg-primary px-1 text-xs font-bold leading-tight text-white tabular-nums">
            {badge > 9 ? "۹+" : faNum(badge)}
          </span>
        ) : null}
      </span>
      <span className="truncate">{label}</span>
    </Link>
  );
}
