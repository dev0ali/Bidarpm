// BDR-169-37 (v1.6.9): خط زمانی نقاط عطف در نمای کارفرما
// سه علامت ساده: انجام‌شده / در جریان / در پیش‌روی — بدون جزئیات داخلی.

import { Check, Circle, CircleDot } from "lucide-react";
import { EmptyState } from "@/components/app/empty-state";
import { clientMilestoneStatusLabel } from "@/components/app/client/client-view-helpers";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

export type ClientMilestoneItem = {
  id: string;
  title: string;
  dueDate: Date | null;
  status: string;
};

export function ClientMilestones({ milestones }: { milestones: ClientMilestoneItem[] }) {
  if (milestones.length === 0) {
    return (
      <EmptyState
        title="هنوز نقطهٔ عطفی ثبت نشده است"
        description="مدیر پروژه نقاط عطف تحویل را بعد از برنامه‌ریزی ثبت می‌کند."
      />
    );
  }

  const sorted = [...milestones].sort((a, b) => {
    const da = a.dueDate ? new Date(a.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
    const db = b.dueDate ? new Date(b.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
    return da - db;
  });

  const hasInProgress = sorted.some((m) => m.status === "IN_PROGRESS");
  const firstOpenIndex = sorted.findIndex((m) => m.status !== "COMPLETED");

  return (
    <ol className="max-h-96 space-y-3 overflow-y-auto pl-1" aria-label="نقاط عطف پروژه">
      {sorted.map((m, idx) => {
        const done = m.status === "COMPLETED";
        // «جاری» = در جریان؛ وگرنه نخستین نقطهٔ باز، نوبت بعدی است
        const current = !done && (m.status === "IN_PROGRESS" || (!hasInProgress && idx === firstOpenIndex));
        const label = clientMilestoneStatusLabel(m.status);
        return (
          <li key={m.id} className="relative flex items-start gap-3">
            {idx !== sorted.length - 1 && (
              <span
                aria-hidden="true"
                className={cn(
                  "absolute right-[15px] top-9 h-[calc(100%-1rem)] w-0.5 rounded-full",
                  done ? "bg-emerald-200" : "bg-border"
                )}
              />
            )}
            <span
              className={cn(
                "z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2",
                done
                  ? "border-emerald-600 bg-emerald-600 text-white"
                  : current
                    ? "border-primary bg-brand-soft text-primary"
                    : "border-border bg-card text-muted-foreground"
              )}
            >
              {done ? (
                <Check className="h-4 w-4" aria-hidden="true" />
              ) : current ? (
                <CircleDot className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Circle className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </span>
            <div className="min-w-0 flex-1 rounded-[10px] border border-border/80 bg-card p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold">{m.title}</p>
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 text-xs font-medium",
                    done
                      ? "bg-emerald-50 text-emerald-700"
                      : current
                        ? "bg-brand-soft text-primary"
                        : "bg-muted text-muted-foreground"
                  )}
                >
                  {label}
                </span>
              </div>
              <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                تاریخ هدف: {m.dueDate ? formatDate(m.dueDate) : "بدون تاریخ"}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
