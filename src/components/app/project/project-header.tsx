import Link from "next/link";
import { Flag, MessageCircle, NotebookPen, Plus } from "lucide-react";
import { ProjectStatusBadge } from "@/components/app/status-badge";
import { UserAvatar } from "@/components/app/user-avatar";
import { ProjectHealthControl } from "@/components/app/project/project-health-control";
import { ProjectHeaderMoreMenu } from "@/components/app/project/project-header-actions";
import { ProgressBar } from "@/components/app/progress-bar";
import { Button } from "@/components/ui/button";
import { PROJECT_PHASE, PROJECT_STATUS, type ProjectPhaseKey } from "@/lib/constants";
import { calcProgress } from "@/lib/constants";
import { normalizeProjectRole } from "@/lib/project-roles";
import { faNum } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * BDR-169-42: سربرگ سه‌شاخصی پروژه — بالای تب‌ها و در همهٔ تب‌ها ثابت است.
 * سه شاخص: پیشرفت (تعریف واحد ۱.۶.۸)، مدیر پروژه و وضعیت و فاز؛
 * خانهٔ چهارم «N وظیفهٔ باز» فقط دسکتاپ. نوار توقف BDR-169-28 زیر همین ردیف می‌آید.
 * ارتفاع مجموع سربرگ + نوار زمینه در ۱۳۶۶px حداکثر ۲۲۰ پیکسل است.
 */
export function ProjectHeader({
  project,
  done,
  active,
  suggestedHealth,
  currentUserId,
  canManageTasks = true,
  canPublishReports = true,
  canEditHealth = true,
}: {
  project: {
    id: string;
    name: string;
    status: string;
    phase?: string;
    healthStatus?: string;
    healthNote?: string;
    color: string;
    goal: string;
    description: string;
    clientName: string | null;
    deadline: Date | null;
    riskNote: string;
    members: { role?: string; userId?: string; user: { name: string; avatarUrl?: string | null } }[];
  };
  done: number;
  active: number;
  suggestedHealth?: { label: string; reason: string; tone: "ok" | "warn" | "danger" };
  currentUserId: string;
  canManageTasks?: boolean;
  canPublishReports?: boolean;
  canEditHealth?: boolean;
}) {
  const progress = calcProgress({ done, active });
  const status = PROJECT_STATUS[project.status as keyof typeof PROJECT_STATUS] ?? PROJECT_STATUS.ACTIVE;
  const phase = PROJECT_PHASE[(project.phase as ProjectPhaseKey) || "PLANNING"] ?? PROJECT_PHASE.PLANNING;
  const managerMember =
    project.members.find((m) => normalizeProjectRole(m.role) === "PROJECT_MANAGER") ??
    project.members.find((m) => normalizeProjectRole(m.role) === "OBSERVER");
  const managerName = managerMember?.user.name ?? project.clientName ?? "تعیین‌نشده";
  const managerUserId = managerMember?.userId ?? null;
  const oneLiner = project.goal?.trim() || project.description?.trim() || "";
  const openCount = Math.max(0, active - done);
  const canMessageManager = Boolean(managerUserId) && managerUserId !== currentUserId;

  return (
    <section className="mb-4 space-y-3">
      {/* BDR-169-61 §3: مسیر «همهٔ پروژه‌ها / نام پروژه» بالای سربرگ */}
      <nav aria-label="مسیر صفحه" className="flex items-center gap-1 text-xs text-muted-foreground">
        <Link href="/projects" className="rounded hover:text-foreground hover:underline">
          همهٔ پروژه‌ها
        </Link>
        <span aria-hidden="true">/</span>
        <span className="max-w-[16rem] truncate font-medium text-foreground" aria-current="page">
          {project.name}
        </span>
      </nav>

      {/* ردیف عنوان + اقدام‌ها */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="inline-block h-3 w-3 shrink-0 rounded-full"
              style={{ backgroundColor: project.color }}
            />
            <h1 className="truncate text-xl font-extrabold tracking-tight text-foreground md:text-2xl">
              {project.name}
            </h1>
          </div>
          {oneLiner && (
            <p className="mt-1 line-clamp-1 max-w-[60ch] text-sm text-muted-foreground" title={oneLiner}>
              {oneLiner}
            </p>
          )}
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {canManageTasks && (
            <Button asChild size="sm" className="whitespace-nowrap bg-brand-gold font-bold text-[#3a2604] hover:bg-brand-gold/90 hover:text-[#3a2604]">
              <Link href="?tab=tasks&new=1">
                <Plus className="ml-1 h-4 w-4" />
                ثبت وظیفه
              </Link>
            </Button>
          )}
          {canPublishReports && (
            <Button asChild size="sm" variant="outline" className="whitespace-nowrap">
              <Link href="?tab=logs">
                <NotebookPen className="ml-1 h-4 w-4" />
                ثبت گزارش
              </Link>
            </Button>
          )}
          <ProjectHeaderMoreMenu projectId={project.id} />
        </div>
      </div>

      {/* BDR-169-42 §1: ردیف سه‌شاخصی ثابت در همهٔ تب‌ها */}
      <div className="grid grid-cols-1 gap-x-6 gap-y-3 border-y border-border/70 py-3 md:grid-cols-3 md:items-center xl:grid-cols-4">
        {/* پیشرفت پروژه — تعریف واحد ۱.۶.۸ با Tooltip */}
        <div className="min-w-0" title="تعریف ۱.۶.۸: نسبت وظایف تکمیل‌شده به همهٔ وظایف فعال پروژه (بدون بک‌لاگ و زیروظیفه‌های خصوصیِ خارج از دسترس).">
          <p className="text-xs font-medium text-muted-foreground">پیشرفت پروژه</p>
          <div className="mt-1 flex items-center gap-2">
            <span className="text-lg font-extrabold text-foreground tabular-nums">
              {progress === null ? "در انتظار برنامه‌ریزی" : `${faNum(progress)}٪`}
            </span>
            {progress !== null && <ProgressBar value={progress} className="h-1.5 max-w-[160px]" />}
          </div>
        </div>

        {/* مدیر پروژه — آواتار ۲۴ + نام + دکمهٔ پیام (فقط اگر مدیرِ خودِ کاربر نیست) */}
        <div className="min-w-0">
          <p className="text-xs font-medium text-muted-foreground">مدیر پروژه</p>
          <div className="mt-1 flex min-w-0 items-center gap-2">
            <UserAvatar
              id={managerUserId ?? undefined}
              name={managerName}
              imageUrl={managerMember?.user.avatarUrl}
              size="sm"
            />
            <span className="truncate text-sm font-semibold text-foreground">{managerName}</span>
            {canMessageManager && (
              <Button asChild variant="ghost" size="sm" className="h-9 gap-1 px-2 text-xs">
                <Link href={`/messages?with=${managerUserId}`} aria-label={`پیام به ${managerName}`}>
                  <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  پیام
                </Link>
              </Button>
            )}
          </div>
        </div>

        {/* وضعیت و فاز */}
        <div className="min-w-0">
          <p className="text-xs font-medium text-muted-foreground">وضعیت و فاز</p>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            <ProjectStatusBadge status={project.status as keyof typeof PROJECT_STATUS} />
            <span aria-hidden="true" className="text-xs text-muted-foreground">·</span>
            <span className="text-sm font-medium text-foreground">{phase.label}</span>
            {canEditHealth && (
              <ProjectHealthControl
                projectId={project.id}
                healthStatus={project.healthStatus || "ON_TRACK"}
                healthNote={project.healthNote || ""}
                suggestedHealth={suggestedHealth}
              />
            )}
          </div>
        </div>

        {/* خانهٔ چهارم فقط دسکتاپ: N وظیفهٔ باز با لینک به تب کارها */}
        <Link
          href="?tab=tasks"
          className="hidden min-w-0 items-center gap-2 rounded-xl border border-border/70 bg-card px-3 py-2 transition-colors hover:border-primary/40 xl:flex"
        >
          <span className="text-lg font-extrabold text-foreground tabular-nums">{faNum(openCount)}</span>
          <span className="text-xs font-medium text-muted-foreground">وظیفهٔ باز</span>
        </Link>
      </div>

      {/* در موبایل شاخص‌ها به‌صورت یک ردیف افقی قابل پیمایش */}
      {/* نوار توقف BDR-169-28 در صفحهٔ پروژه زیر همین ردیف رندر می‌شود. */}
      {project.riskNote && (
        <div
          role="note"
          className={cn(
            "flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/60 p-3 text-sm text-amber-900"
          )}
        >
          <Flag className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
          <div>
            <span className="font-semibold">ریسک یا مانع: </span>
            {project.riskNote}
          </div>
        </div>
      )}
    </section>
  );
}
