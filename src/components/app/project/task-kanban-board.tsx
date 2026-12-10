"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, X } from "lucide-react";
import { toast } from "sonner";
import { reorderTasks, updateTaskStatus } from "@/lib/actions/tasks";
import {
  BOARD_COLUMNS,
  BOARD_DROP_MENU_TITLE,
  BOARD_HELPER,
  PROJECT_CARD_CONTEXT_NOTE,
  READY_COLUMN_STATUS_ORDER,
  TASK_STATUS,
  type BoardColumnKey,
  type TaskStatusKey,
} from "@/lib/constants";
import { faNum } from "@/lib/format";
import { normalizeTaskStatus } from "@/lib/dashboard-helpers";
import { parseChecklistJson } from "@/lib/workflow-helpers";
import type { TaskItem } from "./task-types";
import { TaskCard, type TaskCardTask } from "@/components/app/task/task-card";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Popover,
  PopoverContent,
  PopoverAnchor,
} from "@/components/ui/popover";
import { StatusBadge } from "@/components/app/status-badge";
import { cn } from "@/lib/utils";

/**
 * BDR-169-39: برد چهارستونی با زیرعنوان توضیحی.
 * ۸ وضعیت در داده می‌ماند، ۴ ستون در رابط نمایش داده می‌شود؛ بک‌لاگ روی ستون اول
 * می‌آید و StatusBadge روی هر کارت وضعیت دقیق را نشان می‌دهد (گروه‌بندی هرگز
 * وضعیت دقیق را پنهان نمی‌کند). نگاشت از BOARD_COLUMNS در constants.ts می‌آید و
 * workflow-helpers.ts دست‌نخورده ماند.
 */

/** نگاشت وضعیت ← ستون برد بر اساس BOARD_COLUMNS (جایگزین نمایشی getKanbanColumnForStatus). */
function boardColumnForStatus(status: string): BoardColumnKey | null {
  const s = normalizeTaskStatus(status);
  for (const col of BOARD_COLUMNS) {
    if ((col.statuses as readonly string[]).includes(s)) return col.key;
  }
  return null;
}

function toCardTask(
  t: TaskItem,
  teamNameMap: Record<string, string>
): TaskCardTask & { raw: TaskItem } {
  const checklist = parseChecklistJson(t.checklistJson);
  const subtasks = t.subtasks ?? [];
  return {
    id: t.id,
    title: t.title,
    status: t.status,
    priority: t.priority,
    type: t.type,
    dueDate: t.dueDate,
    isBlocked: t.isBlocked,
    blockedReason: t.blockedReason,
    isPrivate: t.isPrivate,
    assignee: t.assignee
      ? {
          name: t.assignee.name,
          displayName: t.assignee.displayName,
          jobTitle: t.assignee.jobTitle,
        }
      : null,
    owningTeamName: t.owningTeamId ? teamNameMap[t.owningTeamId] ?? null : null,
    statusReason:
      (t.revisions ?? [])[0]?.reason ??
      (t.reviews ?? []).find((r) => r.status === "CHANGES_REQUESTED")?.reason ??
      null,
    checklistDone: checklist.filter((c) => c.done).length,
    checklistTotal: checklist.length,
    subtaskDone: subtasks.filter(
      (s) => normalizeTaskStatus(s.status) === "COMPLETED"
    ).length,
    subtaskTotal: subtasks.length,
    raw: t,
  };
}

function dueTime(t: TaskItem): number {
  return t.dueDate ? new Date(t.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
}

export function TaskKanbanBoard({
  projectId,
  tasks,
  readOnly = false,
  teamNameMap = {},
  onOpenDetail,
  onAddInColumn,
  onMoved,
}: {
  projectId: string;
  tasks: TaskItem[];
  readOnly?: boolean;
  teamNameMap?: Record<string, string>;
  onOpenDetail: (task: TaskItem) => void;
  onAddInColumn?: (status: TaskStatusKey) => void;
  /** BDR-12: اطلاع پس از انتقال موفق — برای حفظ فیلتر و دکمهٔ «دیدن در مقصد». */
  onMoved?: (task: TaskItem, nextStatus: TaskStatusKey) => void;
}) {
  const router = useRouter();
  const [optimisticTasks, setOptimisticTasks] = useState<TaskItem[]>(tasks);
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [dragOverColumn, setDragOverColumn] = useState<BoardColumnKey | null>(null);
  /** BDR-169-39 §5: رها کردن کارت روی ستون چندوضعیتی → منوی «به کدام وضعیت؟» */
  const [pendingDrop, setPendingDrop] = useState<{
    task: TaskItem;
    columnKey: BoardColumnKey;
  } | null>(null);
  /** BDR-169-39 §9: Chip وضعیت دقیق — کارت‌های وضعیت‌های دیگر پنهان می‌شوند. */
  const [statusChip, setStatusChip] = useState<TaskStatusKey | null>(null);
  /** BDR-169-41 §9: جملهٔ قابل بستن — یک بار در localStorage ذخیره می‌شود. */
  const [noteHidden, setNoteHidden] = useState(true);
  // BDR-169-20 §4: در موبایل یک ستون در هر لحظه نمایش داده می‌شود + انتخاب‌گر وضعیت با شمارنده
  const [mobileCol, setMobileCol] = useState<BoardColumnKey>("ready");
  const touchStartRef = useRef<number | null>(null);
  const [pendingDoneMove, setPendingDoneMove] = useState<{
    task: TaskItem;
    nextStatus: TaskStatusKey;
    openCount: number;
  } | null>(null);

  useEffect(() => {
    setOptimisticTasks(tasks);
  }, [tasks]);

  useEffect(() => {
    try {
      setNoteHidden(window.localStorage.getItem("bidar:project-card-context-note") === "closed");
    } catch {
      setNoteHidden(true);
    }
  }, []);

  const statusOf = (t: TaskItem) => normalizeTaskStatus(t.status) as TaskStatusKey;

  const tasksByColumn = useMemo(() => {
    const map = new Map<BoardColumnKey, TaskItem[]>();
    for (const col of BOARD_COLUMNS) map.set(col.key, []);
    for (const t of optimisticTasks) {
      if (statusChip && statusOf(t) !== statusChip) continue;
      const colKey = boardColumnForStatus(t.status);
      if (!colKey) continue;
      map.get(colKey)?.push(t);
    }
    for (const [key, list] of map) {
      if (key === "ready") {
        // BDR-169-39 §4: نیازمند اصلاح > انجام‌نشده > بک‌لاگ؛ درون هر گروه بر اساس موعد.
        list.sort((a, b) => {
          const sa = READY_COLUMN_STATUS_ORDER.indexOf(statusOf(a));
          const sb = READY_COLUMN_STATUS_ORDER.indexOf(statusOf(b));
          if (sa !== sb) return sa - sb;
          const da = dueTime(a);
          const db = dueTime(b);
          if (da !== db) return da - db;
          return (a.position ?? 0) - (b.position ?? 0);
        });
      } else if (key === "closed") {
        // BDR-169-39 §4: ستون بسته‌شده بر اساس تاریخ بسته‌شدن نزولی
        // (زمان آخرین به‌روزرسانی وضعیت، نزدیک‌ترین نشانگرِ در دسترس).
        list.sort(
          (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
        );
      } else {
        list.sort((a, b) => {
          const da = dueTime(a);
          const db = dueTime(b);
          if (da !== db) return da - db;
          return (a.position ?? 0) - (b.position ?? 0);
        });
      }
    }
    return map;
  }, [optimisticTasks, statusChip]);

  async function commitMove(
    task: TaskItem,
    rawNextStatus: TaskStatusKey,
    completeSubtasks?: boolean
  ) {
    const nextStatus = normalizeTaskStatus(rawNextStatus);
    const currentStatus = normalizeTaskStatus(task.status);
    const openSubtasks = (task.subtasks ?? []).filter((s) => {
      const subStatus = normalizeTaskStatus(s.status);
      return subStatus !== "COMPLETED" && subStatus !== "CANCELLED";
    });
    if (
      nextStatus === "COMPLETED" &&
      currentStatus !== "COMPLETED" &&
      openSubtasks.length > 0 &&
      completeSubtasks === undefined
    ) {
      setPendingDoneMove({ task, nextStatus, openCount: openSubtasks.length });
      return;
    }

    const previous = optimisticTasks;
    const targetList = optimisticTasks.filter(
      (t) => normalizeTaskStatus(t.status) === nextStatus && t.id !== task.id
    );
    const nextPosition = targetList.length;

    setOptimisticTasks((curr) =>
      curr.map((t) =>
        t.id === task.id ? { ...t, status: nextStatus, position: nextPosition } : t
      )
    );

    const res =
      completeSubtasks !== undefined
        ? await updateTaskStatus(projectId, task.id, nextStatus, {
            position: nextPosition,
            completeSubtasks,
          })
        : await reorderTasks(projectId, [{ id: task.id, status: nextStatus, position: nextPosition }]);

    if (!res.ok) {
      setOptimisticTasks(previous);
      toast.error(res.error || "ذخیره تغییر وضعیت ناموفق بود؛ کارت در جای قبلی ماند.", { duration: Infinity });
      return;
    }
    onMoved?.(task, nextStatus);
    router.refresh();
  }

  /** BDR-169-39 §5: منوی انتخاب وضعیت برای ستون رهاشده. */
  const dropColumn = pendingDrop
    ? BOARD_COLUMNS.find((c) => c.key === pendingDrop.columnKey)
    : null;
  const dropOptions =
    dropColumn && pendingDrop
      ? (dropColumn.statuses as readonly TaskStatusKey[]).filter(
          (s) => s !== statusOf(pendingDrop.task)
        )
      : [];

  function handleDrop(colKey: BoardColumnKey, id: string) {
    const dragged = optimisticTasks.find((x) => x.id === id);
    if (!dragged) return;
    const currCol = boardColumnForStatus(dragged.status);
    if (currCol === colKey) return;
    const col = BOARD_COLUMNS.find((c) => c.key === colKey);
    if (!col) return;
    const options = (col.statuses as readonly TaskStatusKey[]).filter(
      (s) => s !== statusOf(dragged)
    );
    if (options.length === 0) {
      // هیچ وضعیت مجازی در این ستون نیست — کارت جابه‌جا نمی‌شود.
      toast.error("این کارت در ستون مقصد وضعیت مجازی ندارد و در جای خود ماند.", { duration: Infinity });
      return;
    }
    if (options.length === 1) {
      commitMove(dragged, options[0]);
      return;
    }
    setPendingDrop({ task: dragged, columnKey: colKey });
  }

  return (
    <div className="space-y-3">
      {/* BDR-169-39 §8: متن راهنمای شرطی + BDR-169-41 §9: جملهٔ قابل بستن حالت پروژه */}
      <div className="flex flex-col gap-2">
        <p className="text-xs text-muted-foreground">
          {readOnly ? BOARD_HELPER.readOnly : BOARD_HELPER.movable}
        </p>
        {!noteHidden && (
          <p className="flex items-center justify-between gap-2 rounded-lg border border-border/70 bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
            <span>{PROJECT_CARD_CONTEXT_NOTE}</span>
            <button
              type="button"
              aria-label="بستن پیام"
              onClick={() => {
                setNoteHidden(true);
                try {
                  window.localStorage.setItem("bidar:project-card-context-note", "closed");
                } catch {
                  /* حافظهٔ محلی در دسترس نیست؛ فقط در همین نشست بسته می‌شود. */
                }
              }}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md hover:bg-muted"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </p>
        )}
      </div>

      {/* BDR-169-39 §9: Chip وضعیت دقیق — انتخاب Chip ستون‌ها را حفظ می‌کند و کارت‌های دیگر را پنهان می‌کند. */}
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="فیلتر وضعیت دقیق">
        <button
          type="button"
          onClick={() => setStatusChip(null)}
          aria-pressed={statusChip === null}
          className={cn(
            "min-h-9 rounded-full border px-3 py-1 text-xs font-medium transition-colors",
            statusChip === null
              ? "border-primary bg-brand-soft text-primary"
              : "border-border bg-card text-muted-foreground hover:text-foreground"
          )}
        >
          همه
        </button>
        {BOARD_COLUMNS.flatMap((col) =>
          (col.statuses as readonly TaskStatusKey[]).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStatusChip((prev) => (prev === s ? null : s))}
              aria-pressed={statusChip === s}
              className={cn(
                "min-h-9 rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                statusChip === s
                  ? "border-primary bg-brand-soft text-primary"
                  : "border-border bg-card text-muted-foreground hover:text-foreground"
              )}
            >
              {TASK_STATUS[s]?.label ?? s}
            </button>
          ))
        )}
      </div>

      {/* BDR-169-20 §4: انتخاب‌گر ستون با شمارنده در موبایل — کشیدن انگشت چپ/راست هم ستون را عوض می‌کند */}
      <div
        className="flex gap-1.5 md:hidden"
        role="tablist"
        aria-label="انتخاب ستون برد"
        onTouchStart={(e) => {
          touchStartRef.current = e.touches[0]?.clientX ?? null;
        }}
        onTouchEnd={(e) => {
          const start = touchStartRef.current;
          if (start == null) return;
          const end = e.changedTouches[0]?.clientX ?? start;
          const delta = end - start;
          if (Math.abs(delta) < 48) return;
          const idx = BOARD_COLUMNS.findIndex((c) => c.key === mobileCol);
          // در RTL، کشیدن به چپ یعنی ستون بعدی
          const next = Math.min(Math.max(delta < 0 ? idx + 1 : idx - 1, 0), BOARD_COLUMNS.length - 1);
          setMobileCol(BOARD_COLUMNS[next].key);
        }}
      >
        {BOARD_COLUMNS.map((col) => {
          const count = tasksByColumn.get(col.key)?.length ?? 0;
          const active = mobileCol === col.key;
          return (
            <button
              key={col.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setMobileCol(col.key)}
              className={cn(
                "min-h-11 flex-1 rounded-md border px-2 py-1.5 text-xs font-medium transition-colors",
                active
                  ? "border-primary bg-brand-soft text-primary"
                  : "border-border bg-card text-muted-foreground"
              )}
            >
              {col.title} ({faNum(count)})
            </button>
          );
        })}
      </div>

      {/* BDR-169-39 §11: حداقل عرض ستون ۲۸۰px؛ در ۱۳۶۶px چهار ستون بدون پیمایش افقی */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4 [&>*]:min-w-[280px]">
        {BOARD_COLUMNS.map((col) => {
          const colTasks = tasksByColumn.get(col.key) ?? [];
          const isOver = dragOverColumn === col.key;

          return (
            <div
              key={col.key}
              onDragOver={(e) => {
                if (readOnly || !draggedTaskId) return;
                e.preventDefault();
                if (dragOverColumn !== col.key) setDragOverColumn(col.key);
              }}
              onDragLeave={() => {
                if (dragOverColumn === col.key) setDragOverColumn(null);
              }}
              onDrop={(e) => {
                if (readOnly) return;
                e.preventDefault();
                setDragOverColumn(null);
                const id = e.dataTransfer.getData("text/plain") || draggedTaskId;
                setDraggedTaskId(null);
                if (!id) return;
                handleDrop(col.key, id);
              }}
              className={cn(
                "flex min-h-[280px] min-w-0 flex-col rounded-2xl border border-border/75 bg-muted/55 p-3 transition-colors",
                isOver && "bg-brand-soft/60 ring-2 ring-primary/40",
                // BDR-169-20 §4: در موبایل فقط ستون فعال نمایش داده می‌شود
                mobileCol !== col.key && "hidden",
                "md:flex"
              )}
            >
              {/* سرستون: عنوان + زیرعنوان + شمارندهٔ درشت (BDR-169-39 §2) */}
              <div className="mb-3 flex items-start justify-between gap-1.5 border-b border-border/50 pb-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-xs font-bold text-foreground">{col.title}</span>
                  </div>
                  <p className="mt-0.5 truncate text-xs text-muted-foreground">{col.subtitle}</p>
                </div>
                <span
                  aria-label={`تعداد کارت‌های قابل مشاهده در ${col.title}`}
                  className="shrink-0 text-[20px] font-extrabold leading-none text-foreground tabular-nums"
                >
                  {faNum(colTasks.length)}
                </span>
                {!readOnly && onAddInColumn && (
                  <button
                    type="button"
                    onClick={() =>
                      onAddInColumn(
                        col.key === "ready"
                          ? "NOT_STARTED"
                          : col.key === "doing"
                            ? "IN_PROGRESS"
                            : col.key === "waiting"
                              ? "IN_REVIEW"
                              : "COMPLETED"
                      )
                    }
                    aria-label={`ثبت وظیفه در ${col.title}`}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-dashed border-border bg-card/70 text-muted-foreground transition-colors hover:border-primary hover:bg-card hover:text-primary"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <div className="flex-1 space-y-2.5">
                {colTasks.length === 0 ? (
                  <button
                    type="button"
                    disabled={!onAddInColumn || readOnly}
                    onClick={() => onAddInColumn?.("NOT_STARTED")}
                    className={cn(
                      "flex min-h-[96px] w-full flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-border/90 bg-card/55 p-4 text-center text-xs text-muted-foreground",
                      onAddInColumn &&
                        !readOnly &&
                        "transition-colors hover:border-primary/50 hover:bg-card hover:text-primary"
                    )}
                  >
                    <Plus className="h-4 w-4" />
                    {statusChip
                      ? "با این فیلترها کارتی در این ستون نیست"
                      : "وظیفه‌ای در این ستون نیست"}
                  </button>
                ) : (
                  colTasks.map((t) => {
                    const cardTask = toCardTask(t, teamNameMap);
                    return (
                      <TaskCard
                        key={t.id}
                        task={cardTask}
                        context="project"
                        density="normal"
                        dragging={draggedTaskId === t.id}
                        draggable={!readOnly}
                        onDragStart={(e) => {
                          if (readOnly) return;
                          setDraggedTaskId(t.id);
                          e.dataTransfer.setData("text/plain", t.id);
                          e.dataTransfer.effectAllowed = "move";
                        }}
                        onDragEnd={() => {
                          setDraggedTaskId(null);
                          setDragOverColumn(null);
                        }}
                        onOpen={() => onOpenDetail(cardTask.raw)}
                        onStatusChange={
                          readOnly
                            ? undefined
                            : (_task, nextStatus) => commitMove(cardTask.raw, nextStatus)
                        }
                      />
                    );
                  })
                )}
              </div>

              {!readOnly && onAddInColumn && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    onAddInColumn(
                      col.key === "ready"
                        ? "NOT_STARTED"
                        : col.key === "doing"
                          ? "IN_PROGRESS"
                          : col.key === "waiting"
                            ? "IN_REVIEW"
                            : "COMPLETED"
                    )
                  }
                  className="mt-2 h-8 w-full justify-start border border-dashed text-xs text-muted-foreground hover:text-foreground"
                >
                  <Plus className="ml-1 h-3.5 w-3.5" />
                  ثبت وظیفه
                </Button>
              )}

              {/* BDR-169-39 §5: منوی «به کدام وضعیت؟» لنگرشده به ستون رهاشده */}
              <Popover
                open={Boolean(pendingDrop && pendingDrop.columnKey === col.key)}
                onOpenChange={(o) => {
                  if (!o) setPendingDrop(null);
                }}
              >
                <PopoverAnchor asChild>
                  <span aria-hidden="true" className="absolute" />
                </PopoverAnchor>
                <PopoverContent align="start" className="w-56" dir="rtl">
                  <p className="text-sm font-semibold">{BOARD_DROP_MENU_TITLE}</p>
                  <div className="mt-2 space-y-1">
                    {dropOptions.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => {
                          const drop = pendingDrop;
                          setPendingDrop(null);
                          if (drop) commitMove(drop.task, s);
                        }}
                        className="flex min-h-11 w-full items-center rounded-md px-2 hover:bg-muted"
                      >
                        <StatusBadge status={s} size="sm" />
                      </button>
                    ))}
                  </div>
                </PopoverContent>
              </Popover>
            </div>
          );
        })}
      </div>

      <AlertDialog
        open={!!pendingDoneMove}
        onOpenChange={(o) => !o && setPendingDoneMove(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>تکمیل زیروظیفه‌های باز</AlertDialogTitle>
            <AlertDialogDescription>
              وظیفهٔ «{pendingDoneMove?.task.title}» هنوز{" "}
              {pendingDoneMove ? faNum(pendingDoneMove.openCount) : ""} زیروظیفهٔ انجام‌نشده دارد. آیا
              زیروظیفه‌های باز هم به «انجام‌شده» تغییر کنند؟
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>انصراف</AlertDialogCancel>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                const move = pendingDoneMove;
                setPendingDoneMove(null);
                if (move) commitMove(move.task, move.nextStatus, false);
              }}
            >
              فقط همین وظیفه
            </Button>
            <AlertDialogAction
              onClick={() => {
                const move = pendingDoneMove;
                setPendingDoneMove(null);
                if (move) commitMove(move.task, move.nextStatus, true);
              }}
            >
              بله، همه را تکمیل کن
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
