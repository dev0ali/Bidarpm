"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock3,
  History,
  ListTodo,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { toast } from "sonner";
import { approveMilestone } from "@/lib/actions/milestones";
import { MILESTONE_STATUS, TASK_STATUS } from "@/lib/constants";
import { isTaskOverdue, normalizeTaskStatus } from "@/lib/dashboard-helpers";
import { computeGroupProgress } from "@/lib/workflow-helpers";
import { faNum, formatDate, formatDateTime } from "@/lib/format";
import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import type { TaskItem } from "@/components/app/project/task-types";

export type SingleRailMilestone = {
  id: string;
  title: string;
  description?: string;
  dueDate: Date | string | null;
  status: string;
  isPrivate: boolean;
  position?: number;
  ownerId?: string | null;
  owner?: { id: string; name: string; displayName?: string | null } | null;
  requiresApproval?: boolean;
  approvedAt?: Date | string | null;
  approvedBy?: { id: string; name: string; displayName?: string | null } | null;
  tasks?: {
    id: string;
    title: string;
    status: string;
    type?: string;
    parentTaskId?: string | null;
    isPrivate?: boolean;
  }[];
};

export function SingleRailTimeline({
  projectId,
  milestones,
  tasks,
  readOnly = false,
  canApprove = false,
  currentUserId,
  selectedMilestoneId,
  onSelectMilestoneId,
  onEditMilestone,
}: {
  projectId: string;
  milestones: SingleRailMilestone[];
  tasks: TaskItem[];
  readOnly?: boolean;
  canApprove?: boolean;
  currentUserId?: string;
  selectedMilestoneId?: string | null;
  onSelectMilestoneId?: (id: string | null) => void;
  onEditMilestone?: (milestone: SingleRailMilestone) => void;
}) {
  const router = useRouter();
  const [internalSelectedId, setInternalSelectedId] = useState<string | null>(null);
  const [approving, setApproving] = useState(false);

  const activeSelectedId =
    selectedMilestoneId !== undefined ? selectedMilestoneId : internalSelectedId;
  const setSelectedId = onSelectMilestoneId ?? setInternalSelectedId;

  const baseHref = readOnly ? `/client/projects/${projectId}` : `/projects/${projectId}`;

  const sortedMilestones = [...milestones]
    .filter((m) => (readOnly ? !m.isPrivate : true))
    .sort((a, b) => {
      const da = a.dueDate ? new Date(a.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
      const db = b.dueDate ? new Date(b.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
      if (da !== db) return da - db;
      return (a.position ?? 0) - (b.position ?? 0);
    });

  const selectedMilestone =
    sortedMilestones.find((m) => m.id === activeSelectedId) ?? null;

  function getLinkedTasks(m: SingleRailMilestone) {
    const fromTasks = tasks.filter(
      (t) =>
        t.milestoneId === m.id &&
        t.type !== "EPIC" &&
        t.type !== "SUBTASK" &&
        !t.parentTaskId &&
        (!readOnly || !t.isPrivate)
    );
    if (fromTasks.length > 0) return fromTasks;
    return (m.tasks ?? []).filter(
      (t) =>
        t.type !== "EPIC" &&
        t.type !== "SUBTASK" &&
        !t.parentTaskId &&
        (!readOnly || !t.isPrivate)
    );
  }

  async function handleApprove(m: SingleRailMilestone) {
    setApproving(true);
    const res = await approveMilestone(projectId, m.id);
    setApproving(false);
    if (!res.ok) {
      toast.error(res.error || "ثبت تأیید انجام نشد.", { duration: Infinity });
      return;
    }
    toast.success(`نقطه عطف «${m.title}» تأیید رسمی شد.`);
    router.refresh();
  }

  const selectedLinkedTasks = selectedMilestone
    ? getLinkedTasks(selectedMilestone)
    : [];
  const selectedProgress = selectedMilestone
    ? computeGroupProgress(selectedLinkedTasks, { forClient: readOnly })
    : null;
  const selectedOwnerName =
    selectedMilestone?.owner?.displayName || selectedMilestone?.owner?.name || "";
  const selectedApproverName =
    selectedMilestone?.approvedBy?.displayName ||
    selectedMilestone?.approvedBy?.name ||
    "";

  return (
    <>
      <Card className="rounded-2xl shadow-xs">
        <CardHeader className="border-b pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base">خط زمانی یکپارچه پروژه</CardTitle>
              <p className="mt-1 text-xs text-muted-foreground">
                مسیر مرحله‌به‌مرحله ایستگاه‌های تحویل پروژه؛ برای مشاهده وظایف متصل، پیشرفت و تأیید روی هر ایستگاه کلیک کنید.
              </p>
            </div>
            <span className="text-xs text-muted-foreground tabular-nums">
              {faNum(sortedMilestones.length)} ایستگاه
            </span>
          </div>
        </CardHeader>

        <CardContent className="pt-5">
          {sortedMilestones.length === 0 ? (
            <div className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
              هنوز نقطه عطفی برای نمایش در خط زمانی ثبت نشده است.
            </div>
          ) : (
            <>
              {/* دسکتاپ: ریل افقی تک‌مسیره با گره‌های شماره‌دار */}
              <div className="hidden md:block overflow-x-auto pb-2">
                <div
                  className="relative flex min-w-full items-start justify-between gap-4 px-4 pt-2"
                  style={{
                    minWidth:
                      sortedMilestones.length > 4
                        ? `${sortedMilestones.length * 185}px`
                        : "100%",
                  }}
                >
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute left-10 right-10 top-6 h-0.5 bg-border"
                  />

                  {sortedMilestones.map((m, idx) => {
                    const linked = getLinkedTasks(m);
                    const prog = computeGroupProgress(linked, { forClient: readOnly });
                    const isCompleted = m.status === "COMPLETED";
                    const isInProgress = m.status === "IN_PROGRESS";
                    const overdue =
                      !isCompleted &&
                      Boolean(m.dueDate) &&
                      isTaskOverdue(m.dueDate ?? null, "NOT_STARTED");
                    const ownerLabel = m.owner?.displayName || m.owner?.name;

                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setSelectedId(m.id)}
                        className="group relative z-10 flex min-w-[155px] flex-1 flex-col items-center rounded-xl px-2 py-1 text-center transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <span
                          className={cn(
                            "flex h-9 w-9 items-center justify-center rounded-full border-2 text-xs font-bold tabular-nums transition-transform group-hover:scale-105",
                            isCompleted
                              ? "border-emerald-600 bg-emerald-600 text-white"
                              : overdue
                                ? "border-rose-600 bg-rose-50 text-rose-700"
                                : isInProgress
                                  ? "border-primary bg-primary text-primary-foreground"
                                  : "border-border bg-card text-foreground"
                          )}
                        >
                          {isCompleted ? (
                            <Check className="h-4 w-4" />
                          ) : (
                            faNum(idx + 1)
                          )}
                        </span>

                        <span className="mt-2.5 line-clamp-2 text-xs font-semibold text-foreground group-hover:text-primary">
                          {m.title}
                        </span>

                        <span className="mt-1 text-xs text-muted-foreground tabular-nums">
                          {m.dueDate ? formatDate(m.dueDate) : "بدون تاریخ"}
                        </span>

                        <div className="mt-1.5 flex flex-wrap items-center justify-center gap-1.5 text-xs text-muted-foreground tabular-nums">
                          <span>
                            {prog.percent !== null
                              ? `${faNum(prog.percent)}٪ (${faNum(prog.done)}/${faNum(prog.active)})`
                              : `${faNum(linked.length)} وظیفه`}
                          </span>
                          {m.requiresApproval && (
                            <span
                              className={cn(
                                "inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-xs font-medium",
                                m.approvedAt
                                  ? "bg-emerald-50 text-emerald-700"
                                  : "bg-amber-50 text-amber-800"
                              )}
                            >
                              <ShieldCheck className="h-2.5 w-2.5" />
                              {m.approvedAt ? "تأییدشده" : "نیازمند تأیید"}
                            </span>
                          )}
                        </div>

                        {ownerLabel && (
                          <span className="mt-1 max-w-full truncate text-xs text-muted-foreground">
                            مسئول: {ownerLabel}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* موبایل: ریل عمودی فشرده با گره‌های شماره‌دار */}
              <ol className="relative space-y-3 md:hidden">
                <span
                  aria-hidden="true"
                  className="absolute bottom-4 right-[17px] top-4 w-0.5 bg-border"
                />
                {sortedMilestones.map((m, idx) => {
                  const linked = getLinkedTasks(m);
                  const prog = computeGroupProgress(linked, { forClient: readOnly });
                  const isCompleted = m.status === "COMPLETED";
                  const isInProgress = m.status === "IN_PROGRESS";
                  const overdue =
                    !isCompleted &&
                    Boolean(m.dueDate) &&
                    isTaskOverdue(m.dueDate ?? null, "NOT_STARTED");
                  const st = MILESTONE_STATUS[m.status as keyof typeof MILESTONE_STATUS];

                  return (
                    <li key={m.id} className="relative z-10 flex items-start gap-3">
                      <button
                        type="button"
                        onClick={() => setSelectedId(m.id)}
                        className="flex w-full items-start gap-3 rounded-xl border border-border/80 bg-card p-3 text-right transition-colors hover:border-primary/40"
                      >
                        <span
                          className={cn(
                            "flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 text-xs font-bold tabular-nums",
                            isCompleted
                              ? "border-emerald-600 bg-emerald-600 text-white"
                              : overdue
                                ? "border-rose-600 bg-rose-50 text-rose-700"
                                : isInProgress
                                  ? "border-primary bg-primary text-primary-foreground"
                                  : "border-border bg-background text-foreground"
                          )}
                        >
                          {isCompleted ? <Check className="h-4 w-4" /> : faNum(idx + 1)}
                        </span>
                        <span className="min-w-0 flex-1 space-y-1">
                          <span className="flex flex-wrap items-center justify-between gap-1.5">
                            <span className="text-sm font-semibold text-foreground">
                              {m.title}
                            </span>
                            <StatusBadge label={st?.label ?? m.status} color={st?.color ?? ""} />
                          </span>
                          <span className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground tabular-nums">
                            <span>{m.dueDate ? formatDate(m.dueDate) : "بدون تاریخ"}</span>
                            <span>
                              {prog.percent !== null
                                ? `${faNum(prog.percent)}٪ (${faNum(prog.done)} از ${faNum(prog.active)} وظیفه)`
                                : `${faNum(linked.length)} وظیفه`}
                            </span>
                            {m.requiresApproval && (
                              <span
                                className={cn(
                                  "font-medium",
                                  m.approvedAt ? "text-emerald-700" : "text-amber-700"
                                )}
                              >
                                {m.approvedAt ? "تأیید رسمی‌شده" : "در انتظار تأیید"}
                              </span>
                            )}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </>
          )}
        </CardContent>
      </Card>

      {/* مودال جزئیات ایستگاه خط زمانی / نقطه عطف */}
      <Dialog
        open={Boolean(selectedMilestone)}
        onOpenChange={(open) => {
          if (!open) setSelectedId(null);
        }}
      >
        <DialogContent className="sm:max-w-2xl">
          {selectedMilestone && (
            <>
              <DialogHeader className="pl-8">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge
                    label={
                      MILESTONE_STATUS[
                        selectedMilestone.status as keyof typeof MILESTONE_STATUS
                      ]?.label ?? selectedMilestone.status
                    }
                    color={
                      MILESTONE_STATUS[
                        selectedMilestone.status as keyof typeof MILESTONE_STATUS
                      ]?.color ?? ""
                    }
                  />
                  {selectedMilestone.status !== "COMPLETED" &&
                    Boolean(selectedMilestone.dueDate) &&
                    isTaskOverdue(selectedMilestone.dueDate ?? null, "NOT_STARTED") && (
                      <span className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-xs font-medium text-rose-700">
                        <AlertTriangle className="h-3 w-3" />
                        عقب‌افتاده
                      </span>
                    )}
                  {selectedMilestone.requiresApproval && (
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium",
                        selectedMilestone.approvedAt
                          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                          : "border-amber-200 bg-amber-50 text-amber-800"
                      )}
                    >
                      <ShieldCheck className="h-3 w-3" />
                      {selectedMilestone.approvedAt
                        ? "تأیید رسمی‌شده"
                        : "نیازمند تأیید رسمی"}
                    </span>
                  )}
                </div>
                <DialogTitle className="mt-1 text-base sm:text-lg">
                  {selectedMilestone.title}
                </DialogTitle>
              </DialogHeader>

              <div className="space-y-4">
                {selectedMilestone.description && (
                  <p className="text-sm leading-6 text-muted-foreground">
                    {selectedMilestone.description}
                  </p>
                )}

                <div className="grid gap-3 rounded-xl border bg-muted/25 p-3 text-xs sm:grid-cols-3">
                  <div className="space-y-0.5">
                    <p className="flex items-center gap-1 text-muted-foreground">
                      <UserCheck className="h-3.5 w-3.5" />
                      مسئول نقطه عطف
                    </p>
                    <p className="font-semibold text-foreground">
                      {selectedOwnerName || "تعیین‌نشده"}
                    </p>
                  </div>
                  <div className="space-y-0.5">
                    <p className="flex items-center gap-1 text-muted-foreground">
                      <CalendarClock className="h-3.5 w-3.5" />
                      تاریخ هدف
                    </p>
                    <p className="font-semibold text-foreground tabular-nums">
                      {selectedMilestone.dueDate
                        ? formatDate(selectedMilestone.dueDate)
                        : "بدون تاریخ"}
                    </p>
                  </div>
                  <div className="space-y-0.5">
                    <p className="flex items-center gap-1 text-muted-foreground">
                      <Clock3 className="h-3.5 w-3.5" />
                      پیشرفت واقعی
                    </p>
                    <p className="font-semibold text-foreground tabular-nums">
                      {selectedProgress && selectedProgress.active > 0
                        ? `${faNum(selectedProgress.percent ?? 0)}٪ (${faNum(selectedProgress.done)} از ${faNum(selectedProgress.active)} وظیفه)`
                        : `${faNum(selectedLinkedTasks.length)} وظیفه متصل`}
                    </p>
                  </div>
                </div>

                {selectedMilestone.approvedAt && (
                  <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/60 px-3 py-2 text-xs text-emerald-900">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                    <span>
                      تأییدشده
                      {selectedApproverName ? ` توسط ${selectedApproverName}` : ""} در{" "}
                      <span className="tabular-nums">
                        {formatDateTime(selectedMilestone.approvedAt)}
                      </span>
                    </span>
                  </div>
                )}

                {selectedMilestone.requiresApproval && !selectedMilestone.approvedAt && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/60 px-3 py-2.5 text-xs">
                    <span className="text-amber-900">
                      {canApprove && selectedMilestone.ownerId === currentUserId
                        ? "این نقطه عطف نیازمند تأیید رسمی توسط عضو مجاز دیگری (ناظر یا مدیر دیگر) است."
                        : canApprove
                          ? "پس از بررسی وظایف متصل می‌توانید این نقطه عطف را تأیید رسمی کنید."
                          : "این نقطه عطف در انتظار تأیید ناظر یا مدیر پروژه است."}
                    </span>
                    {canApprove && selectedMilestone.ownerId !== currentUserId && (
                      <Button
                        type="button"
                        size="sm"
                        disabled={approving}
                        onClick={() => handleApprove(selectedMilestone)}
                      >
                        <ShieldCheck className="ml-1.5 h-3.5 w-3.5" />
                        {approving ? "در حال ثبت..." : "تأیید رسمی نقطه عطف"}
                      </Button>
                    )}
                  </div>
                )}

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                      <ListTodo className="h-3.5 w-3.5 text-primary" />
                      وظایف متصل به این نقطه عطف ({faNum(selectedLinkedTasks.length)})
                    </p>
                  </div>

                  {selectedLinkedTasks.length === 0 ? (
                    <p className="rounded-lg border border-dashed p-4 text-center text-xs text-muted-foreground">
                      وظیفه قابل نمایشی به این نقطه عطف متصل نیست.
                    </p>
                  ) : (
                    <div className="max-h-60 space-y-1.5 overflow-y-auto pl-1">
                      {selectedLinkedTasks.map((t) => {
                        const normalized = normalizeTaskStatus(t.status);
                        const st = TASK_STATUS[normalized];
                        return (
                          <Link
                            key={t.id}
                            href={`${baseHref}?tab=tasks&task=${t.id}`}
                            onClick={() => setSelectedId(null)}
                            className="flex items-center justify-between gap-2 rounded-xl border border-border/80 bg-card px-3 py-2 text-xs transition-colors hover:border-primary/40 hover:bg-muted/40"
                          >
                            <span className="min-w-0 truncate font-medium text-foreground">
                              {t.title}
                            </span>
                            <span className="flex shrink-0 items-center gap-2">
                              <StatusBadge
                                label={st?.label ?? normalized}
                                color={st?.color ?? ""}
                              />
                              <ArrowLeft className="h-3.5 w-3.5 text-muted-foreground" />
                            </span>
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              <DialogFooter className="flex-wrap gap-2 sm:justify-between">
                <Button asChild variant="outline" size="sm">
                  <Link href={`${baseHref}?tab=logs`} onClick={() => setSelectedId(null)}>
                    <History className="ml-1.5 h-3.5 w-3.5" />
                    مشاهده در تاریخچه فعالیت
                  </Link>
                </Button>
                <div className="flex items-center gap-2">
                  {onEditMilestone && !readOnly && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        const target = selectedMilestone;
                        setSelectedId(null);
                        onEditMilestone(target);
                      }}
                    >
                      ویرایش نقطه عطف
                    </Button>
                  )}
                  <Button type="button" size="sm" onClick={() => setSelectedId(null)}>
                    بستن
                  </Button>
                </div>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
