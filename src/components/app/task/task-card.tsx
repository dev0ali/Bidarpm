"use client";

import { MoreHorizontal, UserX } from "lucide-react";
import { CalendarDays, FolderKanban, Info, ListChecks, MessageSquare, Paperclip, GitBranch, Users } from "lucide-react";
import { StatusBadge, PriorityBadge, OverdueBadge } from "@/components/app/status-badge";
import { UserAvatar } from "@/components/app/user-avatar";
import {
  BOARD_TASK_STATUSES,
  TASK_STATUS,
  type TaskStatusKey,
} from "@/lib/constants";
import { isTaskOverdue, normalizeTaskStatus } from "@/lib/dashboard-helpers";
import { faNum, formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuSubContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

/**
 * BDR-169-41: کارت وظیفهٔ واحد — یک کامپوننت با پنج فیلد ثابت در همهٔ صفحه‌ها.
 *
 * سه ردیف ثابت (حالت normal):
 *   ۱) عنوان (حداکثر دو خط، خط‌خورده برای بسته‌شده) + StatusBadge
 *   ۲) فراداده — در حالت global نام پروژه با آیکون پوشه؛ اولویت؛ نام تیم مالک
 *   ۳) مسئول (یا «بدون مسئول») + موعد شمسی (یا «بدون موعد») + برچسب دیررس
 *
 * هر مقدار خالی متن صریح دارد؛ هیچ ردیفی حذف نمی‌شود تا ارتفاع کارت‌ها یکدست بماند.
 * شمارنده‌های کمکی فقط با آیکون معنایی رندر می‌شوند (عدد بدون آیکون هرگز).
 */

export type TaskCardTask = {
  id: string;
  title: string;
  status: string;
  priority: string;
  type?: string;
  dueDate?: Date | string | null;
  isBlocked?: boolean;
  blockedReason?: string | null;
  isPrivate?: boolean;
  /** موضوع مسئول — ساختار کامل TaskItem */
  assignee?: { name: string; displayName?: string | null; jobTitle?: string | null } | null;
  /** یا فقط نام مسئول — ساختار سادهٔ /tasks و داشبورد */
  assigneeName?: string | null;
  assigneeJobTitle?: string | null;
  /** نام تیم مالک (حل‌شده) */
  owningTeamName?: string | null;
  /** فقط در حالت global */
  projectName?: string | null;
  /** مقصد «باز کردن در پروژه» — فقط global */
  projectHref?: string | null;
  /** مقصد «کپی لینک» */
  taskHref?: string | null;
  /** دلیل وضعیت (BDR-169-12 §6) — برای «نیازمند اصلاح» و «منتظر داده» */
  statusReason?: string | null;
  conversationCount?: number;
  attachmentCount?: number;
  checklistDone?: number;
  checklistTotal?: number;
  subtaskDone?: number;
  subtaskTotal?: number;
};

export function TaskCard({
  task,
  context = "project",
  density = "normal",
  onOpen,
  onStatusChange,
  statusOptions,
  draggable,
  onDragStart,
  onDragEnd,
  dragging,
  className,
}: {
  task: TaskCardTask;
  /** global: نام پروژه روی کارت می‌آید — project: نام پروژه حذف می‌شود (BDR-169-41 §2) */
  context?: "global" | "project";
  density?: "normal" | "compact";
  onOpen: (task: TaskCardTask) => void;
  /** اگر داده شود، منوی کارت گزینهٔ «تغییر وضعیت» می‌گیرد (BDR-169-39 §6) */
  onStatusChange?: (task: TaskCardTask, nextStatus: TaskStatusKey) => void;
  statusOptions?: TaskStatusKey[];
  draggable?: boolean;
  onDragStart?: (e: React.DragEvent<HTMLDivElement>) => void;
  onDragEnd?: (e: React.DragEvent<HTMLDivElement>) => void;
  dragging?: boolean;
  className?: string;
}) {
  const status = normalizeTaskStatus(task.status) as TaskStatusKey;
  const closed = status === "COMPLETED" || status === "CANCELLED";
  const overdue = isTaskOverdue(task.dueDate ?? null, task.status);
  const assigneeName =
    task.assignee?.displayName?.trim() || task.assignee?.name?.trim() || task.assigneeName?.trim() || null;
  const assigneeJobTitle = task.assignee?.jobTitle ?? task.assigneeJobTitle ?? null;
  const options = statusOptions ?? BOARD_TASK_STATUSES;
  const compact = density === "compact";

  const metaRow = (
    <>
      {context === "global" && (
        <span className="inline-flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
          <FolderKanban className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="max-w-[140px] truncate">{task.projectName || "پروژه"}</span>
        </span>
      )}
      <PriorityBadge priority={task.priority as never} />
      {task.owningTeamName ? (
        <span className="inline-flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
          <Users className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="max-w-[110px] truncate">{task.owningTeamName}</span>
        </span>
      ) : (
        <span className="text-xs text-muted-foreground/75">بدون تیم</span>
      )}
    </>
  );

  const peopleTimeRow = (
    <>
      <span className="inline-flex min-w-0 items-center gap-1.5">
        {assigneeName ? (
          <>
            <UserAvatar
              name={assigneeName}
              size="sm"
              className="h-6 w-6"
              aria-hidden="true"
            />
            <span
              title={assigneeJobTitle ? `مسئول: ${assigneeName} (${assigneeJobTitle})` : `مسئول: ${assigneeName}`}
              className="max-w-[110px] truncate text-xs font-medium text-foreground"
            >
              {assigneeName}
            </span>
          </>
        ) : (
          <span className="inline-flex items-center gap-1 text-xs text-muted-foreground/80">
            <UserX className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            بدون مسئول
          </span>
        )}
      </span>
      <span className="inline-flex min-w-0 shrink-0 items-center gap-1 text-xs text-muted-foreground tabular-nums">
        <CalendarDays className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        {task.dueDate ? (
          <>
            {formatDate(task.dueDate)}
            {overdue && <OverdueBadge />}
          </>
        ) : (
          "بدون موعد"
        )}
      </span>
    </>
  );

  const counters = (
    <span className="flex items-center gap-2.5 text-xs text-muted-foreground tabular-nums">
      {typeof task.conversationCount === "number" && task.conversationCount > 0 && (
        <span className="inline-flex items-center gap-1" title="تعداد گفت‌وگوهای متصل">
          <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
          {faNum(task.conversationCount)}
        </span>
      )}
      {typeof task.attachmentCount === "number" && task.attachmentCount > 0 && (
        <span className="inline-flex items-center gap-1" title="تعداد پیوست‌ها">
          <Paperclip className="h-3.5 w-3.5" aria-hidden="true" />
          {faNum(task.attachmentCount)}
        </span>
      )}
      {typeof task.checklistTotal === "number" && task.checklistTotal > 0 && (
        <span className="inline-flex items-center gap-1" title="پیشرفت چک‌لیست">
          <ListChecks className="h-3.5 w-3.5" aria-hidden="true" />
          {faNum(task.checklistDone ?? 0)}/{faNum(task.checklistTotal)}
        </span>
      )}
      {typeof task.subtaskTotal === "number" && task.subtaskTotal > 0 && (
        <span className="inline-flex items-center gap-1" title="پیشرفت زیروظیفه‌ها">
          <GitBranch className="h-3.5 w-3.5" aria-hidden="true" />
          {faNum(task.subtaskDone ?? 0)}/{faNum(task.subtaskTotal)}
        </span>
      )}
    </span>
  );

  const hasCounters =
    (typeof task.conversationCount === "number" && task.conversationCount > 0) ||
    (typeof task.attachmentCount === "number" && task.attachmentCount > 0) ||
    (typeof task.checklistTotal === "number" && task.checklistTotal > 0) ||
    (typeof task.subtaskTotal === "number" && task.subtaskTotal > 0);

  return (
    <div
      data-task-card=""
      draggable={draggable}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onClick={() => onOpen(task)}
      className={cn(
        "group relative cursor-pointer rounded-xl border border-border/90 bg-card p-3 text-right shadow-[0_1px_2px_rgba(48,20,56,0.04)] transition-all hover:border-primary/30 hover:shadow-md",
        draggable && "active:cursor-grabbing",
        dragging && "opacity-40",
        task.isBlocked && "border-feedback-error/50 bg-status-changes-bg/50",
        className
      )}
    >
      {/* ردیف ۱: عنوان + نشان وضعیت */}
      <div className="flex items-start justify-between gap-1.5">
        <p
          title={task.title}
          className={cn(
            "min-w-0 flex-1 text-sm font-semibold leading-5 hover:text-primary",
            compact ? "truncate" : "line-clamp-2",
            closed && "text-muted-foreground line-through"
          )}
        >
          {task.title}
        </p>
        <StatusBadge status={status} size="sm" className="shrink-0" />
      </div>

      {/* دلیل وضعیت — یک خط خاکستری زیر عنوان (BDR-169-12 §6) */}
      {task.statusReason && (status === "CHANGES_REQUESTED" || status === "WAITING_FOR_DATA") && (
        <p className="mt-1 flex items-start gap-1 text-xs leading-5 text-muted-foreground">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="min-w-0 truncate">{task.statusReason}</span>
        </p>
      )}

      {/* ردیف ۲ و ۳ — در حالت compact در یک ردیف ادغام می‌شوند (BDR-169-35 §7) */}
      {compact ? (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-x-2.5 gap-y-1.5 border-t pt-2">
          {metaRow}
          {peopleTimeRow}
        </div>
      ) : (
        <>
          <div className="mt-2 flex flex-wrap items-center gap-2">{metaRow}</div>
          <div className="mt-2 flex items-center justify-between gap-2 border-t pt-2">
            {peopleTimeRow}
          </div>
        </>
      )}

      {hasCounters && <div className="mt-1.5">{counters}</div>}

      {/* منوی سه‌نقطه — ناحیهٔ لمس ۴۴px (BDR-169-20) */}
      <div className="absolute left-1 top-1 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label={`عملیات کارت ${task.title}`}
              onClick={(e) => e.stopPropagation()}
              className="flex h-11 w-11 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" onClick={(e) => e.stopPropagation()}>
            {onStatusChange && (
              <DropdownMenuSub>
                <DropdownMenuSubTrigger>تغییر وضعیت</DropdownMenuSubTrigger>
                <DropdownMenuSubContent>
                  {options.map((k) => (
                    <DropdownMenuItem key={k} disabled={k === status} onSelect={() => onStatusChange(task, k)}>
                      <StatusBadge status={k} size="sm" withIcon />
                      {k === status ? " (وضعیت فعلی)" : ""}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuSubContent>
              </DropdownMenuSub>
            )}
            {context === "global" && task.projectHref && (
              <DropdownMenuItem asChild>
                <a href={task.projectHref}>باز کردن در پروژه</a>
              </DropdownMenuItem>
            )}
            {task.taskHref && (
              <DropdownMenuItem
                onSelect={() => {
                  void navigator.clipboard?.writeText(`${window.location.origin}${task.taskHref}`);
                }}
              >
                کپی لینک
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}
