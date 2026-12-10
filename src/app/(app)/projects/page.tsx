import type { Metadata } from "next";
import Link from "next/link";
import { Plus, Search } from "lucide-react";
import { requireUser } from "@/lib/session";
import { db } from "@/lib/db";
import { can } from "@/lib/project-roles";
import { getUserProjectScopes } from "@/lib/access";
import { allowMemberProjectCreation } from "@/lib/settings";
import { PageHeader } from "@/components/app/page-header";
import { ProjectCard } from "@/components/app/project-card";
import { EmptyState } from "@/components/app/empty-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CANONICAL_PROJECT_STATUS_KEYS, PROJECT_STATUS, PROJECTS_EMPTY_MEMBER, PAGE_SUBTITLES } from "@/lib/constants";
import { computeProjectHealth, computeProjectTaskProgress } from "@/lib/dashboard-helpers";
import { faNum } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "پروژه‌ها" };

const STATUS_FILTERS = [
  { key: "ALL", label: "همهٔ فعال‌ها" },
  ...CANONICAL_PROJECT_STATUS_KEYS.map((key) => ({
    key,
    label: PROJECT_STATUS[key].label,
  })),
] as const;

const SORT_OPTIONS = [
  { key: "updated", label: "آخرین به‌روزرسانی" },
  { key: "deadline", label: "نزدیک‌ترین موعد" },
  { key: "name", label: "نام پروژه" },
] as const;

export default async function ProjectsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; q?: string; sort?: string; health?: string }>;
}) {
  const user = await requireUser();
  const [scopes, canCreateProjects] = await Promise.all([
    getUserProjectScopes(user.id, { includeArchived: true }),
    user.globalRole === "SITE_ADMIN" ? Promise.resolve(true) : allowMemberProjectCreation(),
  ]);

  // دسترسی بر اساس عضویت فعال در پروژه (شامل مدیر پروژه، مجری و ناظر)
  const roleByProject = new Map(scopes.map((s) => [s.projectId, s.role]));
  const scopedProjectIds = scopes.map((scope) => scope.projectId);
  const taskScopeFilters = scopes.map((scope) => {
    const base = can(scope.role, "viewPrivate")
      ? { projectId: scope.projectId }
      : { projectId: scope.projectId, isPrivate: false };
    const teamFilter =
      scope.teamScope.mode === "ALL"
        ? {}
        : { owningTeamId: { in: scope.teamScope.teamIds.length ? scope.teamScope.teamIds : ["__none__"] } };
    return Object.keys(teamFilter).length ? { AND: [base, teamFilter] } : base;
  });

  const sp = await searchParams;
  const activeFilter = STATUS_FILTERS.some((f) => f.key === sp.status)
    ? (sp.status as string)
    : "ALL";
  const activeSort = SORT_OPTIONS.some((s) => s.key === sp.sort)
    ? (sp.sort as "updated" | "deadline" | "name")
    : "updated";
  const query = (sp.q || "").trim();
  const healthFilter = sp.health === "ATTENTION" ? "ATTENTION" : "ALL";

  const whereStatus =
    activeFilter === "ALL" ? { not: "ARCHIVED" } : activeFilter;

  const projectsRaw = scopedProjectIds.length
    ? await db.project.findMany({
        where: {
          id: { in: scopedProjectIds },
          status: whereStatus,
          ...(query
            ? {
                OR: [
                  { name: { contains: query } },
                  { description: { contains: query } },
                  { clientName: { contains: query } },
                ],
              }
            : {}),
        },
        include: {
          members: {
            where: { isActive: true },
            select: { role: true, user: { select: { id: true, name: true } } },
          },
          activities: {
            where: { isPrivate: false },
            orderBy: { createdAt: "desc" },
            take: 1,
            select: { title: true, createdAt: true },
          },
        },
        orderBy:
          activeSort === "name"
            ? { name: "asc" }
            : { updatedAt: "desc" },
      })
    : [];

  const projects =
    activeSort === "deadline"
      ? [...projectsRaw].sort((a, b) => {
          const da = a.deadline ? a.deadline.getTime() : Number.MAX_SAFE_INTEGER;
          const dbTime = b.deadline ? b.deadline.getTime() : Number.MAX_SAFE_INTEGER;
          if (da !== dbTime) return da - dbTime;
          return b.updatedAt.getTime() - a.updatedAt.getTime();
        })
      : projectsRaw;

  const projectIds = projects.map((p) => p.id);
  const [tasks, blockerLogs] = projectIds.length
    ? await Promise.all([
        db.task.findMany({
          where: { OR: taskScopeFilters },
          select: {
            projectId: true,
            status: true,
            type: true,
            parentTaskId: true,
            dueDate: true,
            isPrivate: true,
            isBlocked: true,
          },
        }),
        db.dailyLog.findMany({
          where: {
            projectId: { in: projectIds },
            blockerText: { not: "" },
            isPublished: true,
          },
          select: { projectId: true, blockerText: true },
        }),
      ])
    : [[], []];

  const tasksByProject = new Map<string, (typeof tasks)[number][]>();
  for (const t of tasks) {
    const list = tasksByProject.get(t.projectId) ?? [];
    list.push(t);
    tasksByProject.set(t.projectId, list);
  }

  const progressMap = new Map<string, { done: number; active: number }>();
  for (const pid of projectIds) {
    const role = roleByProject.get(pid);
    progressMap.set(
      pid,
      computeProjectTaskProgress(tasksByProject.get(pid) ?? [], {
        forClient: !can(role, "viewPrivate"),
      })
    );
  }

  const blockerMap = new Map<string, number>();
  for (const b of blockerLogs) {
    if (b.blockerText.trim()) {
      blockerMap.set(b.projectId, (blockerMap.get(b.projectId) ?? 0) + 1);
    }
  }

  const buildHref = (next: { status?: string; q?: string; sort?: string; health?: string }) => {
    const params = new URLSearchParams();
    const st = next.status ?? activeFilter;
    const qv = next.q ?? query;
    const sv = next.sort ?? activeSort;
    const hv = next.health ?? healthFilter;
    if (st !== "ALL") params.set("status", st);
    if (qv) params.set("q", qv);
    if (sv !== "updated") params.set("sort", sv);
    if (hv !== "ALL") params.set("health", hv);
    const qs = params.toString();
    return qs ? `/projects?${qs}` : "/projects";
  };

  const now = new Date();

  const healthMap = new Map<string, ReturnType<typeof computeProjectHealth>>();
  for (const p of projectsRaw) {
    healthMap.set(
      p.id,
      computeProjectHealth({
        status: p.status,
        deadline: p.deadline,
        tasks: tasksByProject.get(p.id) ?? [],
        openBlockerCount: blockerMap.get(p.id) ?? 0,
        now,
      })
    );
  }

  const visibleProjects =
    healthFilter === "ALL"
      ? projects
      : projects.filter((p) => {
          const h = healthMap.get(p.id);
          return h?.status === "ATTENTION" || h?.status === "OVERDUE";
        });

  return (
    <div>
      <PageHeader
        scope="فضای کاری بیدار"
        title="پروژه‌های من"
        description={PAGE_SUBTITLES.projects}
        actions={
          canCreateProjects ? (
            <Button asChild>
              <Link href="/projects/new">
                <Plus className="ml-1 h-4 w-4" />
                پروژه جدید
              </Link>
            </Button>
          ) : undefined
        }
      />

      <div className="mb-6 space-y-3 rounded-2xl border border-border/90 bg-card p-4 shadow-[0_1px_2px_rgba(48,20,56,0.04)]">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-1.5" role="navigation" aria-label="فیلتر وضعیت پروژه">
            {STATUS_FILTERS.map((f) => {
              const selected = activeFilter === f.key;
              return (
                <Link
                  key={f.key}
                  href={buildHref({ status: f.key })}
                  className={cn(
                    "rounded-xl px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0",
                    selected
                      ? "bg-primary text-primary-foreground shadow-xs"
                      : "bg-muted/70 text-muted-foreground hover:bg-muted hover:text-foreground"
                  )}
                >
                  {f.label}
                </Link>
              );
            })}
            <Link
              href={buildHref({ health: healthFilter === "ATTENTION" ? "ALL" : "ATTENTION" })}
              className={cn(
                "rounded-xl px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 border",
                healthFilter === "ATTENTION"
                  ? "border-rose-300 bg-rose-50 font-semibold text-rose-700"
                  : "border-border/70 bg-card text-muted-foreground hover:bg-muted hover:text-foreground"
              )}
            >
              نیازمند توجه
            </Link>
          </div>

          <form method="get" action="/projects" className="flex items-center gap-2">
            {activeFilter !== "ALL" && (
              <input type="hidden" name="status" value={activeFilter} />
            )}
            {activeSort !== "updated" && (
              <input type="hidden" name="sort" value={activeSort} />
            )}
            {healthFilter !== "ALL" && (
              <input type="hidden" name="health" value={healthFilter} />
            )}
            <div className="relative flex-1 sm:w-64">
              <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                name="q"
                defaultValue={query}
                placeholder="جست‌وجوی نام پروژه..."
                className="pr-9"
                aria-label="جست‌وجو در پروژه‌ها"
              />
            </div>
            <Button type="submit" variant="outline" size="sm" className="shrink-0">
              جست‌وجو
            </Button>
          </form>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3">
          <p className="text-xs text-muted-foreground tabular-nums">
            {faNum(visibleProjects.length)} پروژه نمایش داده می‌شود
          </p>

          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-muted-foreground">مرتب‌سازی:</span>
            {SORT_OPTIONS.map((opt) => {
              const selected = activeSort === opt.key;
              return (
                <Link
                  key={opt.key}
                  href={buildHref({ sort: opt.key })}
                  className={cn(
                    "rounded-lg px-2.5 py-1 transition-colors whitespace-nowrap shrink-0",
                    selected
                      ? "bg-brand-soft font-semibold text-primary"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  )}
                >
                  {opt.label}
                </Link>
              );
            })}
          </div>
        </div>
      </div>

      {visibleProjects.length === 0 ? (
        <EmptyState
          title={query || activeFilter !== "ALL" || healthFilter !== "ALL" ? "پروژه‌ای با این فیلتر یافت نشد" : PROJECTS_EMPTY_MEMBER}
          description={
            query || activeFilter !== "ALL" || healthFilter !== "ALL"
              ? "عبارت جست‌وجو یا فیلتر وضعیت را تغییر دهید تا پروژه‌های دیگر نمایش داده شوند."
              : canCreateProjects
                ? "اولین پروژه را بسازید، وظایف را ثبت کنید و اعضای سازمان را اضافه کنید."
                : "وقتی مدیر پروژه یا مدیر سامانه شما را به پروژه‌ای اضافه کند، اینجا نمایش داده می‌شود."
          }
          action={
            query || activeFilter !== "ALL" || healthFilter !== "ALL" ? (
              <Button asChild variant="outline">
                <Link href="/projects">نمایش همهٔ پروژه‌ها</Link>
              </Button>
            ) : canCreateProjects ? (
              <Button asChild>
                <Link href="/projects/new">
                  <Plus className="ml-1 h-4 w-4" />
                  ساخت اولین پروژه
                </Link>
              </Button>
            ) : undefined
          }
        />
      ) : (
        /* BDR-169-43 §4: گرید سه‌ستونی دسکتاپ، یک‌ستونی موبایل */
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {visibleProjects.map((p) => {
            const health = computeProjectHealth({
              status: p.status,
              deadline: p.deadline,
              tasks: tasksByProject.get(p.id) ?? [],
              openBlockerCount: blockerMap.get(p.id) ?? 0,
              now,
            });
            return (
              <ProjectCard
                key={p.id}
                project={{
                  id: p.id,
                  name: p.name,
                  description: p.description,
                  status: p.status,
                  phase: p.phase,
                  healthStatus: p.healthStatus,
                  myRole: roleByProject.get(p.id),
                  color: p.color,
                  deadline: p.deadline,
                  updatedAt: p.updatedAt,
                  clientName: p.clientName,
                  members: p.members,
                  lastActivityTitle: p.activities[0]?.title ?? null,
                  lastActivityAt: p.activities[0]?.createdAt ?? null,
                  health,
                }}
                done={progressMap.get(p.id)?.done ?? 0}
                active={progressMap.get(p.id)?.active ?? 0}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
