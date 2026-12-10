import {
  Activity,
  AlarmClock,
  Archive,
  Circle,
  CircleCheck,
  CircleDashed,
  CircleX,
  Eye,
  Hourglass,
  Pause,
  Play,
  RotateCcw,
  SignalHigh,
  SignalLow,
  SignalMedium,
  UserCheck,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  PROJECT_STATUS,
  PROJECT_STATUS_VISUAL,
  TASK_PRIORITY,
  TASK_STATUS,
  TASK_STATUS_VISUAL,
  type ProjectStatusKey,
  type TaskPriorityKey,
  type TaskStatusKey,
} from "@/lib/constants";

/**
 * BDR-169-34: کامپوننت واحد وضعیت — آیکون، برچسب و رنگ از نگاشت مرکزی می‌آیند؛
 * رنگ فقط نقش کمکی دارد و هر وضعیت با آیکون/حاشیهٔ مخصوص بدون رنگ هم قابل تمایز است.
 */

const TASK_ICONS: Record<string, LucideIcon> = {
  Archive,
  Circle,
  CircleDashed,
  Eye,
  UserCheck,
  Hourglass,
  RotateCcw,
  CircleCheck,
  CircleX,
};

const PROJECT_ICONS: Record<string, LucideIcon> = {
  Play,
  Activity,
  Pause,
  CircleCheck,
  Archive,
};

const PRIORITY_ICONS: Record<string, LucideIcon> = {
  SignalLow,
  SignalMedium,
  SignalHigh,
};

function pickIcon(
  map: Record<string, LucideIcon>,
  visual: string | undefined
): LucideIcon | null {
  if (!visual) return null;
  return map[visual] ?? null;
}

/** نشان وضعیت وظیفه — پراپ status، بقیه از نگاشت مرکزی */
export function StatusBadge({
  status,
  size = "md",
  withIcon = true,
  label,
  color,
  className,
}: {
  status?: TaskStatusKey;
  size?: "sm" | "md";
  withIcon?: boolean;
  /** سازگاری با فراخوانی‌های قدیمی label/color */
  label?: string;
  color?: string;
  className?: string;
}) {
  const meta = status ? TASK_STATUS[status] : undefined;
  const text = meta?.label ?? label ?? "";
  const tone = meta?.color ?? color ?? "bg-muted text-muted-foreground border-border";
  const Icon = status ? pickIcon(TASK_ICONS, TASK_STATUS_VISUAL[status]) : null;
  const isBacklog = status === "BACKLOG";

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium",
        tone,
        isBacklog && "border-dashed",
        size === "sm" && "px-2 text-xs",
        className
      )}
    >
      {withIcon && Icon && <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
      {text}
    </span>
  );
}

/** نشان وضعیت پروژه — آیکون از نگاشت BDR-169-34 §4 */
export function ProjectStatusBadge({
  status,
  withIcon = true,
  className,
}: {
  status: ProjectStatusKey;
  withIcon?: boolean;
  className?: string;
}) {
  const meta = PROJECT_STATUS[status];
  const Icon = pickIcon(PROJECT_ICONS, PROJECT_STATUS_VISUAL[status]);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium",
        meta?.color,
        className
      )}
    >
      {withIcon && Icon && <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
      {meta?.label ?? status}
    </span>
  );
}

/** BDR-169-34 §6: اولویت با آیکون خط سیگنال + برچسب متنی؛ فقط «فوری» قرمز است */
export function PriorityBadge({
  priority,
  withLabel = true,
  className,
}: {
  priority: TaskPriorityKey;
  withLabel?: boolean;
  className?: string;
}) {
  const meta = TASK_PRIORITY[priority] ?? TASK_PRIORITY.NORMAL;
  const Icon = pickIcon(PRIORITY_ICONS, meta?.icon);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 text-xs",
        meta?.color,
        className
      )}
    >
      {Icon && <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
      {withLabel && meta?.label}
    </span>
  );
}

/** BDR-169-34 §7: برچسب جداگانهٔ «دیررس» — رنگ وضعیت وظیفه را عوض نمی‌کند */
export function OverdueBadge({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border border-status-changes-border bg-status-changes-bg px-2 py-0.5 text-xs font-semibold text-feedback-error",
        className
      )}
    >
      <AlarmClock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      دیررس
    </span>
  );
}

/**
 * BDR-169-36 §6: نشان نقش — خاکستری با حاشیه؛ سه گونهٔ نشان سامانه:
 * وضعیت (StatusBadge)، نقش (RoleBadge) و شمارنده (CounterBadge).
 */
export function RoleBadge({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border border-border bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground",
        className
      )}
    >
      {children}
    </span>
  );
}

/** BDR-169-36 §6: نشان شمارنده — دایرهٔ کوچک بدون متن */
export function CounterBadge({
  count,
  className,
}: {
  count: number;
  className?: string;
}) {
  if (count <= 0) return null;
  return (
    <span
      className={cn(
        "inline-flex min-w-5 items-center justify-center rounded-full bg-brand-gold px-1.5 py-0.5 text-xs font-bold leading-none text-[#3a2604] tabular-nums",
        className
      )}
    >
      {count > 99 ? "۹۹+" : count.toLocaleString("fa-IR")}
    </span>
  );
}

/** سازگاری با فراخوانی‌های قدیمی ToneBadge — به نشان نقش نگاشت می‌شود */
export function ToneBadge({
  tone,
  children,
}: {
  tone: "muted" | "ok" | "warn" | "danger";
  children: React.ReactNode;
}) {
  const TONES: Record<string, string> = {
    muted: "border-border bg-muted text-muted-foreground",
    ok: "border-status-completed-border bg-status-completed-bg text-status-completed-fg",
    warn: "border-status-waitingdata-border bg-status-waitingdata-bg text-status-waitingdata-fg",
    danger: "border-status-changes-border bg-status-changes-bg text-feedback-error",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium",
        TONES[tone]
      )}
    >
      {children}
    </span>
  );
}
