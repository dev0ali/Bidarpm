"use client";

import { useMemo } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowRightCircle, ArrowUp, Inbox, UserCheck } from "lucide-react";
import { toast } from "sonner";
import { moveBacklogTaskToBoard, reorderTasks, updateTask } from "@/lib/actions/tasks";
import { normalizeTaskStatus } from "@/lib/dashboard-helpers";
import type { EpicOption, ReleaseOption, TaskItem } from "./task-types";
import { TaskPriorityBadge, TaskTypeBadge } from "./task-badges";
import { TeamTag } from "./team-tag";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export function TaskBacklogView({
  projectId,
  tasks,
  epics = [],
  releases = [],
  readOnly = false,
  onOpenDetail,
  teamNameMap = {},
}: {
  projectId: string;
  tasks: TaskItem[];
  epics?: EpicOption[];
  releases?: ReleaseOption[];
  readOnly?: boolean;
  onOpenDetail: (task: TaskItem) => void;
  teamNameMap?: Record<string, string>;
}) {
  const router = useRouter();

  const backlogTasks = useMemo(
    () =>
      tasks
        .filter((t) => normalizeTaskStatus(t.status) === "BACKLOG")
        .sort((a, b) => (a.position ?? 0) - (b.position ?? 0)),
    [tasks]
  );

  async function handleMoveToBoard(task: TaskItem) {
    const res = await moveBacklogTaskToBoard(projectId, task.id);
    if (res.ok) {
      toast.success(`«${task.title}» به برد پروژه منتقل شد.`);
      router.refresh();
    } else {
      toast.error(res.error || "انتقال به برد ناموفق بود.", { duration: Infinity });
    }
  }

  async function swapPosition(index: number, delta: -1 | 1) {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= backlogTasks.length) return;
    const reordered = [...backlogTasks];
    const [item] = reordered.splice(index, 1);
    reordered.splice(nextIdx, 0, item);

    const payload = reordered.map((t, pos) => ({
      id: t.id,
      status: "BACKLOG",
      position: pos,
    }));
    const res = await reorderTasks(projectId, payload);
    if (res.ok) {
      router.refresh();
    } else {
      toast.error(res.error || "ذخیره ترتیب انجام نشد.", { duration: Infinity });
    }
  }

  async function quickAssign(
    task: TaskItem,
    field: "epicId" | "targetReleaseId",
    value: string
  ) {
    const fd = new FormData();
    fd.set("title", task.title);
    fd.set("status", normalizeTaskStatus(task.status));
    fd.set("priority", task.priority);
    fd.set("type", task.type ?? "TASK");
    if (task.isPrivate) fd.set("isPrivate", "on");
    fd.set(field, value === "NONE" ? "" : value);
    const res = await updateTask(projectId, task.id, { ok: false }, fd);
    if (res.ok) {
      toast.success("تخصیص ذخیره شد.");
      router.refresh();
    } else {
      toast.error(res.error || "ذخیره ناموفق بود.", { duration: Infinity });
    }
  }

  if (backlogTasks.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed bg-card p-8 text-center">
        <Inbox className="h-7 w-7 text-muted-foreground" />
        <p className="text-sm font-medium">صف بک‌لاگ (برنامه‌ریزی‌نشده) خالی است</p>
        <p className="max-w-md text-xs text-muted-foreground">
          ایده‌ها و وظایفی که هنوز وارد برد اجرایی نشده‌اند در این بخش نگهداری و اولویت‌بندی می‌شوند.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      {backlogTasks.map((t, idx) => {
        const assigneeName = t.assignee ? t.assignee.displayName || t.assignee.name : null;
        return (
          <div
            key={t.id}
            className="flex flex-col gap-3 rounded-2xl border border-border/90 bg-card p-4 shadow-[0_1px_2px_rgba(48,20,56,0.04)] transition-colors hover:border-primary/25 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <TaskTypeBadge type={t.type ?? "TASK"} />
                <TaskPriorityBadge priority={t.priority} />
                <TeamTag name={t.owningTeamId ? teamNameMap[t.owningTeamId] : null} />
                <button
                  type="button"
                  onClick={() => onOpenDetail(t)}
                  className="text-right text-sm font-medium text-foreground hover:text-primary hover:underline"
                >
                  {t.title}
                </button>
              </div>
              {t.description && (
                <p className="line-clamp-1 text-xs text-muted-foreground">{t.description}</p>
              )}
              {assigneeName && (
                <p className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                  <UserCheck className="h-3 w-3 text-primary" />
                  مسئول: {assigneeName}
                </p>
              )}
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2">
              {!readOnly && epics.length > 0 && t.type !== "EPIC" && (
                <Select
                  value={t.epicId ?? "NONE"}
                  onValueChange={(v) => quickAssign(t, "epicId", v)}
                >
                  <SelectTrigger className="h-8 w-32 text-xs">
                    <SelectValue placeholder="Epic..." />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">بدون Epic</SelectItem>
                    {epics.map((e) => (
                      <SelectItem key={e.id} value={e.id}>
                        {e.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}

              {!readOnly && releases.length > 0 && (
                <Select
                  value={t.targetReleaseId ?? "NONE"}
                  onValueChange={(v) => quickAssign(t, "targetReleaseId", v)}
                >
                  <SelectTrigger className="h-8 w-32 text-xs">
                    <SelectValue placeholder="نسخه هدف..." />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">بدون نسخه</SelectItem>
                    {releases.map((r) => (
                      <SelectItem key={r.id} value={r.id}>
                        {r.version}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}

              {!readOnly && (
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    disabled={idx === 0}
                    onClick={() => swapPosition(idx, -1)}
                    aria-label={`انتقال ${t.title} به بالا`}
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    disabled={idx === backlogTasks.length - 1}
                    onClick={() => swapPosition(idx, 1)}
                    aria-label={`انتقال ${t.title} به پایین`}
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => handleMoveToBoard(t)}
                    className="h-8 text-xs whitespace-nowrap"
                  >
                    <ArrowRightCircle className="ml-1 h-3.5 w-3.5 text-primary" />
                    انتقال به برد
                  </Button>
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
