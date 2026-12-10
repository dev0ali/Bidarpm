import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ProgressRing } from "@/components/app/progress-ring";
import { StatusBadge } from "@/components/app/status-badge";
import { PROJECT_PHASE, PROJECT_STATUS, type ProjectPhaseKey, type ProjectStatusKey } from "@/lib/constants";
import { daysUntil, faNum, formatDate, formatRelative } from "@/lib/format";
import { projectRoleColor, projectRoleLabel } from "@/lib/project-roles";
import type { ProjectHealthStatus } from "@/lib/dashboard-helpers";
import { cn } from "@/lib/utils";

export type ProjectSummaryCardProps = {
  id: string;
  name: string;
  description: string | null;
  status: string;
  phase?: string;
  myRole?: string;
  myTeamName?: string | null;
  health?: {
    status: ProjectHealthStatus;
    label: string;
    reason: string;
    tone: "ok" | "warn" | "danger" | "muted";
    source?: "MANAGER" | "SYSTEM";
  };
  deadline: Date | null;
  clientName: string | null;
  lastActivityTitle: string | null;
  lastActivityAt: Date | null;
  done: number;
  active: number;
  openTasks?: number;
  inProgressTasks?: number;
  pendingReviews?: number;
  overdueImportant?: number;
  managerName?: string | null;
  nearestMilestone?: { title: string; dueDate: Date } | null;
};

export function ProjectSummaryCard({ project }: { project: ProjectSummaryCardProps }) {
  const statusMeta =
    PROJECT_STATUS[(project.status as ProjectStatusKey) in PROJECT_STATUS ? (project.status as ProjectStatusKey) : "ACTIVE"];
  const phaseMeta =
    PROJECT_PHASE[(project.phase as ProjectPhaseKey) in PROJECT_PHASE ? (project.phase as ProjectPhaseKey) : "PLANNING"];

  const percent = project.active > 0 ? Math.round((project.done / project.active) * 100) : null;
  const openTasks = Math.max(0, project.active - project.done);
  const daysLeft = daysUntil(project.deadline);

  return (
    <Card className="gap-0 overflow-hidden rounded-2xl py-0 transition-shadow hover:shadow-md">
      <CardContent className="p-5">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 flex-1 space-y-3.5">
            <div className="min-w-0 space-y-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <Link
                  href={`/projects/${project.id}`}
                  className="truncate text-lg font-extrabold text-foreground hover:text-primary hover:underline"
                >
                  {project.name}
                </Link>
                <StatusBadge label={statusMeta.label} color={statusMeta.color} />
                <StatusBadge label={`فاز: ${phaseMeta.label}`} color={phaseMeta.color} />
                {project.myRole && (
                  <StatusBadge
                    label={projectRoleLabel(project.myRole)}
                    color={projectRoleColor(project.myRole)}
                  />
                )}
                {project.myTeamName ? (
                  <StatusBadge
                    label={project.myTeamName}
                    color="bg-violet-50 text-violet-700 border-violet-200"
                  />
                ) : project.myRole === "EXECUTOR" ? (
                  <StatusBadge
                    label="تیم شما تعیین نشده"
                    color="bg-amber-50 text-amber-800 border-amber-200"
                  />
                ) : null}
              </div>

              {project.health && (
                <p
                  className={cn(
                    "text-xs font-medium",
                    project.health.tone === "danger"
                      ? "text-rose-700"
                      : project.health.tone === "warn"
                        ? "text-amber-700"
                        : project.health.tone === "muted"
                          ? "text-muted-foreground"
                          : "text-emerald-700"
                  )}
                >
                  سلامت: {project.health.label}
                  {project.health.reason ? (
                    <span className="font-normal text-muted-foreground">
                      {" — "}
                      {project.health.reason}
                    </span>
                  ) : null}
                  <span className="mr-1 rounded border border-border/70 bg-card px-1 py-0.5 text-xs font-normal text-muted-foreground">
                    {project.health.source === "MANAGER" ? "ثبت مدیر" : "محاسبهٔ سامانه"}
                  </span>
                </p>
              )}

              {project.description && (
                <p className="line-clamp-2 text-sm leading-6 text-muted-foreground">
                  {project.description}
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div className="rounded-xl bg-muted/45 p-3">
                <p className="text-xs text-muted-foreground">وظیفه تمام‌شده</p>
                <p className="mt-1 text-base font-bold text-foreground tabular-nums">
                  {faNum(project.done)}/{faNum(project.active)}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">از وظایف فعال</p>
              </div>
              <div className="rounded-xl bg-muted/45 p-3">
                <p className="text-xs text-muted-foreground">وظیفه باز</p>
                <p className="mt-1 text-base font-bold text-foreground tabular-nums">
                  {faNum(project.openTasks ?? Math.max(0, project.active - project.done))}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">در انتظار انجام</p>
              </div>
              <div className="rounded-xl bg-muted/45 p-3">
                <p className="text-xs text-muted-foreground">در حال انجام</p>
                <p className="mt-1 text-base font-bold text-foreground tabular-nums">
                  {faNum(project.inProgressTasks ?? 0)}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">در حال اجرا</p>
              </div>
              <div className="rounded-xl bg-muted/45 p-3">
                <p className="text-xs text-muted-foreground">منتظر بررسی</p>
                <p className="mt-1 text-base font-bold text-foreground tabular-nums">
                  {faNum(project.pendingReviews ?? 0)}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">در صف ناظر</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-xl border border-border/60 bg-card/70 px-3 py-2 text-xs text-muted-foreground">
              <span>
                <span className="font-medium text-foreground/80">مدیر پروژه:</span>{" "}
                {project.managerName ?? "تعیین‌نشده"}
              </span>
              <span className="tabular-nums">
                <span className="font-medium text-foreground/80">تا موعد تحویل:</span>{" "}
                {daysLeft !== null ? `${faNum(daysLeft)} روز` : "—"}
                {project.deadline ? ` (${formatDate(project.deadline)})` : ""}
              </span>
              {project.nearestMilestone && (
                <span className="tabular-nums">
                  <span className="font-medium text-foreground/80">نزدیک‌ترین نقطه عطف:</span>{" "}
                  {project.nearestMilestone.title} ({formatDate(project.nearestMilestone.dueDate)})
                </span>
              )}
              {(project.overdueImportant ?? 0) > 0 && (
                <span className="font-semibold text-rose-700 tabular-nums">
                  {faNum(project.overdueImportant ?? 0)} وظیفه مهم عقب‌افتاده
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <Button asChild size="sm" className="rounded-xl font-semibold">
                <Link href={`/projects/${project.id}`}>
                  ورود به پروژه
                  <ArrowLeft className="mr-1 h-3.5 w-3.5" />
                </Link>
              </Button>
              {project.lastActivityTitle && project.lastActivityAt ? (
                <p className="text-xs text-muted-foreground truncate max-w-xs sm:max-w-sm">
                  <span className="font-medium text-foreground/75">آخرین تغییر:</span>{" "}
                  {project.lastActivityTitle} · {formatRelative(project.lastActivityAt)}
                </p>
              ) : null}
            </div>
          </div>

          <div className="flex shrink-0 flex-col items-center justify-center gap-1.5 rounded-2xl bg-brand-soft/45 px-4 py-3 sm:px-6">
            <ProgressRing
              percent={percent}
              size={116}
              centerLabel={percent === null ? "—" : `${faNum(percent)}٪`}
              centerSublabel={percent === null ? "اطلاعات کافی نیست" : "پیشرفت"}
            />
            <p className="max-w-[130px] text-center text-xs leading-4 text-muted-foreground">
              تعریف: وظایف اجرایی تکمیل‌شده ÷ وارد برنامه (بدون بک‌لاگ، لغوشده و زیروظیفه)
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
