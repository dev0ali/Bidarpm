// BDR-169-22 (v1.6.9) — درخواست‌های بازیابی رمز: کد پیگیری، ایمیل، عمر درخواست،
// شمار درخواست‌های اخیر همان ایمیل، صدور لینک یک‌بارمصرف و رد با دلیل الزامی.

import Link from "next/link";
import { KeyRound } from "lucide-react";
import { requireUser } from "@/lib/session";
import { requireSiteAdmin } from "@/lib/admin";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/app/page-header";
import { EmptyState } from "@/components/app/empty-state";
import { AdminMobileCard } from "@/components/app/admin/admin-mobile-card";
import { Badge } from "@/components/ui/badge";
import {
  PasswordResetRequestActions,
  PasswordResetStatusBadge,
} from "@/components/app/admin/password-reset-request-actions";
import { CloseStaleResetsButton } from "@/components/app/admin/close-stale-resets-button";
import { faNum, formatRelative } from "@/lib/format";

export const dynamic = "force-dynamic";

export const metadata = { title: "درخواست‌های بازیابی رمز" };

const RECENT_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;
const SLA_OVERDUE_MS = 24 * 60 * 60 * 1000;
const STALE_CUTOFF_MS = 14 * 24 * 60 * 60 * 1000;

function recentCountLabel(count: number): string {
  return count > 1
    ? `${faNum(count)} درخواست در ۳۰ روز اخیر`
    : "یک درخواست در ۳۰ روز اخیر";
}

export default async function AdminPasswordResetsPage() {
  const user = await requireUser();
  await requireSiteAdmin(user);

  const since = new Date(Date.now() - RECENT_WINDOW_MS);
  const [requests, emailCounts] = await Promise.all([
    db.passwordResetRequest.findMany({
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      take: 200,
    }),
    db.passwordResetRequest.groupBy({
      by: ["email"],
      _count: { _all: true },
      where: { createdAt: { gte: since } },
    }),
  ]);

  const countByEmail = new Map(emailCounts.map((r) => [r.email, r._count._all]));
  const nowMs = Date.now();
  const pending = requests.filter((r) => r.status === "PENDING").length;
  const overduePending = requests.filter(
    (r) => r.status === "PENDING" && nowMs - r.createdAt.getTime() > SLA_OVERDUE_MS
  ).length;
  const stalePending = requests.filter(
    (r) => r.status === "PENDING" && nowMs - r.createdAt.getTime() > STALE_CUTOFF_MS
  ).length;

  return (
    <>
      <PageHeader
        group="admin"
        title="درخواست‌های بازیابی رمز"
        description="درخواست‌هایی که کاربران بدون ورود از صفحهٔ بازیابی ثبت کرده‌اند. پس از احراز هویت، لینک یک‌بارمصرف ۶۰ دقیقه‌ای صادر کنید."
      />

      <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
        <Badge variant="outline">{faNum(pending)} در انتظار بررسی</Badge>
        {overduePending > 0 ? (
          <Badge variant="destructive">
            {faNum(overduePending)} درخواست بیش از ۱ روز کاری
          </Badge>
        ) : null}
        <Badge variant="secondary">{faNum(requests.length)} کل درخواست‌ها</Badge>
        <CloseStaleResetsButton staleCount={stalePending} />
        <Link
          href="/admin/settings"
          className="rounded text-xs text-primary underline decoration-primary/40 underline-offset-4 hover:decoration-primary"
        >
          تنظیم راه تماس پشتیبانی
        </Link>
      </div>

      {requests.length === 0 ? (
        <EmptyState
          title="هنوز درخواست بازیابی رمزی ثبت نشده است."
          description="درخواست‌های ثبت‌شده از صفحهٔ «بازیابی رمز عبور» اینجا فهرست می‌شوند."
          icon={<KeyRound className="h-5 w-5 text-muted-foreground" />}
        />
      ) : (
        <>
          {/* جدول دسکتاپ */}
          <div className="hidden overflow-x-auto rounded-xl border bg-card md:block">
            <table className="w-full min-w-[960px] text-sm">
              <thead>
                <tr className="border-b bg-muted/40 text-xs text-muted-foreground">
                  <th className="p-3 text-right font-medium">کد پیگیری</th>
                  <th className="p-3 text-right font-medium">ایمیل درخواست‌کننده</th>
                  <th className="p-3 text-right font-medium">توضیح کاربر</th>
                  <th className="p-3 text-right font-medium">عمر درخواست</th>
                  <th className="p-3 text-right font-medium">درخواست‌های اخیر</th>
                  <th className="p-3 text-right font-medium">وضعیت</th>
                  <th className="p-3 text-left font-medium">اقدام</th>
                </tr>
              </thead>
              <tbody>
                {requests.map((request) => {
                  const recent = countByEmail.get(request.email) ?? 1;
                  return (
                    <tr key={request.id} className="border-b align-top last:border-0">
                      <td className="whitespace-nowrap p-3 font-mono text-xs" dir="ltr">
                        {request.trackingCode}
                      </td>
                      <td className="p-3 font-medium" dir="ltr">
                        {request.email}
                      </td>
                      <td className="max-w-[260px] p-3 text-xs leading-6 text-muted-foreground">
                        {request.note || "—"}
                        {request.adminNote ? (
                          <span className="mt-1 block text-amber-800">
                            یادداشت مدیر: {request.adminNote}
                          </span>
                        ) : null}
                      </td>
                      <td className="whitespace-nowrap p-3 text-xs text-muted-foreground">
                        {formatRelative(request.createdAt)}
                      </td>
                      <td className="whitespace-nowrap p-3 text-xs">
                        {recent > 1 ? (
                          <Badge variant="destructive">{recentCountLabel(recent)}</Badge>
                        ) : (
                          <span className="text-muted-foreground">{recentCountLabel(recent)}</span>
                        )}
                      </td>
                      <td className="p-3">
                        <div className="flex flex-col items-start gap-1">
                          <PasswordResetStatusBadge status={request.status} />
                          {request.status === "PENDING" &&
                          nowMs - request.createdAt.getTime() > SLA_OVERDUE_MS ? (
                            <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-medium text-amber-900">
                              بیش از ۱ روز کاری
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td className="p-3">
                        <PasswordResetRequestActions
                          requestId={request.id}
                          status={request.status}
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
            {requests.map((request) => {
              const recent = countByEmail.get(request.email) ?? 1;
              return (
                <AdminMobileCard
                  key={request.id}
                  title={
                    <span dir="ltr" className="font-mono text-xs">
                      {request.trackingCode}
                    </span>
                  }
                  subtitle={
                    <span dir="ltr" className="block text-left">
                      {request.email}
                    </span>
                  }
                  badges={
                    <>
                      <PasswordResetStatusBadge status={request.status} />
                      {recent > 1 ? (
                        <Badge variant="destructive">{recentCountLabel(recent)}</Badge>
                      ) : null}
                    </>
                  }
                  fields={[
                    { label: "عمر درخواست", value: formatRelative(request.createdAt) },
                    {
                      label: "درخواست‌های اخیر",
                      value: recentCountLabel(recent),
                    },
                  ]}
                  details={[
                    { label: "توضیح کاربر", value: request.note || "—" },
                    ...(request.adminNote
                      ? [
                          {
                            label: "یادداشت مدیر",
                            value: <span className="text-amber-800">{request.adminNote}</span>,
                          },
                        ]
                      : []),
                  ]}
                  actions={
                    <PasswordResetRequestActions
                      requestId={request.id}
                      status={request.status}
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
