// BDR-169-22 (v1.6.9) — گزارش فعالیت مدیریتی و رویدادهای امنیتی:
// فیلتر بر اساس منبع، نوع رویداد، بازهٔ تاریخ و کاربر؛ ستون‌های
// زمان/انجام‌دهنده/نوع/موضوع/IP و خروجی CSV (فقط مدیر سامانه، با BOM).

import Link from "next/link";
import { Activity, ShieldAlert } from "lucide-react";
import { requireUser } from "@/lib/session";
import { requireSiteAdmin } from "@/lib/admin";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/app/page-header";
import { EmptyState, FilteredEmptyState } from "@/components/app/empty-state";
import { AdminMobileCard } from "@/components/app/admin/admin-mobile-card";
import { AdminAuditExportButton } from "@/components/app/admin/admin-audit-export-button";
import {
  ADMIN_AUDIT_COLUMN_LABELS,
  ADMIN_AUDIT_TARGET_LABELS,
  AUDIT_TYPE_LABELS,
} from "@/lib/constants";
import { formatDateTime, formatRelative, isoToDate } from "@/lib/format";

export const dynamic = "force-dynamic";

type AuditSearchParams = {
  source?: string;
  type?: string;
  user?: string;
  from?: string;
  to?: string;
};

type EventRow = {
  id: string;
  createdAt: Date;
  actorName: string;
  type: string;
  subject: string;
  subjectDetail: string;
  ip: string;
};

const FILTER_INPUT_CLASS =
  "h-9 rounded-md border bg-card px-2 text-sm outline-none focus:ring-2 focus:ring-primary/30";

export default async function AdminAuditPage({
  searchParams,
}: {
  searchParams: Promise<AuditSearchParams>;
}) {
  const user = await requireUser();
  await requireSiteAdmin(user);
  const sp = await searchParams;

  const source = sp.source === "security" ? "security" : "admin";
  const typeFilter = (sp.type ?? "").trim();
  const userFilter = (sp.user ?? "").trim();
  const from = (sp.from ?? "").trim();
  const to = (sp.to ?? "").trim();

  // بازهٔ تاریخ: روز پایان شامل می‌شود (تا پایان همان روز).
  const fromDate = from ? isoToDate(from) : null;
  const toDate = to ? isoToDate(to) : null;
  const toDateEnd = toDate ? new Date(toDate.getTime() + 24 * 60 * 60 * 1000) : null;
  const createdAtWhere = {
    ...(fromDate ? { gte: fromDate } : {}),
    ...(toDateEnd ? { lt: toDateEnd } : {}),
  };
  const hasDateFilter = fromDate !== null || toDateEnd !== null;

  let rows: EventRow[] = [];
  let typeOptions: string[] = [];
  let userOptions: { id: string; name: string }[] = [];

  if (source === "admin") {
    const [events, distinctTypes, distinctActorIds] = await Promise.all([
      db.adminAuditEvent.findMany({
        where: {
          ...(typeFilter ? { actionType: typeFilter } : {}),
          ...(userFilter ? { actorId: userFilter } : {}),
          ...(hasDateFilter ? { createdAt: createdAtWhere } : {}),
        },
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
      db.adminAuditEvent.findMany({
        distinct: ["actionType"],
        select: { actionType: true },
        orderBy: { actionType: "asc" },
      }),
      db.adminAuditEvent.findMany({
        distinct: ["actorId"],
        select: { actorId: true },
      }),
    ]);
    const actors = await db.user.findMany({
      where: { id: { in: distinctActorIds.map((e) => e.actorId) } },
      select: { id: true, name: true },
    });
    const nameById = new Map(actors.map((a) => [a.id, a.name]));
    rows = events.map((e) => ({
      id: e.id,
      createdAt: e.createdAt,
      actorName: nameById.get(e.actorId) ?? "سیستم",
      type: e.actionType,
      subject: ADMIN_AUDIT_TARGET_LABELS[e.targetType] ?? (e.targetType || "—"),
      subjectDetail: e.detail || e.targetId || "",
      ip: "—",
    }));
    typeOptions = distinctTypes.map((t) => t.actionType);
    userOptions = actors
      .map((a) => ({ id: a.id, name: a.name }))
      .sort((a, b) => a.name.localeCompare(b.name, "fa"));
  } else {
    const [events, distinctTypes, distinctUserIds] = await Promise.all([
      db.securityEvent.findMany({
        where: {
          ...(typeFilter ? { type: typeFilter } : {}),
          ...(userFilter ? { userId: userFilter } : {}),
          ...(hasDateFilter ? { createdAt: createdAtWhere } : {}),
        },
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
      db.securityEvent.findMany({
        distinct: ["type"],
        select: { type: true },
        orderBy: { type: "asc" },
      }),
      db.securityEvent.findMany({
        distinct: ["userId"],
        select: { userId: true },
      }),
    ]);
    const ids = distinctUserIds
      .map((e) => e.userId)
      .filter((id): id is string => !!id);
    const users = await db.user.findMany({
      where: { id: { in: ids } },
      select: { id: true, name: true },
    });
    const nameById = new Map(users.map((u) => [u.id, u.name]));
    rows = events.map((e) => ({
      id: e.id,
      createdAt: e.createdAt,
      actorName: e.userId ? nameById.get(e.userId) ?? "کاربر حذف‌شده" : "—",
      type: e.type,
      subject: e.detail || "—",
      subjectDetail: "",
      ip: e.ip || "—",
    }));
    typeOptions = distinctTypes.map((t) => t.type);
    userOptions = users
      .map((u) => ({ id: u.id, name: u.name }))
      .sort((a, b) => a.name.localeCompare(b.name, "fa"));
  }

  const hasActiveFilters = !!typeFilter || !!userFilter || !!from || !!to;

  /** ساخت پیوند فیلترها با امکان بازنویسی پارامترها. */
  function filterHref(overrides: Record<string, string>): string {
    const params = new URLSearchParams();
    const current: Record<string, string> = {
      source,
      type: typeFilter,
      user: userFilter,
      from,
      to,
      ...overrides,
    };
    for (const [key, value] of Object.entries(current)) {
      if (value) params.set(key, value);
    }
    const qs = params.toString();
    return qs ? `/admin/audit?${qs}` : "/admin/audit";
  }

  return (
    <>
      <PageHeader
        group="admin"
        title="گزارش فعالیت مدیریتی"
        description="رویدادهای مهم مدیریتی و امنیتی سامانه — تغییر نقش‌ها، وضعیت حساب‌ها، درخواست‌های بازیابی رمز و ورود. محتوای پیام‌های خصوصی در این گزارش ثبت نمی‌شود."
        actions={
          <AdminAuditExportButton
            filters={{
              source,
              eventType: typeFilter || undefined,
              userId: userFilter || undefined,
              from: from || undefined,
              to: to || undefined,
            }}
          />
        }
      />

      {/* انتخاب منبع رویداد */}
      <div className="mb-4 flex flex-wrap gap-2" aria-label="منبع رویداد">
        {[
          { key: "admin", label: "رویدادهای مدیریتی" },
          { key: "security", label: "رویدادهای امنیتی" },
        ].map((s) => (
          <Link
            key={s.key}
            href={filterHref({ source: s.key, type: "", user: "" })}
            role="tab"
            aria-selected={source === s.key}
            className={
              source === s.key
                ? "rounded-full border border-primary/40 bg-primary/10 px-3 py-1.5 text-xs font-medium text-primary"
                : "rounded-full border bg-card px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground"
            }
          >
            {s.label}
          </Link>
        ))}
      </div>

      {/* فیلترها: نوع، کاربر و بازهٔ تاریخ */}
      <form action="/admin/audit" className="mb-4 flex flex-wrap items-end gap-2">
        <input type="hidden" name="source" value={source} />
        <div className="space-y-1">
          <label htmlFor="audit-type" className="block text-xs text-muted-foreground">
            نوع رویداد
          </label>
          <select
            id="audit-type"
            name="type"
            defaultValue={typeFilter}
            className={FILTER_INPUT_CLASS}
          >
            <option value="">همهٔ نوع‌ها</option>
            {typeOptions.map((t) => (
              <option key={t} value={t}>
                {AUDIT_TYPE_LABELS[t] ? `${AUDIT_TYPE_LABELS[t]} (${t})` : t}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <label htmlFor="audit-user" className="block text-xs text-muted-foreground">
            کاربر
          </label>
          <select
            id="audit-user"
            name="user"
            defaultValue={userFilter}
            className={FILTER_INPUT_CLASS}
          >
            <option value="">همهٔ کاربران</option>
            {userOptions.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <label htmlFor="audit-from" className="block text-xs text-muted-foreground">
            از تاریخ
          </label>
          <input
            id="audit-from"
            type="date"
            name="from"
            defaultValue={from}
            className={FILTER_INPUT_CLASS}
          />
        </div>
        <div className="space-y-1">
          <label htmlFor="audit-to" className="block text-xs text-muted-foreground">
            تا تاریخ
          </label>
          <input
            id="audit-to"
            type="date"
            name="to"
            defaultValue={to}
            className={FILTER_INPUT_CLASS}
          />
        </div>
        <button
          type="submit"
          className="h-9 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground"
        >
          اعمال فیلترها
        </button>
        {hasActiveFilters ? (
          <Link
            href={filterHref({ type: "", user: "", from: "", to: "" })}
            className="text-xs text-primary underline decoration-primary/40 underline-offset-4 hover:decoration-primary"
          >
            حذف فیلترها
          </Link>
        ) : null}
      </form>

      {rows.length === 0 ? (
        hasActiveFilters ? (
          <FilteredEmptyState
            onClear={<Link href={filterHref({ type: "", user: "", from: "", to: "" })}>حذف فیلترها</Link>}
            description="با این فیلترها رویدادی پیدا نشد."
          />
        ) : (
          <EmptyState
            title="هنوز رویداد ثبت نشده است."
            description="پس از اولین عملیات مدیریتی یا امنیتی، رویدادها اینجا فهرست می‌شوند."
            icon={
              source === "admin" ? (
                <Activity className="h-5 w-5 text-muted-foreground" />
              ) : (
                <ShieldAlert className="h-5 w-5 text-muted-foreground" />
              )
            }
          />
        )
      ) : (
        <>
          {/* جدول دسکتاپ */}
          <div className="hidden overflow-x-auto rounded-xl border bg-card md:block">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="border-b bg-muted/40 text-xs text-muted-foreground">
                  <th className="p-3 text-right font-medium">{ADMIN_AUDIT_COLUMN_LABELS.time}</th>
                  <th className="p-3 text-right font-medium">{ADMIN_AUDIT_COLUMN_LABELS.actor}</th>
                  <th className="p-3 text-right font-medium">{ADMIN_AUDIT_COLUMN_LABELS.type}</th>
                  <th className="p-3 text-right font-medium">{ADMIN_AUDIT_COLUMN_LABELS.subject}</th>
                  <th className="p-3 text-left font-medium">{ADMIN_AUDIT_COLUMN_LABELS.ip}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} className="border-b last:border-0">
                    <td className="whitespace-nowrap p-3 text-xs text-muted-foreground">
                      {formatDateTime(row.createdAt)}
                      <span className="mt-0.5 block text-xs">
                        {formatRelative(row.createdAt)}
                      </span>
                    </td>
                    <td className="p-3 text-muted-foreground">{row.actorName}</td>
                    <td className="p-3">
                      <span className="block text-sm font-medium text-foreground">
                        {AUDIT_TYPE_LABELS[row.type] ?? row.type}
                      </span>
                      <span className="mt-0.5 block font-mono text-[11px] text-muted-foreground" dir="ltr">
                        {row.type}
                      </span>
                    </td>
                    <td className="max-w-[280px] p-3">
                      <span className="block text-sm">{row.subject}</span>
                      {row.subjectDetail ? (
                        <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                          {row.subjectDetail}
                        </span>
                      ) : null}
                    </td>
                    <td className="p-3 text-left text-xs text-muted-foreground" dir="ltr">
                      {row.ip}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* کارت‌های موبایل */}
          <div className="space-y-3 md:hidden">
            {rows.map((row) => (
              <AdminMobileCard
                key={row.id}
                title={
                  <span>
                    <span className="block text-sm font-medium">
                      {AUDIT_TYPE_LABELS[row.type] ?? row.type}
                    </span>
                    <span className="font-mono text-[11px] text-muted-foreground" dir="ltr">
                      {row.type}
                    </span>
                  </span>
                }
                badges={null}
                fields={[
                  { label: ADMIN_AUDIT_COLUMN_LABELS.actor, value: row.actorName },
                  {
                    label: ADMIN_AUDIT_COLUMN_LABELS.time,
                    value: formatDateTime(row.createdAt),
                  },
                ]}
                details={[
                  { label: ADMIN_AUDIT_COLUMN_LABELS.subject, value: row.subject },
                  ...(row.subjectDetail
                    ? [{ label: "توضیح", value: row.subjectDetail }]
                    : []),
                  { label: ADMIN_AUDIT_COLUMN_LABELS.ip, value: <span dir="ltr">{row.ip}</span> },
                ]}
              />
            ))}
          </div>
        </>
      )}
    </>
  );
}
