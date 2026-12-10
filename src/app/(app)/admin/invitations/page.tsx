// BDR-169-22 (v1.6.9) — دعوت‌های پروژه: جدول دسکتاپ + کارت‌های موبایل و
// حالت خالی یکدست.

import { Inbox } from "lucide-react";
import { requireUser } from "@/lib/session";
import { requireSiteAdmin } from "@/lib/admin";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/app/page-header";
import { EmptyState } from "@/components/app/empty-state";
import { AdminMobileCard } from "@/components/app/admin/admin-mobile-card";
import { Badge } from "@/components/ui/badge";
import { formatDateTime, formatRelative } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function AdminInvitationsPage() {
  const user = await requireUser();
  await requireSiteAdmin(user);

  const invitations = await db.projectInvitation.findMany({
    orderBy: { createdAt: "desc" },
    take: 100,
    include: {
      project: { select: { id: true, name: true } },
      inviter: { select: { name: true } },
    },
  });

  return (
    <>
      <PageHeader
        group="admin"
        title="دعوت‌های پروژه"
        description="وضعیت دعوت‌های ارسالی برای پیوستن اعضای سازمان به پروژه‌ها."
      />
      {invitations.length === 0 ? (
        <EmptyState
          title="هنوز دعوتی ثبت نشده است."
          description="دعوت‌های ارسالی از پروژه‌ها اینجا فهرست می‌شوند."
          icon={<Inbox className="h-5 w-5 text-muted-foreground" />}
        />
      ) : (
        <>
          {/* جدول دسکتاپ */}
          <div className="hidden overflow-x-auto rounded-xl border bg-card md:block">
            <table className="w-full min-w-[720px] text-sm">
              <thead>
                <tr className="border-b bg-muted/40 text-xs text-muted-foreground">
                  <th className="p-3 text-right font-medium">پروژه</th>
                  <th className="p-3 text-right font-medium">ایمیل دعوت‌شده</th>
                  <th className="p-3 text-right font-medium">دعوت‌کننده</th>
                  <th className="p-3 text-right font-medium">وضعیت</th>
                  <th className="p-3 text-right font-medium">تاریخ ایجاد</th>
                </tr>
              </thead>
              <tbody>
                {invitations.map((inv) => {
                  const expired = inv.expiresAt < new Date();
                  const status = inv.cancelledAt
                    ? { label: "لغوشده", variant: "destructive" as const }
                    : inv.acceptedAt
                      ? { label: "پذیرفته‌شده", variant: "default" as const }
                      : expired
                        ? { label: "منقضی‌شده", variant: "secondary" as const }
                        : { label: "در انتظار", variant: "outline" as const };
                  return (
                    <tr key={inv.id} className="border-b last:border-0">
                      <td className="p-3 font-medium">{inv.project.name}</td>
                      <td className="p-3 text-muted-foreground" dir="ltr">{inv.email}</td>
                      <td className="p-3 text-muted-foreground">{inv.inviter?.name ?? "—"}</td>
                      <td className="p-3">
                        <Badge variant={status.variant}>{status.label}</Badge>
                      </td>
                      <td className="p-3 text-xs text-muted-foreground">
                        {formatDateTime(inv.createdAt)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* کارت‌های موبایل */}
          <div className="space-y-3 md:hidden">
            {invitations.map((inv) => {
              const expired = inv.expiresAt < new Date();
              const status = inv.cancelledAt
                ? { label: "لغوشده", variant: "destructive" as const }
                : inv.acceptedAt
                  ? { label: "پذیرفته‌شده", variant: "default" as const }
                  : expired
                    ? { label: "منقضی‌شده", variant: "secondary" as const }
                    : { label: "در انتظار", variant: "outline" as const };
              return (
                <AdminMobileCard
                  key={inv.id}
                  title={inv.project.name}
                  badges={<Badge variant={status.variant}>{status.label}</Badge>}
                  fields={[
                    { label: "ایمیل دعوت‌شده", value: <span dir="ltr">{inv.email}</span> },
                  ]}
                  details={[
                    { label: "دعوت‌کننده", value: inv.inviter?.name ?? "—" },
                    { label: "تاریخ ایجاد", value: formatDateTime(inv.createdAt) },
                    { label: "عمر دعوت", value: formatRelative(inv.createdAt) },
                  ]}
                />
              );
            })}
          </div>
        </>
      )}
    </>
  );
}
