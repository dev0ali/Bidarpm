"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Menu } from "lucide-react";
import { NavLinks, type NavItem } from "@/components/app/nav-links";
import { DashboardQuickActions } from "@/components/app/dashboard-quick-actions";
import { UserMenu } from "@/components/app/user-menu";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

/**
 * کشوی ناوبری موبایل (تحویل حالت ۳۹۰px — طرح 12-10-26).
 * هماهنگ با سایدبار بنفش تیره: محتوای سفید، «ایجاد جدید» زرد، منوها و منوی کاربر پایین کشو.
 */
export function MobileNavDrawer({
  homeHref,
  items,
  planningItems,
  systemItems,
  moreItems,
  adminItems,
  userName,
  userEmail,
  roleLabel,
  avatarUrl,
  userId,
  createMenu,
}: {
  homeHref: string;
  items: NavItem[];
  planningItems?: NavItem[];
  systemItems?: NavItem[];
  moreItems?: NavItem[];
  adminItems?: NavItem[];
  userName: string;
  userEmail: string;
  roleLabel: string;
  avatarUrl?: string | null;
  userId?: string;
  createMenu?: {
    canCreateProject: boolean;
    taskProjects: { id: string; name: string }[];
    reportProjects: { id: string; name: string }[];
  };
}) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    function onOpen() {
      setOpen(true);
    }
    window.addEventListener("beidar:open-drawer", onOpen);
    return () => window.removeEventListener("beidar:open-drawer", onOpen);
  }, []);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="h-10 w-10 shrink-0 text-foreground hover:bg-muted"
          aria-label="باز کردن منو"
        >
          <Menu className="h-5 w-5" />
        </Button>
      </SheetTrigger>
      <SheetContent
        side="right"
        className="w-72 border-l border-sidebar-border bg-[linear-gradient(180deg,var(--sidebar-bg-top)_0%,var(--sidebar-bg)_45%,var(--sidebar-bg-bottom)_100%)] p-0 text-[color:var(--sidebar-fg)] [&>button]:text-[color:var(--sidebar-fg-muted)] [&>button]:hover:text-white"
      >
        <SheetHeader className="sr-only">
          <SheetTitle>منوی اصلی</SheetTitle>
        </SheetHeader>
        <div className="flex h-full flex-col gap-3 p-3">
          <Link
            href={homeHref}
            onClick={() => setOpen(false)}
            className="flex items-center gap-2.5 border-b border-sidebar-border px-1 pb-3 pt-1"
            aria-label="بیدار — صفحهٔ اصلی"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo-mark.png" alt="بیدار" width={36} height={36} className="h-9 w-9 rounded-[10px]" />
            <span className="min-w-0">
              <span className="block truncate text-h3 font-bold leading-tight text-white">
                بیدار
              </span>
              <span className="block truncate text-xs text-[color:var(--sidebar-fg-muted)]">
                فضای کاری سازمان
              </span>
            </span>
          </Link>
          {createMenu && (
            <DashboardQuickActions
              variant="menu"
              canCreateProject={createMenu.canCreateProject}
              taskProjects={createMenu.taskProjects}
              reportProjects={createMenu.reportProjects}
            />
          )}
          <div className="flex-1 overflow-y-auto">
            <div>
              <p className="mb-1.5 px-3 text-xs font-semibold tracking-wide text-[color:var(--sidebar-fg-faint)]">
                روزانه
              </p>
              <NavLinks items={items} tone="sidebar" onNavigate={() => setOpen(false)} />
            </div>
            {planningItems && planningItems.length > 0 && (
              <div className="mt-3 border-t border-sidebar-border pt-3">
                <p className="mb-1.5 px-3 text-xs font-semibold tracking-wide text-[color:var(--sidebar-fg-faint)]">
                  برنامه‌ریزی و تحلیل
                </p>
                <NavLinks items={planningItems} tone="sidebar" onNavigate={() => setOpen(false)} />
              </div>
            )}
            {systemItems && systemItems.length > 0 && (
              <div className="mt-3 border-t border-sidebar-border pt-3">
                <p className="mb-1.5 px-3 text-xs font-semibold tracking-wide text-[color:var(--sidebar-fg-faint)]">
                  حساب و سیستم
                </p>
                <NavLinks items={systemItems} tone="sidebar" onNavigate={() => setOpen(false)} />
              </div>
            )}
            {moreItems && moreItems.length > 0 && (
              <div className="mt-3 border-t border-sidebar-border pt-3">
                <p className="mb-1.5 px-3 text-xs font-semibold tracking-wide text-[color:var(--sidebar-fg-faint)]">
                  بیشتر
                </p>
                <NavLinks
                  items={moreItems}
                  tone="sidebar"
                  onNavigate={() => setOpen(false)}
                />
              </div>
            )}
            {adminItems && adminItems.length > 0 && (
              <div className="mt-5 border-t border-sidebar-border pt-4">
                <p className="mb-1.5 px-3 text-xs font-semibold tracking-wide text-[color:var(--sidebar-fg-faint)]">
                  مدیریت سامانه
                </p>
                <NavLinks items={adminItems} tone="sidebar" onNavigate={() => setOpen(false)} />
              </div>
            )}
          </div>
          <div className="mt-auto rounded-2xl border border-sidebar-border bg-white/5 p-1">
            <UserMenu
              name={userName}
              email={userEmail}
              roleLabel={roleLabel}
              avatarUrl={avatarUrl}
              userId={userId}
              tone="dark"
            />
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
