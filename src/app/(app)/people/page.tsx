import Link from "next/link";
import { requireUser } from "@/lib/session";
import { db } from "@/lib/db";
import { PAGE_SUBTITLES, TEAM_VOCAB } from "@/lib/constants";
import { PageHeader } from "@/components/app/page-header";
import { normalizeProjectRole } from "@/lib/project-roles";
import {
  PeopleDirectory,
  type PersonMembership,
  type PeopleUserCard,
} from "@/components/app/people-directory";
import { faNum } from "@/lib/format";

export const dynamic = "force-dynamic";

/**
 * صفحهٔ «افراد و ساختار سازمانی» — همکاران، تیم‌های پروژه و دپارتمان‌ها (طرح 12-10-26 §8).
 * BDR-169-60: نام + سمت + دپارتمان برای هر فرد؛ دو بخش جدا برای
 * «دپارتمان‌های سازمانی» (ثابت) و «تیم‌های پروژه‌ای» (بر حسب پروژه).
 * حریم خصوصی: ایمیل و اطلاعات غیرضروری افراد نمایش داده نمی‌شود.
 */
export default async function PeoplePage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; team?: string; department?: string; role?: string }>;
}) {
  const user = await requireUser();
  const sp = await searchParams;
  const q = (sp.q ?? "").trim();
  const teamId = (sp.team ?? "").trim();
  const departmentId = (sp.department ?? "").trim();
  const roleFilter = (sp.role ?? "").trim();

  const team = teamId ? await db.team.findUnique({ where: { id: teamId } }) : null;

  const users = await db.user.findMany({
    where: {
      accountStatus: { in: ["ACTIVE", "SUSPENDED"] },
      ...(q
        ? {
            OR: [
              { name: { contains: q } },
              { displayName: { contains: q } },
              { username: { contains: q } },
              { jobTitle: { contains: q } },
            ],
          }
        : {}),
      ...(departmentId ? { departmentId } : {}),
    },
    select: {
      id: true,
      name: true,
      displayName: true,
      username: true,
      jobTitle: true,
      accountStatus: true,
      avatarFile: { select: { id: true, deletedAt: true } },
      department: { select: { id: true, name: true } },
      teamMemberships: {
        where: { team: { isActive: true } },
        select: { team: { select: { id: true, name: true } } },
      },
      _count: { select: { memberships: true } },
    },
    orderBy: { name: "asc" },
    take: 100,
  });

  const filtered = team
    ? users.filter(
        (u) =>
          u.department?.id === team.id ||
          u.teamMemberships.some((m) => m.team.id === team.id)
      )
    : users;

  // v1.6.7: نمایش پروژه‌ها و تیم هر شخص فقط در محدودهٔ پروژه‌هایی که بیننده عضو آن‌هاست.
  const viewerMemberships = await db.projectMember.findMany({
    where: { userId: user.id, isActive: true },
    select: { projectId: true, role: true },
  });
  const viewerRoleByProject = new Map(
    viewerMemberships.map((m) => [m.projectId, normalizeProjectRole(m.role)])
  );
  const visibleProjectIds = viewerMemberships.map((m) => m.projectId);

  const listedUserIds = filtered.map((u) => u.id);
  const memberRows = visibleProjectIds.length && listedUserIds.length
    ? await db.projectMember.findMany({
        where: { userId: { in: listedUserIds }, projectId: { in: visibleProjectIds } },
        select: {
          userId: true,
          projectId: true,
          role: true,
          isActive: true,
          team: { select: { name: true } },
          project: { select: { name: true, status: true } },
        },
      })
    : [];

  const membershipsByUser: Record<string, PersonMembership[]> = {};
  for (const row of memberRows) {
    const list = membershipsByUser[row.userId] ?? [];
    list.push({
      projectId: row.projectId,
      projectName: row.project.name,
      role: normalizeProjectRole(row.role),
      teamName: row.team?.name ?? null,
      isActive: row.isActive,
    });
    membershipsByUser[row.userId] = list;
  }

  let usersData: PeopleUserCard[] = filtered.map((u) => ({
    id: u.id,
    name: u.name,
    displayName: u.displayName,
    username: u.username,
    jobTitle: u.jobTitle,
    departmentName: u.department?.name ?? null,
    teamNames: u.teamMemberships.map((m) => m.team.name),
    activeProjectCount: (membershipsByUser[u.id] ?? []).filter(
      (m) => m.isActive && m.role !== "PENDING"
    ).length,
    avatarUrl:
      u.avatarFile && !u.avatarFile.deletedAt
        ? `/api/files/${u.avatarFile.id}`
        : undefined,
    suspended: u.accountStatus === "SUSPENDED",
  }));

  if (roleFilter) {
    usersData = usersData.filter((u) =>
      (membershipsByUser[u.id] ?? []).some((m) => m.role === roleFilter)
    );
  }

  // BDR-169-60 §4: دو زیربخش تیم — دپارتمان‌های سازمانی و تیم‌های پروژه‌ای
  const [allDepartments, projectTeamRows] = await Promise.all([
    db.team.findMany({
      where: { isActive: true },
      select: { id: true, name: true, _count: { select: { members: true } } },
      orderBy: { name: "asc" },
    }),
    visibleProjectIds.length
      ? db.projectTeam.findMany({
          where: { projectId: { in: visibleProjectIds }, isActive: true },
          select: {
            id: true,
            name: true,
            project: { select: { id: true, name: true } },
            _count: { select: { members: true } },
          },
          orderBy: { name: "asc" },
        })
      : Promise.resolve([]),
  ]);
  const projectTeamsByProject = new Map<string, { id: string; name: string; count: number }[]>();
  for (const t of projectTeamRows) {
    const list = projectTeamsByProject.get(t.project.id) ?? [];
    list.push({ id: t.id, name: t.name, count: t._count.members });
    projectTeamsByProject.set(t.project.id, list);
  }

  const canSeePerformance = [...viewerRoleByProject.values()].some(
    (role) => role === "PROJECT_MANAGER"
  );

  return (
    <>
      <PageHeader group="work" title="افراد و ساختار سازمانی" description={PAGE_SUBTITLES.people} />

      <form className="mb-4 flex flex-wrap items-center gap-2" action="/people">
        <input
          type="search"
          name="q"
          defaultValue={q}
          placeholder="جست‌وجوی نام، سمت یا نام کاربری…"
          aria-label="جست‌وجوی افراد"
          className="h-10 min-w-0 flex-1 rounded-lg border bg-card px-3 text-sm outline-none focus:ring-2 focus:ring-primary/30"
        />
        <select
          name="department"
          defaultValue={departmentId}
          aria-label="فیلتر دپارتمان"
          className="h-10 rounded-lg border bg-card px-3 text-sm"
        >
          <option value="">همهٔ دپارتمان‌ها</option>
          {allDepartments.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
        <select
          name="role"
          defaultValue={roleFilter}
          aria-label="فیلتر نقش پروژه‌ای"
          className="h-10 rounded-lg border bg-card px-3 text-sm"
        >
          <option value="">همهٔ نقش‌ها</option>
          <option value="PROJECT_MANAGER">مدیر پروژه</option>
          <option value="DEVELOPER">مجری</option>
          <option value="OBSERVER">ناظر</option>
        </select>
        <button
          type="submit"
          className="h-10 shrink-0 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground"
        >
          جست‌وجو
        </button>
      </form>

      <p className="mb-4 text-xs text-muted-foreground tabular-nums">
        {faNum(usersData.length)} نفر از {faNum(users.length)} نفر
      </p>

      {usersData.length === 0 ? (
        <p className="rounded-xl border bg-card p-6 text-sm text-muted-foreground">
          همکاری با این مشخصات یافت نشد.
        </p>
      ) : (
        <div className="space-y-8">
          <PeopleDirectory
            users={usersData}
            membershipsByUser={membershipsByUser}
            viewerId={user.id}
            canSeePerformance={canSeePerformance}
          />

          <section aria-labelledby="departments-heading" className="space-y-3">
            <h2 id="departments-heading" className="text-h2 font-semibold">
              دپارتمان‌های سازمانی
            </h2>
            <p className="text-xs leading-6 text-muted-foreground">
              دپارتمان سازمانی ثابت است و در همهٔ پروژه‌ها یکسان می‌ماند.
            </p>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {allDepartments.map((d) => (
                <Link
                  key={d.id}
                  href={`/people?department=${d.id}`}
                  className="rounded-xl border bg-card p-4 transition-colors hover:border-primary/30"
                >
                  <p className="text-sm font-semibold">{d.name}</p>
                  <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                    {faNum(d._count.members)} عضو
                  </p>
                </Link>
              ))}
            </div>
          </section>

          <section aria-labelledby="project-teams-heading" className="space-y-3">
            <h2 id="project-teams-heading" className="text-h2 font-semibold">
              تیم‌های پروژه‌ای
            </h2>
            <p className="text-xs leading-6 text-muted-foreground">
              تیم پروژه مخصوص همان پروژه است و دپارتمان سازمانی فرد را تغییر نمی‌دهد.
            </p>
            {projectTeamsByProject.size === 0 ? (
              <p className="rounded-xl border border-dashed bg-card/60 px-4 py-3 text-sm text-muted-foreground">
                در پروژه‌های شما تیم پروژه‌ای تعریف نشده است.
              </p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {Array.from(projectTeamsByProject.entries()).map(([projectId, teams]) => (
                  <div key={projectId} className="rounded-xl border bg-card p-4">
                    <Link
                      href={`/projects/${projectId}`}
                      className="text-sm font-semibold hover:text-primary hover:underline"
                    >
                      {projectTeamRows.find((t) => t.project.id === projectId)?.project.name}
                    </Link>
                    <ul className="mt-2 space-y-1.5">
                      {teams.map((t) => (
                        <li key={t.id} className="flex items-center justify-between gap-2 text-xs">
                          <span className="truncate">تیم پروژه: {t.name}</span>
                          <span className="shrink-0 text-muted-foreground tabular-nums">
                            {faNum(t.count)} عضو
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </section>

          <p className="text-xs leading-6 text-muted-foreground">{TEAM_VOCAB.hint}</p>
        </div>
      )}
    </>
  );
}
