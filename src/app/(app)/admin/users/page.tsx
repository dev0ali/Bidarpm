// BDR-169-22 (v1.6.9) — مدیریت کاربران سازمان: جست‌وجو، فیلتر، فرم سه‌مرحله‌ای
// ساخت کاربر، تعلیق/تنزل با گارد آخرین مدیر فعال و جدول واکنش‌گرا (کارت در موبایل).

import Link from "next/link";
import { Users } from "lucide-react";
import { requireUser } from "@/lib/session";
import { requireSiteAdmin, accountStatusLabel } from "@/lib/admin";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/app/page-header";
import { EmptyState, FilteredEmptyState } from "@/components/app/empty-state";
import { AdminMobileCard } from "@/components/app/admin/admin-mobile-card";
import { Badge } from "@/components/ui/badge";
import { UserAvatar } from "@/components/app/user-avatar";
import { AdminUserActions } from "@/components/app/admin/admin-user-actions";
import { AdminCreateUserForm } from "@/components/app/admin/admin-create-user-form";
import { faNum } from "@/lib/format";

export const dynamic = "force-dynamic";

const FILTERS = [
  { key: "ALL", label: "همه" },
  { key: "ACTIVE", label: "فعال" },
  { key: "SUSPENDED", label: "تعلیق/غیرفعال" },
  { key: "ADMIN", label: "مدیران سامانه" },
  { key: "NO_PROJECT", label: "بدون پروژه" },
];

const SEARCH_INPUT_CLASS =
  "h-10 min-w-0 flex-1 rounded-md border bg-card px-3 text-sm outline-none focus:ring-2 focus:ring-primary/30";

export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; filter?: string }>;
}) {
  const user = await requireUser();
  await requireSiteAdmin(user);
  const sp = await searchParams;
  const q = (sp.q ?? "").trim();
  const filter = sp.filter ?? "ALL";

  const where = {
    ...(q
      ? {
          OR: [
            { name: { contains: q } },
            { email: { contains: q } },
            { jobTitle: { contains: q } },
          ],
        }
      : {}),
    ...(filter === "ACTIVE"
      ? { accountStatus: "ACTIVE" }
      : filter === "SUSPENDED"
        ? { accountStatus: { in: ["SUSPENDED", "DISABLED"] } }
        : filter === "ADMIN"
          ? { globalRole: "SITE_ADMIN" }
          : {}),
  };

  const [users, projects, activeAdminCount] = await Promise.all([
    db.user.findMany({
      where,
      select: {
        id: true,
        name: true,
        displayName: true,
        email: true,
        jobTitle: true,
        globalRole: true,
        accountStatus: true,
        createdAt: true,
        avatarFile: { select: { id: true, deletedAt: true } },
        _count: { select: { memberships: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    db.project.findMany({
      where: { status: { not: "ARCHIVED" } },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    db.user.count({
      where: { globalRole: "SITE_ADMIN", accountStatus: "ACTIVE" },
    }),
  ]);

  let filtered = users;
  if (filter === "NO_PROJECT") {
    filtered = users.filter((u) => u._count.memberships === 0);
  }

  const hasActiveFilters = q !== "" || filter !== "ALL";

  function renderActions(u: (typeof filtered)[number]) {
    const isLastActiveAdmin =
      activeAdminCount <= 1 &&
      u.globalRole === "SITE_ADMIN" &&
      u.accountStatus === "ACTIVE";
    return (
      <AdminUserActions
        userId={u.id}
        userName={u.name}
        accountStatus={u.accountStatus}
        globalRole={u.globalRole}
        isSelf={u.id === user.id}
        isLastActiveAdmin={isLastActiveAdmin}
      />
    );
  }

  function renderRoleBadge(u: (typeof filtered)[number]) {
    return u.globalRole === "SITE_ADMIN" ? (
      <Badge className="bg-brand-soft text-primary">مدیر سامانه</Badge>
    ) : (
      <Badge variant="secondary">عضو سازمان</Badge>
    );
  }

  return (
    <>
      <PageHeader
        group="admin"
        title="کاربران سازمان"
        description="مدیریت حساب‌ها، سمت‌ها، وضعیت فعال/تعلیق و نقش مدیر سامانه."
        actions={<AdminCreateUserForm projects={projects} />}
      />

      <form className="mb-4 flex flex-wrap items-center gap-2" action="/admin/users">
        <input
          type="search"
          name="q"
          defaultValue={q}
          placeholder="جست‌وجو با نام، سمت یا ایمیل…"
          aria-label="جست‌وجوی کاربر"
          className={SEARCH_INPUT_CLASS}
        />
        <input type="hidden" name="filter" value={filter} />
        <button
          type="submit"
          className="h-10 shrink-0 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground"
        >
          جست‌وجو
        </button>
      </form>

      <div className="mb-4 flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <Link
            key={f.key}
            href={`/admin/users?filter=${f.key}${q ? `&q=${encodeURIComponent(q)}` : ""}`}
            className={
              filter === f.key
                ? "rounded-full border border-primary/40 bg-primary/10 px-3 py-1.5 text-xs font-medium text-primary"
                : "rounded-full border bg-card px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground"
            }
          >
            {f.label}
          </Link>
        ))}
      </div>

      {filtered.length === 0 ? (
        hasActiveFilters ? (
          <FilteredEmptyState
            onClear={<Link href="/admin/users">حذف فیلترها</Link>}
            description="با این جست‌وجو یا فیلترها کاربری پیدا نشد."
          />
        ) : (
          <EmptyState
            title="هنوز کاربری ثبت نشده است."
            description="با دکمهٔ «ساخت کاربر» اولین حساب سازمان را بسازید."
            icon={<Users className="h-5 w-5 text-muted-foreground" />}
          />
        )
      ) : (
        <>
          {/* جدول دسکتاپ */}
          <div className="hidden overflow-x-auto rounded-xl border bg-card md:block">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="border-b bg-muted/40 text-xs text-muted-foreground">
                  <th className="p-3 text-right font-medium">نام و سمت</th>
                  <th className="p-3 text-right font-medium">ایمیل</th>
                  <th className="p-3 text-right font-medium">نقش سراسری</th>
                  <th className="p-3 text-right font-medium">وضعیت</th>
                  <th className="p-3 text-right font-medium">پروژه‌ها</th>
                  <th className="p-3 text-left font-medium">عملیات</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((u) => {
                  const avatarUrl =
                    u.avatarFile && !u.avatarFile.deletedAt
                      ? `/api/files/${u.avatarFile.id}`
                      : undefined;
                  const labelName = u.displayName || u.name;
                  return (
                    <tr key={u.id} className="border-b last:border-0">
                      <td className="p-3">
                        <div className="flex items-center gap-2.5">
                          <UserAvatar
                            id={u.id}
                            name={labelName}
                            imageUrl={avatarUrl}
                            size="sm"
                            suspended={u.accountStatus !== "ACTIVE"}
                          />
                          <div className="min-w-0">
                            <p className="truncate font-medium">{labelName}</p>
                            <p className="truncate text-xs text-muted-foreground">
                              {u.jobTitle || "عضو سازمان"}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="p-3 text-muted-foreground" dir="ltr">{u.email}</td>
                      <td className="p-3">{renderRoleBadge(u)}</td>
                      <td className="p-3">
                        <Badge
                          variant={u.accountStatus === "ACTIVE" ? "default" : "destructive"}
                        >
                          {accountStatusLabel(u.accountStatus)}
                        </Badge>
                      </td>
                      <td className="p-3 tabular-nums">{faNum(u._count.memberships)}</td>
                      <td className="p-3">{renderActions(u)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* کارت‌های موبایل — زیر نقطهٔ شکست md جدول به کارت تبدیل می‌شود */}
          <div className="space-y-3 md:hidden">
            {filtered.map((u) => {
              const labelName = u.displayName || u.name;
              return (
                <AdminMobileCard
                  key={u.id}
                  title={labelName}
                  subtitle={u.jobTitle || "عضو سازمان"}
                  badges={
                    <>
                      {renderRoleBadge(u)}
                      <Badge
                        variant={u.accountStatus === "ACTIVE" ? "default" : "destructive"}
                      >
                        {accountStatusLabel(u.accountStatus)}
                      </Badge>
                    </>
                  }
                  fields={[
                    { label: "ایمیل", value: <span dir="ltr">{u.email}</span> },
                  ]}
                  details={[
                    {
                      label: "پروژه‌ها",
                      value: faNum(u._count.memberships),
                    },
                  ]}
                  actions={<div className="text-right">{renderActions(u)}</div>}
                />
              );
            })}
          </div>
        </>
      )}
    </>
  );
}
