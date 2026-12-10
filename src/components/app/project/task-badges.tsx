import {
  Bug,
  CheckSquare,
  CornerDownLeft,
  Layers,
  OctagonAlert,
  Sparkles,
} from "lucide-react";
import { TASK_TYPE, type TaskStatusKey } from "@/lib/constants";
import { normalizeTaskStatus } from "@/lib/dashboard-helpers";
import {
  PriorityBadge,
  StatusBadge,
} from "@/components/app/status-badge";
import { cn } from "@/lib/utils";

// BDR-169-34/35: نشان‌های کارت وظیفه — رنگ فقط از توکن‌های معنایی؛ حداقل اندازهٔ متن ۱۲px.

export function TaskTypeBadge({ type = "TASK", compact = false }: { type?: string; compact?: boolean }) {
  const meta = TASK_TYPE[type as keyof typeof TASK_TYPE] ?? TASK_TYPE.TASK;
  const Icon =
    type === "BUG"
      ? Bug
      : type === "FEATURE"
        ? Sparkles
        : type === "SUBTASK"
          ? CornerDownLeft
          : type === "EPIC"
            ? Layers
            : CheckSquare;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-xs font-medium whitespace-nowrap shrink-0",
        meta.color
      )}
    >
      <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
      {!compact && <span>{meta.label}</span>}
    </span>
  );
}

export function TaskStatusBadge({ status }: { status: string }) {
  return <StatusBadge status={normalizeTaskStatus(status) as TaskStatusKey} />;
}

export function TaskPriorityBadge({ priority }: { priority: string }) {
  return <PriorityBadge priority={priority as never} />;
}

export function TaskBlockedBadge({ reason }: { reason?: string }) {
  return (
    <span
      title={reason || "این وظیفه مسدود است"}
      className="inline-flex items-center gap-1 rounded-md bg-feedback-error px-1.5 py-0.5 text-xs font-medium text-white whitespace-nowrap shrink-0"
    >
      <OctagonAlert className="h-3 w-3 shrink-0" aria-hidden="true" />
      مسدود
    </span>
  );
}
