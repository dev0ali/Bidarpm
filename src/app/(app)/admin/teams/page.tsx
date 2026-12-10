// BDR-169-22 (v1.6.9) — دپارتمان‌های سازمانی با حالت خالی یکدست (EmptyState).
// BDR-169-56: تفکیک «دپارتمان سازمانی» از «تیم پروژه» — فقط واژگان و متن رابط.

import { Building2 } from "lucide-react";
import { requireUser } from "@/lib/session";
import { requireSiteAdmin } from "@/lib/admin";
import { db } from "@/lib/db";
import { TEAM_VOCAB } from "@/lib/constants";
import { PageHeader } from "@/components/app/page-header";
import { EmptyState } from "@/components/app/empty-state";
import { TeamCreateForm, TeamManageCard } from "@/components/app/admin/team-manager";
import { Badge } from "@/components/ui/badge";

export const dynamic = "force-dynamic";

export default async function AdminTeamsPage() {
  const user = await requireUser();
  await requireSiteAdmin(user);

  const [teams, allUsers] = await Promise.all([
    db.team.findMany({
      orderBy: { createdAt: "asc" },
      include: {
        members: {
          include: {
            user: {
              select: { id: true, name: true, displayName: true, username: true },
            },
          },
        },
      },
    }),
    db.user.findMany({
      where: { accountStatus: "ACTIVE" },
      select: { id: true, name: true, displayName: true, username: true },
      orderBy: { name: "asc" },
    }),
  ]);

  return (
    <>
      <PageHeader
        group="admin"
        title="دپارتمان‌های سازمانی"
        description="دپارتمان‌های سازمانی ثابت سازمان. این‌ها در همهٔ پروژه‌ها یکسان‌اند و با تیم‌هایی که داخل هر پروژه ساخته می‌شوند فرق دارند."
      />

      <div className="mb-6 rounded-2xl border border-primary/20 bg-brand-soft/40 px-4 py-3 text-sm leading-7 text-foreground">
        <p className="font-semibold">{TEAM_VOCAB.hint}</p>
        <p className="mt-1 text-xs text-muted-foreground">
          {TEAM_VOCAB.projectTeamHelper} هر فرد یک دپارتمان دارد (مثلاً «دپارتمان توسعه») و در
          هر پروژه می‌تواند در تیم پروژهٔ متفاوتی باشد.
        </p>
      </div>

      <div className="mb-6">
        <TeamCreateForm />
      </div>

      {teams.length === 0 ? (
        <EmptyState
          title="هنوز دپارتمانی ساخته نشده است."
          description={`«${TEAM_VOCAB.departmentShort}» انتخاب گروهی افراد را هنگام ساخت پروژه آسان می‌کند.`}
          icon={<Building2 className="h-5 w-5 text-muted-foreground" />}
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {teams.map((team) => (
            <TeamManageCard
              key={team.id}
              team={{
                id: team.id,
                name: team.name,
                description: team.description,
                isActive: team.isActive,
                members: team.members.map((m) => ({
                  id: m.user.id,
                  name: m.user.displayName || m.user.name,
                  username: m.user.username ?? "",
                })),
              }}
              allUsers={allUsers.map((u) => ({
                id: u.id,
                name: u.displayName || u.name,
                username: u.username ?? "",
              }))}
            />
          ))}
        </div>
      )}
      <p className="mt-4 flex items-center gap-2 text-xs text-muted-foreground">
        <Badge variant="outline">نکته</Badge>
        غیرفعال‌سازی دپارتمان تاریخچه را حذف نمی‌کند؛ فقط از فهرست‌های انتخاب حذف می‌شود.
      </p>
    </>
  );
}
