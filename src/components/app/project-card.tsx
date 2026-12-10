import Link from "next/link";
import { ArrowLeft, CheckCircle2, AlertTriangle, Clock3, Eye } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { ProgressBar } from "@/components/app/progress-bar";
import {
  ProjectStatusBadge,
  RoleBadge,
  StatusBadge,
} from "@/components/app/status-badge";
import { UserAvatar } from "@/components/app/user-avatar";
import {
  CLIENT_PROJECT_STATUS_VIEW,
  PROJECT_PHASE,
  PROJECT_STATUS,
  calcProgress,
  type ProjectPhaseKey,
} from "@/lib/constants";
import { formatDate, faNum, deadlineLabel, formatRelative } from "@/lib/format";
import { projectRoleLabel, normalizeProjectRole } from "@/lib/project-roles";
import { cn } from "@/lib/utils";
import type { ProjectHealthStatus } from "@/lib/dashboard-helpers";

export type ProjectCardData = {
  id: string;
  name: string;
  description: string | null;
  status: string;
  phase?: string;
  healthStatus?: string;
  myRole?: string;
  color: string;
  deadline: Date | null;
  updatedAt: Date;
  clientName: string | null;
  members?: { role: string; user: { id?: string; name: string } }[];
  /** BDR-169-43: داشبورد فقط نام مدیر را دارد — جایگزین members در فهرست اعضا */
  managerName?: string | null;
  managerUserId?: string | null;
  lastActivityTitle?: string | null;
  lastActivityAt?: Date | null;
  health?: {
    status: ProjectHealthStatus;
    label: string;
    reason: string;
    tone: "ok" | "warn" | "danger" | "muted";
  };
};

/**
 * BDR-169-43: کارت پروژهٔ واحد برای فهرست پروژه‌ها و داشبورد.
 * BDR-169-49: نام پروژه درشت‌ترین متن کارت است (text-h3، حداکثر دو خط)؛ نشان وضعیت
 * کوچک بالای کارت، توضیح کم‌رنگ، ردیف فراداده با مدیر و شمارنده‌ها، نوار پیشرفت و دکمه.
 * BDR-169-47: audience="client" برای پنل کارفرما (بدون اعضا، بدون «M تکمیل‌شده»).
 */
export function ProjectCard({
  project,
  done,
  active,
  audience = "member",
  showMembers = true,
  hrefBase = "/projects",
  className,
}: {
  project: ProjectCardData;
  done: number;
  active: number;
  /** member: نمای داخلی — client: نمای کارفرما (BDR-169-47) */
  audience?: "member" | "client";
  /** گروه آواتار اعضا فقط در /projects — نه در داشبورد (BDR-169-43 §2) */
  showMembers?: boolean;
  /** BDR-169-47: مقصد کارت — پنل کارفرما روی /client/projects */
  hrefBase?: string;
  className?: string;
}) {
  const progress = calcProgress({ done, active });
  const paused = project.status === "PAUSED";
  const isClient = audience === "client";
  const statusMeta = PROJECT_STATUS[project.status as keyof typeof PROJECT_STATUS] ?? PROJECT_STATUS.ACTIVE;
  const phase = PROJECT_PHASE[(project.phase as ProjectPhaseKey) || "PLANNING"] ?? PROJECT_PHASE.PLANNING;
  const dl = deadlineLabel(project.deadline);
  const pmMember = (project.members ?? []).find((m) => normalizeProjectRole(m.role) === "PROJECT_MANAGER");
  const observerMember = (project.members ?? []).find((m) => normalizeProjectRole(m.role) === "OBSERVER");
  const resolvedOwnerName =
    project.managerName ||
    pmMember?.user.name ||
    observerMember?.user.name ||
    project.clientName ||
    "تعیین‌نشده";
  const lastActivityDate = project.lastActivityAt ?? project.updatedAt;
  const openCount = Math.max(0, active - done);
  const members = project.members ?? [];

  const HealthIcon =
    project.health?.tone === "danger"
      ? AlertTriangle
      : project.health?.tone === "warn"
        ? Clock3
        : CheckCircle2;

  return (
    <Card
      className={cn(
        "relative flex h-full flex-col gap-0 overflow-hidden rounded-[10px] border bg-card py-0 transition-shadow hover:shadow-md",
        paused && "opacity-75 saturate-50",
        className
      )}
    >
      <div className="h-1.5" style={{ backgroundColor: project.color }} />
      {/* BDR-169-43 §1: کل کارت کلیک‌پذیر است — لینک پوشش‌دهنده روی همهٔ کارت */}
      <Link
        href={`${hrefBase}/${project.id}`}
        aria-label={`ورود به پروژه ${project.name}`}
        className="absolute inset-0 z-10"
      >
        <span className="sr-only">{project.name}</span>
      </Link>
      <CardContent className="flex flex-1 flex-col gap-0 p-4 md:p-6">
        {/* BDR-169-49 §1: نشان وضعیت کوچک سمت راست بالا */}
        <div className="flex items-start justify-between gap-3">
          <div className="z-20 flex shrink-0 flex-wrap items-center gap-1">
            {isClient ? (
              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium",
                  paused ? "bg-muted text-muted-foreground border-border" : statusMeta.color
                )}
              >
                {CLIENT_PROJECT_STATUS_VIEW[project.status] ?? statusMeta.label}
              </span>
            ) : (
              <ProjectStatusBadge status={project.status as keyof typeof PROJECT_STATUS} />
            )}
            {!isClient && project.myRole && (
              <RoleBadge>{projectRoleLabel(project.myRole)}</RoleBadge>
            )}
          </div>
          {!isClient && <StatusBadge label={`فاز: ${phase.label}`} color={phase.color} />}
        </div>

        {/* BDR-169-49 §2: نام پروژه — درشت‌ترین متن کارت، حداکثر دو خط */}
        <h3 className="mt-3 text-h3 font-semibold leading-snug text-foreground">
          <Link
            href={`${hrefBase}/${project.id}`}
            className="line-clamp-2 hover:text-primary hover:underline"
          >
            {project.name}
          </Link>
        </h3>

        {project.description && (
          <p className="mt-2 line-clamp-2 text-sm leading-6 text-muted-foreground">
            {project.description}
          </p>
        )}

        {/* BDR-169-49 §4: ردیف فراداده — مدیر با آواتار ۲۴، تعداد وظیفه و تکمیل‌شده */}
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-muted-foreground">
          <span className="inline-flex min-w-0 items-center gap-1.5">
            <UserAvatar
              id={project.managerUserId ?? pmMember?.user.id}
              name={resolvedOwnerName}
              size="xs"
            />
            <span className="truncate">
              مدیر: <span className="font-medium text-foreground">{resolvedOwnerName}</span>
            </span>
          </span>
          {!isClient && (
            <span className="tabular-nums">{faNum(openCount)} وظیفه</span>
          )}
          {!isClient && (
            <span className="tabular-nums">{faNum(done)} تکمیل‌شده</span>
          )}
        </div>

        {/* BDR-169-36 §5 + BDR-169-43 §2: گروه آواتار فقط در /projects و فقط نمای داخلی */}
        {showMembers && !isClient && members.length > 0 && (
          <span
            className="relative z-20 mt-2 inline-flex items-center"
            tabIndex={0}
            aria-label={members.map((m) => m.user.name).join("، ")}
          >
            <span className="flex -space-x-1.5 space-x-reverse">
              {members.slice(0, 4).map((m) => (
                <UserAvatar
                  key={m.user.id ?? m.user.name}
                  id={m.user.id}
                  name={m.user.name}
                  size="xs"
                  className="ring-2 ring-card"
                />
              ))}
              {members.length > 4 && (
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-muted text-xs font-semibold text-muted-foreground ring-2 ring-card">
                  {faNum(members.length - 4)}+
                </span>
              )}
            </span>
          </span>
        )}

        {/* نوار پیشرفت نازک با درصد — طرح 12-10-26 §5: همهٔ کارت‌ها عدد واحد دارند (حتی ۰٪) */}
        <div className="mt-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>{isClient ? "میزان پیشرفت" : "پیشرفت"}</span>
            <span className="tabular-nums font-semibold text-foreground">
              {faNum(progress ?? 0)}٪
            </span>
          </div>
          <ProgressBar value={progress ?? 0} />
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pt-0.5 text-xs text-muted-foreground tabular-nums">
            <span
              className={cn(
                dl.tone === "danger"
                  ? "font-medium text-feedback-error"
                  : dl.tone === "warn"
                    ? "font-medium text-status-waitingdata-fg"
                    : ""
              )}
            >
              موعد: {formatDate(project.deadline)}
              {project.deadline ? ` (${dl.text})` : ""}
            </span>
          </div>
        </div>

        {project.health && !isClient && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted/40 px-2.5 py-1.5">
            <div
              className={cn(
                "flex items-center gap-1.5 text-xs font-semibold",
                project.health.tone === "danger"
                  ? "text-feedback-error"
                  : project.health.tone === "warn"
                    ? "text-status-waitingdata-fg"
                    : "text-status-completed-fg"
              )}
            >
              <HealthIcon className="h-3.5 w-3.5 shrink-0" />
              <span>{project.health.label}</span>
            </div>
            <span className="text-xs text-muted-foreground">{project.health.reason}</span>
          </div>
        )}

        <div className="mt-auto pt-4">
          <div className="flex items-center justify-between gap-3 border-t pt-3.5">
            <div className="min-w-0 text-xs text-muted-foreground">
              <p className="truncate">
                {project.lastActivityTitle
                  ? `آخرین تغییر: ${project.lastActivityTitle}`
                  : "آخرین به‌روزرسانی"}
              </p>
              <p className="mt-0.5 tabular-nums">{formatRelative(lastActivityDate)}</p>
            </div>
            {/* BDR-169-43 §3: پروژهٔ متوقف دکمهٔ «مشاهدهٔ پروژه» دارد؛ دکمه برای وضوح */}
            <span
              className="z-20 inline-flex shrink-0 items-center whitespace-nowrap rounded-lg border bg-card px-3 py-1.5 text-xs font-semibold text-foreground shadow-sm"
              aria-hidden="true"
            >
              {paused ? (
                <>
                  <Eye className="ml-1 h-3.5 w-3.5" />
                  مشاهدهٔ پروژه
                </>
              ) : (
                <>
                  ورود به پروژه
                  <ArrowLeft className="mr-1 h-3.5 w-3.5 rtl:-scale-x-100" />
                </>
              )}
            </span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
