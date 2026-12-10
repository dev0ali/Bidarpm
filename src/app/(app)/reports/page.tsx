import type { Metadata } from "next";
import Link from "next/link";
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Clock,
  Hourglass,
  Inbox,
  Tag,
} from "lucide-react";
import { requireUser } from "@/lib/session";
import { getUserProjectScopes } from "@/lib/access";
import { resolveTeamScopesBatch } from "@/lib/team-scope";
import { can } from "@/lib/project-roles";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/app/page-header";
import { EmptyState } from "@/components/app/empty-state";
import { PrintReportButton } from "@/components/app/print-report-button";
import { ProgressBar } from "@/components/app/progress-bar";
import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PROJECT_HEALTH, PROJECT_PHASE, PROJECT_STATUS, type ProjectHealthKey, type ProjectPhaseKey , PAGE_SUBTITLES} from "@/lib/constants";
import {
  computeProjectTaskProgress,
  isTaskCompleted,
  isTaskOpen,
  isTaskOverdue,
  normalizeTaskStatus,
} from "@/lib/dashboard-helpers";
import { faNum, formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "گزارش‌ها و تحلیل عملکرد" };

function formatMinutesFa(mins: number): string {
  if (!mins || mins <= 0) return "۰ دقیقه";
  const hours = Math.floor(mins / 60);
  const rem = mins % 60;
  if (hours === 0) return `${faNum(rem)} دقیقه`;
  if (rem === 0) return `${faNum(hours)} ساعت`;
  return `${faNum(hours)} ساعت و ${faNum(rem)} دقیقه`;
}

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ days?: string; project?: string }>;
}) {
  const user = await requireUser();
  const scopes = await getUserProjectScopes(user.id);
  const roleByProject = new Map(scopes.map((scope) => [scope.projectId, scope.role]));
  const sp = await searchParams;
  const days = sp.days === "30" ? 30 : 7;
  const projectFilter = sp.project?.trim() || "";
  const now = new Date();
  const since = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);

  const projects = scopes.length
    ? await db.project.findMany({
        where: {
          status: { not: "ARCHIVED" },
          id: { in: scopes.map((scope) => scope.projectId) },
        },
        orderBy: { updatedAt: "desc" },
        select: {
          id: true,
          name: true,
          status: true,
          phase: true,
          healthStatus: true,
          deadline: true,
          tasks: {
            select: {
              id: true,
              assigneeId: true,
              owningTeamId: true,
              status: true,
              type: true,
              parentTaskId: true,
              dueDate: true,
              isBlocked: true,
              timeSpentMinutes: true,
              timeVisibleClient: true,
              isPrivate: true,
              updatedAt: true,
            },
          },
          ideas: {
            select: { id: true, status: true, createdAt: true },
          },
          releases: {
            select: { id: true, version: true, status: true, publishedAt: true },
          },
          projectUpdates: {
            where: { isPublished: true },
            orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
            take: 1,
            select: { publishedAt: true, createdAt: true, summary: true },
          },
        },
      })
    : [];

  const scopedProjects = projectFilter
    ? projects.filter((p) => p.id === projectFilter)
    : projects;
  const teamScopes = new Map(
    (await resolveTeamScopesBatch(user.id, scopes.map((scope) => scope.projectId))).entries()
  );
  const visibleTasksFor = (project: (typeof scopedProjects)[number]) => {
    const teamScope = teamScopes.get(project.id);
    return project.tasks.filter(
      (task) =>
        (can(roleByProject.get(project.id) ?? "PENDING", "viewPrivate") || !task.isPrivate) &&
        (task.assigneeId === user.id ||
          !teamScope ||
          teamScope.mode === "ALL" ||
          !task.owningTeamId ||
          teamScope.teamIds.includes(task.owningTeamId))
    );
  };

  const allTopTasks = scopedProjects.flatMap((p) =>
    visibleTasksFor(p).filter((t) => t.type !== "EPIC" && t.type !== "SUBTASK" && !t.parentTaskId)
  );
  const allTasksForTime = scopedProjects.flatMap((p) =>
    visibleTasksFor(p).filter(
      (task) =>
        can(roleByProject.get(p.id) ?? "PENDING", "viewPrivate") ||
        task.timeVisibleClient
    )
  );

  const completedInWindow = allTopTasks.filter(
    (t) => isTaskCompleted(t.status) && t.updatedAt >= since
  ).length;
  const overdueCount = allTopTasks.filter(
    (t) => t.dueDate && isTaskOverdue(t.dueDate, t.status, now)
  ).length;
  const reviewCount = allTopTasks.filter((t) => {
    const st = normalizeTaskStatus(t.status);
    return st === "IN_REVIEW" || st === "AWAITING_SUPERVISOR_APPROVAL";
  }).length;
  const blockedCount = allTopTasks.filter(
    (t) => t.isBlocked && isTaskOpen(t.status)
  ).length;
  const totalTimeMinutes = allTasksForTime.reduce((sum, t) => sum + (t.timeSpentMinutes || 0), 0);

  const openRequestsCount = scopedProjects.reduce(
    (sum, p) =>
      sum + p.ideas.filter((i) => ["NEW", "REVIEWING", "NEEDS_INFO"].includes(i.status)).length,
    0
  );
  const publishedReleasesInWindow = scopedProjects.reduce(
    (sum, p) =>
      sum +
      p.releases.filter(
        (r) => r.status === "PUBLISHED" && r.publishedAt && r.publishedAt >= since
      ).length,
    0
  );

  function buildHref(nextDays: number, nextProject: string) {
    const q = new URLSearchParams();
    q.set("days", String(nextDays));
    if (nextProject) q.set("project", nextProject);
    return `/reports?${q.toString()}`;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        scope="تحلیل کلان · پروژه‌های من"
        title="گزارش‌های مدیریتی و تحلیل عملکرد"
        description={PAGE_SUBTITLES.reports}
        actions={<PrintReportButton />}
      />

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/90 bg-card p-3.5 shadow-[0_1px_2px_rgba(48,20,56,0.04)] print:hidden">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-muted-foreground">بازه زمانی:</span>
          <Button asChild size="sm" variant={days === 7 ? "default" : "outline"}>
            <Link href={buildHref(7, projectFilter)}>۷ روز اخیر</Link>
          </Button>
          <Button asChild size="sm" variant={days === 30 ? "default" : "outline"}>
            <Link href={buildHref(30, projectFilter)}>۳۰ روز اخیر</Link>
          </Button>
        </div>

        {projects.length > 1 && (
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-muted-foreground">پروژه:</span>
            <Link
              href={buildHref(days, "")}
              className={cn(
                "rounded-xl border px-3 py-1.5 transition-colors",
                !projectFilter
                  ? "border-primary bg-brand-soft font-semibold text-primary"
                  : "bg-card hover:bg-muted"
              )}
            >
              همه ({faNum(projects.length)})
            </Link>
            {projects.map((p) => (
              <Link
                key={p.id}
                href={buildHref(days, p.id)}
                className={cn(
                  "rounded-xl border px-3 py-1.5 transition-colors",
                  projectFilter === p.id
                    ? "border-primary bg-brand-soft font-semibold text-primary"
                    : "bg-card hover:bg-muted"
                )}
              >
                {p.name}
              </Link>
            ))}
          </div>
        )}
      </div>

      {projects.length === 0 ? (
        <EmptyState
          title="پروژه فعالی برای گزارش‌گیری نیست"
          description="پس از عضویت در پروژه و ثبت وظایف، آمار پیشرفت و گزارش‌های تحلیلی اینجا نمایش داده می‌شوند."
        />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            <ReportKpi
              icon={<CheckCircle2 className="h-4 w-4 text-emerald-600" />}
              label={`تکمیل‌شده (${faNum(days)} روز)`}
              value={faNum(completedInWindow)}
            />
            <ReportKpi
              icon={<AlertTriangle className="h-4 w-4 text-rose-600" />}
              label="وظایف عقب‌افتاده"
              value={faNum(overdueCount)}
              danger={overdueCount > 0}
            />
            <ReportKpi
              icon={<Hourglass className="h-4 w-4 text-amber-600" />}
              label="در حال بررسی"
              value={faNum(reviewCount)}
            />
            <ReportKpi
              icon={<Ban className="h-4 w-4 text-rose-600" />}
              label="وظایف مسدود"
              value={faNum(blockedCount)}
              danger={blockedCount > 0}
            />
            <ReportKpi
              icon={<Inbox className="h-4 w-4 text-primary" />}
              label="درخواست باز"
              value={faNum(openRequestsCount)}
            />
            <ReportKpi
              icon={<Tag className="h-4 w-4 text-sky-600" />}
              label={`نسخه منتشرشده (${faNum(days)} روز)`}
              value={faNum(publishedReleasesInWindow)}
            />
          </div>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center justify-between text-base">
                <span className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-primary" />
                  زمان ثبت‌شده روی وظایف
                </span>
                <span className="text-sm font-semibold tabular-nums text-primary">
                  {formatMinutesFa(totalTimeMinutes)}
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              مجموع زمان ثبت‌شده در وظایف پروژه‌های انتخاب‌شده.
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">وضعیت تفکیکی پروژه‌ها</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {scopedProjects.map((p) => {
                const visibleTasks = visibleTasksFor(p);
                const canSeePrivate = can(roleByProject.get(p.id) ?? "PENDING", "viewPrivate");
                const prog = computeProjectTaskProgress(visibleTasks);
                const pct =
                  prog.active === 0 ? 0 : Math.round((prog.done / prog.active) * 100);
                const statusMeta =
                  PROJECT_STATUS[p.status as keyof typeof PROJECT_STATUS] ?? PROJECT_STATUS.ACTIVE;
                const phaseMeta =
                  PROJECT_PHASE[(p.phase as ProjectPhaseKey) || "PLANNING"] ?? PROJECT_PHASE.PLANNING;
                const healthMeta =
                  PROJECT_HEALTH[(p.healthStatus as ProjectHealthKey) || "ON_TRACK"] ??
                  PROJECT_HEALTH.ON_TRACK;
                const top = visibleTasks.filter(
                  (t) => t.type !== "EPIC" && t.type !== "SUBTASK" && !t.parentTaskId
                );
                const pOverdue = top.filter(
                  (t) => t.dueDate && isTaskOverdue(t.dueDate, t.status, now)
                ).length;
                const pBlocked = top.filter(
                  (t) => t.isBlocked && isTaskOpen(t.status)
                ).length;
                const pMinutes = visibleTasks
                  .filter((task) => canSeePrivate || task.timeVisibleClient)
                  .reduce((s, t) => s + (t.timeSpentMinutes || 0), 0);
                const lastUpdate = p.projectUpdates[0];

                return (
                  <div key={p.id} className="space-y-3 rounded-2xl bg-muted/30 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/projects/${p.id}`}
                          className="text-base font-bold text-foreground hover:text-primary hover:underline"
                        >
                          {p.name}
                        </Link>
                        <StatusBadge label={statusMeta.label} color={statusMeta.color} />
                        <StatusBadge label={`فاز: ${phaseMeta.label}`} color={phaseMeta.color} />
                        <span
                          className={cn(
                            "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold",
                            healthMeta.color
                          )}
                        >
                          {healthMeta.label}
                        </span>
                      </div>
                      <span className="text-xs text-muted-foreground tabular-nums">
                        موعد: {formatDate(p.deadline)}
                      </span>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-muted-foreground">پیشرفت وظایف فعال</span>
                        <span className="font-medium tabular-nums">
                          {prog.active === 0
                            ? "بدون وظیفه فعال"
                            : `${faNum(prog.done)} از ${faNum(prog.active)} (${faNum(pct)}٪)`}
                        </span>
                      </div>
                      <ProgressBar value={pct} />
                    </div>

                    <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground tabular-nums">
                      <span>عقب‌افتاده: {faNum(pOverdue)}</span>
                      <span>مسدود: {faNum(pBlocked)}</span>
                      <span>زمان ثبت‌شده: {formatMinutesFa(pMinutes)}</span>
                      <span>
                        آخرین گزارش:{" "}
                        {lastUpdate
                          ? formatDate(lastUpdate.publishedAt ?? lastUpdate.createdAt)
                          : "ثبت نشده"}
                      </span>
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}

function ReportKpi({
  icon,
  label,
  value,
  danger = false,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  danger?: boolean;
}) {
  return (
    <Card className={cn("py-0", danger && "border-rose-200 bg-rose-50/40")}>
      <CardContent className="p-4">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-muted-foreground">{label}</span>
          {icon}
        </div>
        <p className="mt-2 text-2xl font-bold tabular-nums text-foreground">{value}</p>
      </CardContent>
    </Card>
  );
}
