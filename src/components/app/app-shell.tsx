import Link from "next/link";
import { Bell } from "lucide-react";
import { requireUser } from "@/lib/session";
import { db } from "@/lib/db";
import { NavLinks, type NavItem } from "@/components/app/nav-links";
import { MobileNavDrawer } from "@/components/app/mobile-nav-drawer";
import { MobileBottomNav } from "@/components/app/mobile-bottom-nav";
import { GlobalSearchCommand } from "@/components/app/global-search-command";
import { UserMenu } from "@/components/app/user-menu";
import { SidebarCollapseToggle } from "@/components/app/sidebar-collapse-toggle";
import { DashboardQuickActions } from "@/components/app/dashboard-quick-actions";
import { Button } from "@/components/ui/button";
import { APP_BRAND_FOOTER, APP_NAME } from "@/lib/constants";
import { faNum } from "@/lib/format";
import { getUserProjectScopes } from "@/lib/access";
import { can } from "@/lib/project-roles";
import { allowMemberProjectCreation } from "@/lib/settings";
import { MINE_NOTIFICATION_TYPES } from "@/lib/notification-prefs";
import { getUiPrefs } from "@/lib/ui-prefs";

// گروه‌بندی سه‌سطحی ناوبری: روزانه / برنامه‌ریزی و تحلیل / حساب و سیستم + مدیریت سامانه
// نشانه‌های عددی (طرح 12-10-26 §1): فقط شمارنده‌های اقدام‌پذیر — وظایف باز من، پیام‌های خوانده‌نشده/
// موارد منتظر پاسخ، درخواست‌های بازیابی منتظر بررسی. عدد کل پروژه‌ها و تقویم حذف شد؛ صفر نمایش داده نمی‌شود.
const DAILY_NAV: NavItem[] = [
  { href: "/dashboard", label: "داشبورد", icon: "dashboard" },
  { href: "/projects", label: "پروژه‌ها", icon: "projects" },
  { href: "/tasks", label: "وظایف من", icon: "tasks" },
  { href: "/requests", label: "صندوق و پیام‌ها", icon: "inbox" },
];

const PLANNING_NAV: NavItem[] = [
  { href: "/calendar", label: "تقویم", icon: "calendar" },
  { href: "/reports", label: "گزارش‌ها", icon: "reports" },
  // طرح 12-10-26 §8: «تیم پروژه» با «دپارتمان سازمانی» فرق دارد — عنوان روشن‌تر
  { href: "/people", label: "افراد و ساختار سازمانی", icon: "users" },
];

const SYSTEM_NAV: NavItem[] = [
  { href: "/notifications", label: "اعلان‌ها", icon: "notifications" },
  { href: "/settings", label: "تنظیمات", icon: "settings" },
];

const ADMIN_NAV: NavItem[] = [
  { href: "/admin", label: "نمای کلی مدیریت", icon: "dashboard" },
  { href: "/admin/users", label: "کاربران", icon: "users" },
  { href: "/admin/password-resets", label: "درخواست‌های بازیابی", icon: "requests" },
  { href: "/admin/teams", label: "دپارتمان‌ها", icon: "teams" },
  { href: "/admin/projects", label: "همه پروژه‌ها", icon: "projects" },
  { href: "/admin/invitations", label: "دعوت‌ها", icon: "inbox" },
  { href: "/admin/audit", label: "گزارش فعالیت مدیریتی", icon: "reports" },
  { href: "/admin/settings", label: "تنظیمات عمومی", icon: "settings" },
];

export async function AppShell({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const scopes = await getUserProjectScopes(user.id);
  const activeProjectIds = scopes.map((s) => s.projectId);
  const isAdmin = user.globalRole === "SITE_ADMIN";

  const [unread, openRequestsCount, unreadMessages, pendingResetCount, myOpenTasks, userMeta, uiPrefs, allowCreate] =
    await Promise.all([
      db.notification.count({
        where: { userId: user.id, isRead: false, type: { in: MINE_NOTIFICATION_TYPES } },
      }),
      activeProjectIds.length > 0
        ? db.idea
            .count({
              where: {
                projectId: { in: activeProjectIds },
                project: { status: { not: "ARCHIVED" } },
                status: { in: ["NEW", "REVIEWING", "NEEDS_INFO"] },
              },
            })
            .catch(() => 0)
        : Promise.resolve(0),
      import("@/lib/chat-unread").then((m) => m.countUnreadMessages(user.id)),
      isAdmin
        ? db.passwordResetRequest.count({ where: { status: "PENDING" } }).catch(() => 0)
        : Promise.resolve(0),
      // «وظایف باز من» — همان تعریف KPI داشبورد: واگذارشده به من، باز، پروژهٔ بایگانی‌نشده
      activeProjectIds.length > 0
        ? db.task
            .count({
              where: {
                assigneeId: user.id,
                projectId: { in: activeProjectIds },
                project: { status: { not: "ARCHIVED" } },
                type: { not: "EPIC" },
                parentTaskId: null,
                status: { notIn: ["COMPLETED", "DONE", "CANCELLED", "CANCELED"] },
              },
            })
            .catch(() => 0)
        : Promise.resolve(0),
      db.user.findUnique({
        where: { id: user.id },
        select: {
          jobTitle: true,
          avatarFile: { select: { id: true, deletedAt: true } },
        },
      }),
      getUiPrefs(user.id),
      isAdmin ? Promise.resolve(true) : allowMemberProjectCreation(),
    ]);

  const avatarUrl =
    userMeta?.avatarFile && !userMeta.avatarFile.deletedAt
      ? `/api/files/${userMeta.avatarFile.id}`
      : null;

  const homeHref = "/dashboard";
  const inboxBadge = openRequestsCount + unreadMessages;
  const dailyItems = DAILY_NAV.map((item) =>
    item.href === "/requests"
      ? { ...item, badge: inboxBadge }
      : item.href === "/tasks"
        ? { ...item, badge: myOpenTasks }
        : item
  );
  const systemItems = SYSTEM_NAV.map((item) => item);
  const adminItems = ADMIN_NAV.map((item) =>
    item.href === "/admin/password-resets" ? { ...item, badge: pendingResetCount } : item
  );

  // فهرست پروژه‌های قابل اقدام برای منوی «ایجاد جدید» — بر پایهٔ مجوز نقش در هر پروژه
  const idsWith = (perm: "manageTasks" | "publishReports") =>
    scopes.filter((s) => can(s.role, perm)).map((s) => s.projectId);
  const [taskProjects, reportProjects] = await Promise.all([
    db.project
      .findMany({
        where: { id: { in: idsWith("manageTasks") }, status: { not: "ARCHIVED" } },
        select: { id: true, name: true },
        orderBy: { name: "asc" },
      })
      .catch(() => [] as { id: string; name: string }[]),
    db.project
      .findMany({
        where: { id: { in: idsWith("publishReports") }, status: { not: "ARCHIVED" } },
        select: { id: true, name: true },
        orderBy: { name: "asc" },
      })
      .catch(() => [] as { id: string; name: string }[]),
  ]);
  const canCreateProject = Boolean(allowCreate);
  const createMenuProps = {
    canCreateProject,
    taskProjects,
    reportProjects,
  };

  const roleLabel =
    userMeta?.jobTitle?.trim() || (isAdmin ? "مدیر سامانه" : "عضو سازمان");
  const sidebarCollapsed = Boolean(uiPrefs.sidebarCollapsed);

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <a href="#main-content" className="skip-link">
        رفتن به محتوای اصلی
      </a>
      <div className="flex flex-1" data-sidebar={sidebarCollapsed ? "collapsed" : "expanded"}>
        <aside
          className="app-sidebar hidden shrink-0 text-[color:var(--sidebar-fg)] print:hidden lg:block"
          aria-label="ناوبری اصلی"
        >
          <div className="sticky top-0 flex h-screen flex-col gap-3 p-3">
            <div className="flex items-center justify-between gap-2 border-b border-sidebar-border px-1 pb-3 pt-1">
              <Link
                href={homeHref}
                aria-label="بیدار — صفحهٔ اصلی"
                className="flex min-w-0 items-center gap-2.5 rounded-lg"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/logo-mark.png"
                  alt="بیدار"
                  width={36}
                  height={36}
                  className="h-9 w-9 shrink-0 rounded-[10px]"
                />
                <span className="sidebar-collapsible min-w-0">
                  <span className="block truncate text-h3 font-bold leading-tight text-white">
                    بیدار
                  </span>
                  <span className="block truncate text-xs text-[color:var(--sidebar-fg-muted)]">
                    فضای کاری سازمان
                  </span>
                </span>
              </Link>
              <SidebarCollapseToggle initialCollapsed={sidebarCollapsed} />
            </div>

            <div className="sidebar-collapsible flex items-center gap-2">
              <div className="min-w-0 flex-1">
                <GlobalSearchCommand variant="sidebar" />
              </div>
              <Link
                href="/notifications"
                aria-label={`اعلان‌ها (${faNum(unread)} خوانده‌نشده)`}
                className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[color:var(--sidebar-fg-muted)] transition-colors hover:bg-sidebar-hover hover:text-white"
              >
                <Bell className="h-4 w-4" aria-hidden="true" />
                {unread > 0 && (
                  <span className="tabular-nums absolute -top-0.5 right-0.5 rounded-full bg-brand-gold px-1.5 text-xs font-bold leading-4 text-[#3a2604]">
                    {unread > 99 ? "۹۹+" : faNum(unread)}
                  </span>
                )}
              </Link>
            </div>

            {/* «ایجاد جدید» — تنها عنصر زرد غالب (طرح 12-10-26 §6) */}
            <DashboardQuickActions variant="menu" collapsed={sidebarCollapsed} {...createMenuProps} />

            <nav className="flex-1 overflow-y-auto pl-0.5" aria-label="بخش‌های اصلی">
              <div>
                <p className="sidebar-collapsible mb-1.5 px-3 text-xs font-semibold tracking-wide text-[color:var(--sidebar-fg-faint)]">
                  روزانه
                </p>
                <NavLinks items={dailyItems} tone="sidebar" />
              </div>
              <div className="mt-2.5 border-t border-sidebar-border pt-2.5">
                <p className="sidebar-collapsible mb-1 px-3 text-xs font-semibold tracking-wide text-[color:var(--sidebar-fg-faint)]">
                  برنامه‌ریزی و تحلیل
                </p>
                <NavLinks items={PLANNING_NAV} tone="sidebar" />
              </div>
              <div className="mt-2.5 border-t border-sidebar-border pt-2.5">
                <p className="sidebar-collapsible mb-1 px-3 text-xs font-semibold tracking-wide text-[color:var(--sidebar-fg-faint)]">
                  حساب و سیستم
                </p>
                <NavLinks items={systemItems} tone="sidebar" />
              </div>
              {!sidebarCollapsed && isAdmin && (
                <div className="mt-2.5 border-t border-sidebar-border pt-2.5">
                  <p className="sidebar-collapsible mb-1 px-3 text-xs font-semibold tracking-wide text-[color:var(--sidebar-fg-faint)]">
                    مدیریت سامانه
                  </p>
                  <NavLinks items={adminItems} tone="sidebar" />
                </div>
              )}
              {sidebarCollapsed && isAdmin && (
                <div className="mt-2.5 border-t border-sidebar-border pt-2.5">
                  <NavLinks items={adminItems.slice(0, 3)} tone="sidebar" />
                </div>
              )}
            </nav>

            <div className="mt-auto rounded-2xl border border-sidebar-border bg-white/5 p-1">
              <UserMenu
                name={user.name}
                email={user.email}
                roleLabel={roleLabel}
                avatarUrl={avatarUrl}
                userId={user.id}
                tone="dark"
                collapsed={sidebarCollapsed}
              />
            </div>
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-border bg-card px-3 py-2 print:hidden lg:hidden">
            <MobileNavDrawer
              homeHref={homeHref}
              items={dailyItems}
              planningItems={PLANNING_NAV}
              systemItems={systemItems}
              adminItems={isAdmin ? adminItems : undefined}
              userName={user.name}
              userEmail={user.email}
              roleLabel={roleLabel}
              avatarUrl={avatarUrl}
              userId={user.id}
              createMenu={createMenuProps}
            />
            <Link
              href={homeHref}
              className="flex min-w-0 flex-1 items-center justify-center gap-2 font-bold text-foreground"
              aria-label="بیدار — صفحهٔ اصلی"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/logo-mark.png" alt="بیدار" width={28} height={28} className="h-7 w-7 rounded-lg" />
              <span className="text-sm font-bold">{APP_NAME}</span>
            </Link>
            <div className="flex shrink-0 items-center gap-1">
              <GlobalSearchCommand variant="mobile-icon" />
              <Button
                asChild
                variant="ghost"
                size="sm"
                className="h-10 shrink-0 gap-1.5 rounded-xl px-2.5 text-foreground hover:bg-muted"
              >
                <Link href="/notifications" aria-label={`اعلان‌ها (${faNum(unread)} خوانده‌نشده)`}>
                  <Bell className="h-4 w-4" aria-hidden="true" />
                  {unread > 0 && (
                    <span className="tabular-nums rounded-full bg-brand-gold px-1.5 py-0.5 text-xs font-bold text-[#3a2604]">
                      {unread > 99 ? "۹۹+" : faNum(unread)}
                    </span>
                  )}
                </Link>
              </Button>
            </div>
          </header>

          <main
            id="main-content"
            className="content-container mx-auto w-full min-w-0 flex-1 py-6 pb-[calc(5rem+env(safe-area-inset-bottom))] lg:pb-8"
          >
            {children}
          </main>

          <footer className="mt-auto border-t border-border/70 bg-card/80 px-4 py-4 pb-[calc(5rem+env(safe-area-inset-bottom))] text-center text-xs text-muted-foreground print:hidden lg:pb-4">
            {APP_BRAND_FOOTER}
          </footer>
        </div>
      </div>

      <MobileBottomNav unreadCount={unread} openRequestsCount={inboxBadge} />
    </div>
  );
}
