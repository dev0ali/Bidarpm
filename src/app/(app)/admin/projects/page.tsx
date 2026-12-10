// BDR-169-22 (v1.6.9) — نمای مدیریتی فرادادهٔ پروژه‌ها: بدون لینک به محتوای
// پروژه (مرز محتوایی مدیر سامانه)؛ فقط نام، کد، وضعیت، تعداد اعضا، مدیر
// پروژه و آخرین فعالیت به‌همراه عملیات بایگانی/بازگردانی.

import Link from "next/link";
import { FolderKanban, Info } from "lucide-react";
import { requireUser } from "@/lib/session";
import { requireSiteAdmin } from "@/lib/admin";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/app/page-header";
import { EmptyState, FilteredEmptyState } from "@/components/app/empty-state";
import { AdminMobileCard } from "@/components/app/admin/admin-mobile-card";
import { Badge } from "@/components/ui/badge";
import { PROJECT_STATUS, ADMIN_MESSAGES } from "@/lib/constants";
import { faNum, formatDate } from "@/lib/format";
import { AdminProjectActions } from "@/components/app/admin/admin-project-actions";

export const dynamic = "force-dynamic";

const SEARCH_INPUT_CLASS =
  "h-10 min-w-0 flex-1 rounded-md border bg-card px-3 text-sm outline-none focus:ring-2 focus:ring-primary/30";

export default async function AdminProjectsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; filter?: string }>;
}) {
  const user = await requireUser();
  await requireSiteAdmin(user);
  const sp = await searchParams;
  const q = (sp.q ?? "").trim();
  const filter = sp.filter ?? "ALL";

  const projects = await db.project.findMany({
    where: {
      ...(q ? { name: { contains: q } } : {}),
      ...(filter === "ACTIVE" ? { status: { not: "ARCHIVED" } } : {}),
      ...(filter === "ARCHIVED" ? { status: "ARCHIVED" } : {}),
      ...(filter === "NO_PM"
        ? {
            status: { not: "ARCHIVED" },
            members: { none: { role: "PROJECT_MANAGER", isActive: true } },
          }
        : {}),
    },
    include: {
      members: {
        where: { isActive: true },
        include: { user: { select: { name: true, displayName: true } } },
      },
    },
    orderBy: { updatedAt: "desc" },
    take: 100,
  });

  const hasActiveFilters = q !== "" || filter !== "ALL";

  return (
    <>
      <PageHeader
        group="admin"
        title="همه پروژه‌ها"
        description="نمای مدیریتیِ فرادادهٔ پروژه‌ها برای ادارهٔ سامانه؛ مشاهدهٔ محتوای هر پروژه فقط برای اعضای فعال همان پروژه مجاز است."
      />

      <form className="mb-4 flex flex-wrap items-center gap-2" action="/admin/projects">
        <input
          type="search"
          name="q"
          defaultValue={q}
          placeholder="جست‌وجوی نام پروژه…"
          aria-label="جست‌وجوی پروژه"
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
        {[
          { key: "ALL", label: "همه" },
          { key: "ACTIVE", label: "فعال" },
          { key: "ARCHIVED", label: "بایگانی" },
          { key: "NO_PM", label: "بدون مدیر پروژه" },
        ].map((f) => (
          <Link
            key={f.key}
            href={`/admin/projects?filter=${f.key}${q ? `&q=${encodeURIComponent(q)}` : ""}`}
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

      {/* مرز محتوایی — متن ثابت بالای فهرست (BDR-169-22 §5) */}
      <p className="mb-4 flex items-center gap-2 rounded-xl border border-border/90 bg-muted/30 px-4 py-2.5 text-xs leading-6 text-muted-foreground">
        <Info className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
        {ADMIN_MESSAGES.projectBoundaryNotice}
      </p>

      {projects.length === 0 ? (
        hasActiveFilters ? (
          <FilteredEmptyState
            onClear={<Link href="/admin/projects">حذف فیلترها</Link>}
            description="با این جست‌وجو یا فیلترها پروژه‌ای پیدا نشد."
          />
        ) : (
          <EmptyState
            title="هنوز پروژه‌ای ساخته نشده است."
            description="پروژه‌های سازمان پس از ساخت، فقط با فراداده در این فهرست دیده می‌شوند."
            icon={<FolderKanban className="h-5 w-5 text-muted-foreground" />}
          />
        )
      ) : (
        <>
          {/* جدول دسکتاپ — فقط فراداده، بدون لینک به محتوای پروژه */}
          <div className="hidden overflow-x-auto rounded-xl border bg-card md:block">
            <table className="w-full min-w-[860px] text-sm">
              <thead>
                <tr className="border-b bg-muted/40 text-xs text-muted-foreground">
                  <th className="p-3 text-right font-medium">پروژه</th>
                  <th className="p-3 text-right font-medium">کد</th>
                  <th className="p-3 text-right font-medium">وضعیت</th>
                  <th className="p-3 text-right font-medium">اعضا</th>
                  <th className="p-3 text-right font-medium">مدیر پروژه</th>
                  <th className="p-3 text-right font-medium">آخرین فعالیت</th>
                  <th className="p-3 text-left font-medium">عملیات</th>
                </tr>
              </thead>
              <tbody>
                {projects.map((p) => {
                  const pm = p.members.find((m) => m.role === "PROJECT_MANAGER");
                  return (
                    <tr key={p.id} className="border-b last:border-0">
                      <td className="p-3 font-medium">{p.name}</td>
                      <td className="p-3 text-xs text-muted-foreground" dir="ltr">{p.code || "—"}</td>
                      <td className="p-3">
                        <Badge variant={p.status === "ARCHIVED" ? "secondary" : "default"}>
                          {PROJECT_STATUS[p.status as keyof typeof PROJECT_STATUS]?.label ?? p.status}
                        </Badge>
                      </td>
                      <td className="p-3 tabular-nums">{faNum(p.members.length)}</td>
                      <td className="p-3 text-xs">
                        {pm ? pm.user.displayName || pm.user.name : "— بدون مدیر —"}
                      </td>
                      <td className="whitespace-nowrap p-3 text-xs text-muted-foreground">
                        {formatDate(p.updatedAt)}
                      </td>
                      <td className="p-3">
                        <AdminProjectActions
                          projectId={p.id}
                          projectName={p.name}
                          status={p.status}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* کارت‌های موبایل */}
          <div className="space-y-3 md:hidden">
            {projects.map((p) => {
              const pm = p.members.find((m) => m.role === "PROJECT_MANAGER");
              return (
                <AdminMobileCard
                  key={p.id}
                  title={p.name}
                  subtitle={
                    <span dir="ltr" className="block text-left">
                      {p.code || "—"}
                    </span>
                  }
                  badges={
                    <Badge variant={p.status === "ARCHIVED" ? "secondary" : "default"}>
                      {PROJECT_STATUS[p.status as keyof typeof PROJECT_STATUS]?.label ?? p.status}
                    </Badge>
                  }
                  fields={[
                    { label: "اعضا", value: faNum(p.members.length) },
                    {
                      label: "مدیر پروژه",
                      value: pm ? pm.user.displayName || pm.user.name : "— بدون مدیر —",
                    },
                  ]}
                  details={[
                    { label: "آخرین فعالیت", value: formatDate(p.updatedAt) },
                  ]}
                  actions={
                    <AdminProjectActions
                      projectId={p.id}
                      projectName={p.name}
                      status={p.status}
                    />
                  }
                />
              );
            })}
          </div>
        </>
      )}
    </>
  );
}
