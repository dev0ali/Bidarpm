// BDR-169-22 (v1.6.9) — نمای کلی مدیریت با بخش «کارهای منتظر مدیر»:
// درخواست‌های بازیابی رمز در انتظار، کاربرانِ رمز-موقتِ رهاشده و وضعیت ذخیره‌سازی.

import Link from "next/link";
import {
  Users,
  UserCheck,
  UserX,
  Inbox,
  FolderKanban,
  Archive,
  Activity,
  KeyRound,
  AlertTriangle,
  Clock,
  CheckCircle2,
} from "lucide-react";
import { requireUser } from "@/lib/session";
import { requireSiteAdmin } from "@/lib/admin";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/app/page-header";
import { EmptyState } from "@/components/app/empty-state";
import {
  resolveDatabaseStorageKind,
} from "@/components/app/admin/system-status";
import { Card, CardContent } from "@/components/ui/card";
import { ADMIN_STORAGE_KIND_LABELS, AUDIT_TYPE_LABELS } from "@/lib/constants";
import { faNum, formatRelative } from "@/lib/format";

export const dynamic = "force-dynamic";

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export default async function AdminOverviewPage() {
  const user = await requireUser();
  await requireSiteAdmin(user);

  const sevenDaysAgo = new Date(Date.now() - SEVEN_DAYS_MS);

  const [
    totalUsers,
    activeUsers,
    suspendedUsers,
    siteAdmins,
    pendingInvitations,
    activeProjects,
    archivedProjects,
    recentEvents,
    pendingResets,
    mustChangeUsers,
  ] = await Promise.all([
    db.user.count(),
    db.user.count({ where: { accountStatus: "ACTIVE" } }),
    db.user.count({ where: { accountStatus: { in: ["SUSPENDED", "DISABLED"] } } }),
    db.user.count({ where: { globalRole: "SITE_ADMIN", accountStatus: "ACTIVE" } }),
    db.projectInvitation.count({
      where: { acceptedAt: null, cancelledAt: null, expiresAt: { gt: new Date() } },
    }),
    db.project.count({ where: { status: { not: "ARCHIVED" } } }),
    db.project.count({ where: { status: "ARCHIVED" } }),
    db.adminAuditEvent.findMany({
      orderBy: { createdAt: "desc" },
      take: 8,
    }),
    db.passwordResetRequest.findMany({
      where: { status: "PENDING" },
      orderBy: { createdAt: "asc" },
      take: 5,
      select: { id: true, trackingCode: true, email: true, createdAt: true },
    }),
    db.user.findMany({
      where: { mustChangePassword: true, accountStatus: "ACTIVE" },
      select: {
        id: true,
        name: true,
        email: true,
        lastLoginAt: true,
        createdAt: true,
      },
    }),
  ]);

  const actorIds = [...new Set(recentEvents.map((e) => e.actorId))];
  const actors = await db.user.findMany({
    where: { id: { in: actorIds } },
    select: { id: true, name: true },
  });
  const actorNameById = new Map(actors.map((a) => [a.id, a.name]));

  // کاربرانی که رمز موقت دارند و بیش از ۷ روز است وارد نشده‌اند
  // (کاربرانی که هرگز وارد نشده‌اند با تاریخ ساخت حساب سنجیده می‌شوند).
  const staleMustChange = mustChangeUsers
    .filter((u) => {
      const reference = u.lastLoginAt ?? u.createdAt;
      return reference.getTime() < sevenDaysAgo.getTime();
    })
    .slice(0, 5);

  const storageKind = resolveDatabaseStorageKind();
  const isTemporaryStorage = storageKind === "temporary";
  const noPendingWork = pendingResets.length === 0 && staleMustChange.length === 0;

  const stats = [
    { label: "کل کاربران", value: totalUsers, href: "/admin/users", icon: Users },
    { label: "کاربران فعال", value: activeUsers, href: "/admin/users?filter=ACTIVE", icon: UserCheck },
    { label: "تعلیق/غیرفعال", value: suspendedUsers, href: "/admin/users?filter=SUSPENDED", icon: UserX },
    { label: "مدیران سامانه", value: siteAdmins, href: "/admin/users?filter=ADMIN", icon: UserCheck },
    { label: "دعوت‌های در انتظار", value: pendingInvitations, href: "/admin/invitations", icon: Inbox },
    { label: "پروژه‌های فعال", value: activeProjects, href: "/admin/projects", icon: FolderKanban },
    { label: "پروژه‌های بایگانی", value: archivedProjects, href: "/admin/projects?filter=ARCHIVED", icon: Archive },
  ];

  return (
    <>
      <PageHeader
        group="admin"
        title="نمای کلی مدیریت"
        description="کارهای منتظر مدیر و شاخص‌های عملیاتی سامانه بیدار — با کلیک روی هر کارت به فهرست مربوطه می‌روید."
      />

      <section aria-label="کارهای منتظر مدیر" className="mb-8">
        <h2 className="mb-3 flex items-center gap-2 text-base font-bold">
          <Clock className="h-4 w-4 text-primary" aria-hidden="true" />
          کارهای منتظر مدیر
        </h2>

        {isTemporaryStorage ? (
          <Card className="mb-4 border-amber-200 bg-amber-50/60">
            <CardContent className="flex items-start gap-3 p-4">
              <AlertTriangle
                className="mt-0.5 h-5 w-5 shrink-0 text-amber-600"
                aria-hidden="true"
              />
              <div>
                <p className="text-sm font-bold text-amber-900">
                  {ADMIN_STORAGE_KIND_LABELS.temporary}
                </p>
                <p className="mt-1 text-xs leading-6 text-amber-800">
                  مسیر پایگاه دادهٔ فعلی موقتی است؛ با پایان محیط اجرا ممکن است
                  داده‌ها حذف شوند. برای تداوم داده‌ها پایگاه دادهٔ پایدار تنظیم کنید.
                </p>
              </div>
            </CardContent>
          </Card>
        ) : (
          <p className="mb-4 flex items-center gap-2 rounded-xl border border-border/90 bg-card px-4 py-2.5 text-xs text-muted-foreground">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
            ذخیره‌سازی پایگاه داده: {ADMIN_STORAGE_KIND_LABELS.stable}
          </p>
        )}

        {noPendingWork ? (
          <EmptyState
            title="کار منتظری برای مدیر نیست."
            description="درخواست بازیابی رمز یا حساب معطل جدیدی وجود ندارد."
            icon={<CheckCircle2 className="h-5 w-5 text-muted-foreground" />}
          />
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {pendingResets.length > 0 ? (
              <Card>
                <CardContent className="p-4">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <h3 className="flex items-center gap-2 text-sm font-bold">
                      <KeyRound className="h-4 w-4 text-amber-600" aria-hidden="true" />
                      درخواست‌های بازیابی رمز
                    </h3>
                    <Link
                      href="/admin/password-resets"
                      className="text-xs font-medium text-primary hover:underline"
                    >
                      مشاهدهٔ همه
                    </Link>
                  </div>
                  <ul className="divide-y divide-border/70">
                    {pendingResets.map((r) => (
                      <li
                        key={r.id}
                        className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm"
                      >
                        <span dir="ltr" className="font-mono text-xs">{r.trackingCode}</span>
                        <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground" dir="ltr">
                          {r.email}
                        </span>
                        <span className="shrink-0 text-xs text-muted-foreground">
                          {formatRelative(r.createdAt)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            ) : null}

            {staleMustChange.length > 0 ? (
              <Card>
                <CardContent className="p-4">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <h3 className="flex items-center gap-2 text-sm font-bold">
                      <AlertTriangle className="h-4 w-4 text-amber-600" aria-hidden="true" />
                      حساب‌های با رمز موقتِ تغییرنیافته
                    </h3>
                    <Link
                      href="/admin/users"
                      className="text-xs font-medium text-primary hover:underline"
                    >
                      مشاهدهٔ کاربران
                    </Link>
                  </div>
                  <p className="mb-1 text-xs leading-6 text-muted-foreground">
                    کاربرانی که هنوز با رمز موقت وارد نشده‌اند و بیش از ۷ روز از
                    فرصتشان گذشته است.
                  </p>
                  <ul className="divide-y divide-border/70">
                    {staleMustChange.map((u) => (
                      <li
                        key={u.id}
                        className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm"
                      >
                        <span className="min-w-0 truncate font-medium">{u.name}</span>
                        <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground" dir="ltr">
                          {u.email}
                        </span>
                        <span className="shrink-0 text-xs text-muted-foreground">
                          {u.lastLoginAt
                            ? `آخرین ورود: ${formatRelative(u.lastLoginAt)}`
                            : `بدون ورود از ${formatRelative(u.createdAt)}`}
                        </span>
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            ) : null}
          </div>
        )}
      </section>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {stats.map((s) => (
          <Link key={s.label} href={s.href} className="min-w-0">
            <Card className="h-full transition-all hover:border-primary/40 hover:shadow-md">
              <CardContent className="flex items-center gap-3 p-4">
                <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-soft text-primary">
                  <s.icon className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <p className="text-2xl font-extrabold tabular-nums leading-tight">{faNum(s.value)}</p>
                  <p className="truncate text-xs text-muted-foreground">{s.label}</p>
                </div>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>

      <div className="mt-8">
        <h2 className="mb-3 flex items-center gap-2 text-base font-bold">
          <Activity className="h-4 w-4 text-primary" />
          رویدادهای مدیریتی اخیر
        </h2>
        {recentEvents.length === 0 ? (
          <EmptyState
            title="هنوز رویداد مدیریتی ثبت نشده است."
            description="پس از اولین عملیات مدیریتی، رویدادها اینجا فهرست می‌شوند."
            icon={<Activity className="h-5 w-5 text-muted-foreground" />}
          />
        ) : (
          <ul className="space-y-2">
            {recentEvents.map((e) => (
              <li
                key={e.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border/90 bg-card px-4 py-3 text-sm shadow-[0_1px_2px_rgba(48,20,56,0.04)]"
              >
                <span className="font-medium">
                  {AUDIT_TYPE_LABELS[e.actionType] ?? e.actionType}
                </span>
                <span className="text-xs text-muted-foreground">
                  {e.detail ? `${e.detail} · ` : ""}
                  {actorNameById.get(e.actorId) ?? "سیستم"} · {new Date(e.createdAt).toLocaleString("fa-IR")}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
