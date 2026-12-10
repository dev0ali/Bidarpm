"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Eye, Lock } from "lucide-react";
import { toast } from "sonner";
import { bulkUpdateTasks, updateTaskStatus } from "@/lib/actions/tasks";
import { CANONICAL_TASK_STATUSES, TASK_PRIORITY, TASK_STATUS } from "@/lib/constants";
import { faNum, formatDate } from "@/lib/format";
import { isTaskOverdue, normalizeTaskStatus } from "@/lib/dashboard-helpers";
import { parseLabelsJson } from "@/lib/workflow-helpers";
import type { TaskItem } from "./task-types";
import {
  TaskBlockedBadge,
  TaskPriorityBadge,
  TaskStatusBadge,
  TaskTypeBadge,
} from "./task-badges";
import { TeamTag } from "./team-tag";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";

export function TaskTableView({
  projectId,
  tasks,
  projectLabels = [],
  readOnly = false,
  selectedTaskId,
  teamNameMap = {},
  onOpenDetail,
}: {
  projectId: string;
  tasks: TaskItem[];
  projectLabels?: string[];
  readOnly?: boolean;
  selectedTaskId?: string;
  teamNameMap?: Record<string, string>;
  onOpenDetail: (task: TaskItem) => void;
}) {
  const router = useRouter();
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkStatus, setBulkStatus] = useState("NONE");
  const [bulkPriority, setBulkPriority] = useState("NONE");
  const [bulkLabel, setBulkLabel] = useState("NONE");
  const [bulkPending, setBulkPending] = useState(false);

  const allChecked = tasks.length > 0 && selectedIds.length === tasks.length;

  function toggleAll(checked: boolean) {
    setSelectedIds(checked ? tasks.map((t) => t.id) : []);
  }

  function toggleOne(id: string, checked: boolean) {
    setSelectedIds((prev) =>
      checked ? [...prev, id] : prev.filter((x) => x !== id)
    );
  }

  async function handleQuickStatus(task: TaskItem, nextStatus: string) {
    const res = await updateTaskStatus(projectId, task.id, nextStatus);
    if (res.ok) {
      toast.success("وضعیت وظیفه تغییر کرد.");
      router.refresh();
    } else {
      toast.error(res.error || "تغییر وضعیت ناموفق بود.", { duration: Infinity });
    }
  }

  async function handleBulkApply() {
    if (selectedIds.length === 0) return;
    if (bulkStatus === "NONE" && bulkPriority === "NONE" && bulkLabel === "NONE") {
      toast.error("حداقل یک تغییر گروهی را انتخاب کنید.", { duration: Infinity });
      return;
    }
    setBulkPending(true);
    const res = await bulkUpdateTasks(projectId, selectedIds, {
      status: bulkStatus === "NONE" ? undefined : bulkStatus,
      priority: bulkPriority === "NONE" ? undefined : bulkPriority,
      addLabel: bulkLabel === "NONE" ? undefined : bulkLabel,
    });
    setBulkPending(false);
    if (res.ok) {
      toast.success("تغییر گروهی انجام شد.");
      setSelectedIds([]);
      setBulkStatus("NONE");
      setBulkPriority("NONE");
      setBulkLabel("NONE");
      router.refresh();
    } else {
      toast.error(res.error || "تغییر گروهی ناموفق بود.", { duration: Infinity });
    }
  }

  return (
    <div className="space-y-3">
      {!readOnly && selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-primary/25 bg-brand-soft/55 p-3 text-xs">
          <span className="font-semibold text-foreground tabular-nums">
            {faNum(selectedIds.length)} وظیفه انتخاب شده:
          </span>

          <Select value={bulkStatus} onValueChange={setBulkStatus}>
            <SelectTrigger className="h-8 w-44 bg-card text-xs">
              <SelectValue placeholder="تغییر وضعیت..." />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="NONE">بدون تغییر وضعیت</SelectItem>
              {CANONICAL_TASK_STATUSES.map((k) => (
                <SelectItem key={k} value={k}>
                  {TASK_STATUS[k].label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={bulkPriority} onValueChange={setBulkPriority}>
            <SelectTrigger className="h-8 w-32 bg-card text-xs">
              <SelectValue placeholder="تغییر اولویت..." />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="NONE">بدون تغییر اولویت</SelectItem>
              <SelectItem value="NORMAL">{TASK_PRIORITY.NORMAL.label}</SelectItem>
              <SelectItem value="IMPORTANT">{TASK_PRIORITY.IMPORTANT.label}</SelectItem>
              <SelectItem value="URGENT">{TASK_PRIORITY.URGENT.label}</SelectItem>
            </SelectContent>
          </Select>

          {projectLabels.length > 0 && (
            <Select value={bulkLabel} onValueChange={setBulkLabel}>
              <SelectTrigger className="h-8 w-36 bg-card text-xs">
                <SelectValue placeholder="افزودن برچسب..." />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="NONE">بدون برچسب</SelectItem>
                {projectLabels.map((lbl) => (
                  <SelectItem key={lbl} value={lbl}>
                    {lbl}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          <Button type="button" size="sm" onClick={handleBulkApply} disabled={bulkPending} className="h-8 text-xs">
            {bulkPending ? "در حال اعمال..." : "اعمال تغییر"}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => setSelectedIds([])}
            className="h-8 text-xs"
          >
            لغو انتخاب
          </Button>
        </div>
      )}

      {/* نمای جدول دسکتاپ */}
      <div className="hidden overflow-hidden rounded-2xl border border-border/90 bg-card shadow-[0_1px_2px_rgba(48,20,56,0.04)] md:block">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              {!readOnly && (
                <TableHead className="w-10">
                  <Checkbox
                    checked={allChecked}
                    onCheckedChange={(v) => toggleAll(Boolean(v))}
                    aria-label="انتخاب همه وظایف"
                  />
                </TableHead>
              )}
              <TableHead className="text-right">عنوان وظیفه</TableHead>
              <TableHead className="text-right">وضعیت</TableHead>
              <TableHead className="text-right">اولویت</TableHead>
              <TableHead className="text-right">نوع</TableHead>
              <TableHead className="text-right">موعد</TableHead>
              <TableHead className="text-right">مسئول انجام</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {tasks.map((t) => {
              const normStatus = normalizeTaskStatus(t.status);
              const overdue = isTaskOverdue(t.dueDate, t.status);
              const isSelected = selectedIds.includes(t.id);
              const labels = parseLabelsJson(t.labelsJson);
              const assigneeName = t.assignee ? t.assignee.displayName || t.assignee.name : null;
              return (
                <TableRow
                  key={t.id}
                  className={cn(
                    selectedTaskId === t.id && "bg-brand-soft/30",
                    t.isBlocked && "bg-rose-50/30"
                  )}
                >
                  {!readOnly && (
                    <TableCell>
                      <Checkbox
                        checked={isSelected}
                        onCheckedChange={(v) => toggleOne(t.id, Boolean(v))}
                        aria-label={`انتخاب ${t.title}`}
                      />
                    </TableCell>
                  )}
                  <TableCell className="max-w-[340px]">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onOpenDetail(t)}
                          className={cn(
                            "text-right text-sm font-medium hover:text-primary hover:underline",
                            normStatus === "COMPLETED" && "text-muted-foreground line-through"
                          )}
                        >
                          {t.title}
                        </button>
                        {t.isBlocked && <TaskBlockedBadge reason={t.blockedReason} />}
                      </div>
                      {(t.epic || t.targetRelease || labels.length > 0) && (
                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                          {t.epic && (
                            <span className="max-w-[140px] truncate rounded bg-amber-50 px-1.5 py-0.5 text-amber-800">
                              {t.epic.title}
                            </span>
                          )}
                          {t.targetRelease && (
                            <span className="rounded bg-muted px-1.5 py-0.5 text-primary">
                              نسخه {t.targetRelease.version}
                            </span>
                          )}
                          {labels.slice(0, 2).map((lbl) => (
                            <span key={lbl} className="rounded bg-muted px-1.5 py-0.5 text-foreground/70">
                              #{lbl}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    {readOnly ? (
                      <TaskStatusBadge status={normStatus} />
                    ) : (
                      <Select value={normStatus} onValueChange={(v) => handleQuickStatus(t, v)}>
                        <SelectTrigger className="h-8 w-40 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {CANONICAL_TASK_STATUSES.map((k) => (
                            <SelectItem key={k} value={k}>
                              {TASK_STATUS[k].label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  </TableCell>
                  <TableCell>
                    <TaskPriorityBadge priority={t.priority} />
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <TaskTypeBadge type={t.type ?? "TASK"} />
                      <TeamTag name={t.owningTeamId ? teamNameMap[t.owningTeamId] : null} />
                    </div>
                  </TableCell>
                  <TableCell className="text-xs">
                    {t.dueDate ? (
                      <div className="tabular-nums">
                        <span
                          className={cn(
                            "inline-flex items-center gap-1",
                            overdue && "font-semibold text-rose-600"
                          )}
                        >
                          {overdue && <AlertTriangle className="h-3.5 w-3.5" />}
                          {formatDate(t.dueDate)}
                        </span>
                        {overdue && (
                          <span className="mt-0.5 block text-xs font-medium text-rose-600">
                            عقب‌افتاده
                          </span>
                        )}
                      </div>
                    ) : (
                      <span className="text-muted-foreground">بدون موعد</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center justify-between gap-2">
                      {assigneeName ? (
                        <div className="flex min-w-0 items-center gap-1.5">
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                            {assigneeName.charAt(0)}
                          </span>
                          <span className="max-w-[120px] truncate text-xs text-foreground">
                            {assigneeName}
                          </span>
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">بدون مسئول</span>
                      )}
                      <span
                        title={t.isPrivate ? "فقط داخلی" : "قابل مشاهده برای اعضای پروژه و ناظران"}
                        className="shrink-0 text-muted-foreground/70"
                      >
                        {t.isPrivate ? <Lock className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      </span>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        <p className="border-t px-4 py-2 text-xs text-muted-foreground tabular-nums">
          نمایش {faNum(tasks.length)} وظیفه
        </p>
      </div>

      {/* نمای کارت موبایل */}
      <div className="space-y-2 md:hidden">
        {tasks.map((t) => {
          const normStatus = normalizeTaskStatus(t.status);
          const overdue = isTaskOverdue(t.dueDate, t.status);
          const assigneeName = t.assignee ? t.assignee.displayName || t.assignee.name : null;
          return (
            <div
              key={t.id}
              className={cn(
                "space-y-2 rounded-xl border bg-card p-3 shadow-xs",
                overdue && "border-rose-300",
                selectedTaskId === t.id && "ring-2 ring-primary/40"
              )}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <TaskTypeBadge type={t.type ?? "TASK"} compact />
                  <TaskPriorityBadge priority={t.priority} />
                  <TeamTag name={t.owningTeamId ? teamNameMap[t.owningTeamId] : null} />
                  {t.isBlocked && <TaskBlockedBadge reason={t.blockedReason} />}
                </div>
                {readOnly ? (
                  <TaskStatusBadge status={normStatus} />
                ) : (
                  <Select value={normStatus} onValueChange={(v) => handleQuickStatus(t, v)}>
                    <SelectTrigger className="h-7 w-36 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {CANONICAL_TASK_STATUSES.map((k) => (
                        <SelectItem key={k} value={k}>
                          {TASK_STATUS[k].label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>
              <button
                type="button"
                onClick={() => onOpenDetail(t)}
                className={cn(
                  "block text-right text-sm font-medium text-foreground hover:text-primary",
                  normStatus === "COMPLETED" && "text-muted-foreground line-through"
                )}
              >
                {t.title}
              </button>
              <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground tabular-nums">
                <span>{assigneeName ? `مسئول: ${assigneeName}` : "بدون مسئول"}</span>
                {t.dueDate && (
                  <span className={overdue ? "font-medium text-rose-600" : ""}>
                    موعد: {formatDate(t.dueDate)}
                  </span>
                )}
                {t.epic && <span>{t.epic.title}</span>}
                {t.isPrivate && <span>فقط داخلی</span>}
              </div>
            </div>
          );
        })}
        <p className="px-1 text-xs text-muted-foreground tabular-nums">
          نمایش {faNum(tasks.length)} وظیفه
        </p>
      </div>
    </div>
  );
}
