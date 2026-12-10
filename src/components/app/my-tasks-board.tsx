"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Check,
  Kanban,
  List as ListIcon,
  Search,
  SlidersHorizontal,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { updateTaskStatus } from "@/lib/actions/tasks";
import {
  classifyMyTaskBucket,
  isTaskOverdue,
  normalizeTaskStatus,
} from "@/lib/dashboard-helpers";
import {
  BOARD_COLUMNS,
  BOARD_DROP_MENU_TITLE,
  BOARD_HELPER,
  READY_COLUMN_STATUS_ORDER,
  TASK_STATUS,
  type BoardColumnKey,
  type TaskStatusKey,
} from "@/lib/constants";
import { faNum } from "@/lib/format";
import { cn } from "@/lib/utils";
import { EmptyState } from "@/components/app/empty-state";
import { TaskCard, type TaskCardTask } from "@/components/app/task/task-card";
import { StatusBadge } from "@/components/app/status-badge";
import type { SavedViewItem } from "@/components/app/project/task-types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverAnchor,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

/**
 * BDR-169-46: «وظایف من» با همان برد چهارستونی پروژه (BOARD_COLUMNS + TaskCard).
 * بک‌لاگ روی ستون اول نمایش داده می‌شود؛ نمای «بک‌لاگ» به Chip وضعیت «بک‌لاگ» تبدیل شد
 * و مسیر ?view=backlog در صفحه به ?status=backlog هدایت می‌شود.
 */

export type MyTaskEntry = {
  id: string;
  projectId: string;
  projectName: string;
  projectColor: string;
  owningTeamId?: string | null;
  title: string;
  description: string;
  status: string;
  priority: string;
  type?: string;
  isBlocked?: boolean;
  blockedReason?: string;
  dueDate: Date | string | null;
  isPrivate: boolean;
  updatedAt: Date | string;
  assigneeId?: string | null;
  assigneeName?: string | null;
  assigneeJobTitle?: string | null;
  canManage: boolean;
};

type BucketFilter = "ALL" | "ALL_OPEN" | "TODAY" | "UPCOMING" | "OVERDUE" | "IN_PROGRESS" | "DONE";
type ViewMode = "BOARD" | "LIST";

const PRIORITY_RANK: Record<string, number> = {
  URGENT: 0,
  IMPORTANT: 1,
  NORMAL: 2,
};

function toCardTask(task: MyTaskEntry, teamNameMap: Record<string, string>): TaskCardTask {
  return {
    id: task.id,
    title: task.title,
    status: task.status,
    priority: task.priority,
    type: task.type,
    dueDate: task.dueDate,
    isBlocked: task.isBlocked,
    blockedReason: task.blockedReason,
    isPrivate: task.isPrivate,
    assigneeName: task.assigneeName,
    assigneeJobTitle: task.assigneeJobTitle,
    owningTeamName: task.owningTeamId ? teamNameMap[task.owningTeamId] ?? null : null,
    projectName: task.projectName,
    projectHref: `/projects/${task.projectId}`,
    taskHref: `/projects/${task.projectId}?tab=tasks&task=${task.id}`,
  };
}

/** BDR-169-46 §1: همان نگاشت برد چهارستونی — بدون getKanbanColumnForStatus (بک‌لاگ هم روی ستون اول است). */
function boardColumnForStatus(status: string): BoardColumnKey | null {
  const s = normalizeTaskStatus(status);
  for (const col of BOARD_COLUMNS) {
    if ((col.statuses as readonly string[]).includes(s)) return col.key;
  }
  return null;
}

export function MyTasksBoard({
  tasks,
  projects,
  teamNameMap = {},
  savedViews = [],
  currentUserId,
  onOpenTask,
}: {
  tasks: MyTaskEntry[];
  projects: { id: string; name: string }[];
  teamNameMap?: Record<string, string>;
  savedViews?: SavedViewItem[];
  currentUserId: string;
  onOpenTask?: (task: MyTaskEntry) => void;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [optimisticTasks, setOptimisticTasks] = useState<MyTaskEntry[]>(tasks);
  const [bucket, setBucket] = useState<BucketFilter>(() => {
    // BDR-169-46/40: پذیرش پارامترهای نشانی — ?overdue=1 برای مقصد KPI «دیررس».
    if (searchParams.get("overdue") === "1") return "OVERDUE";
    const f = searchParams.get("filter")?.toUpperCase();
    if (f === "OVERDUE" || f === "TODAY" || f === "UPCOMING" || f === "IN_PROGRESS" || f === "DONE") {
      return f;
    }
    return "ALL";
  });
  // BDR-169-46 §3: پیش‌فرض «واگذارشده به من»؛ ?assignee=all نمای همهٔ تیم‌ها را باز می‌کند.
  const [onlyAssignedToMe, setOnlyAssignedToMe] = useState(
    () => searchParams.get("assignee") !== "all"
  );
  const [selectedProjects, setSelectedProjects] = useState<string[]>([]);
  const [priorityFilter, setPriorityFilter] = useState<string>("ALL");
  // BDR-169-46 §2: Chip وضعیت دقیق (?status=… — از جمله backlog برای هدایت ?view=backlog)
  const [statusChip, setStatusChip] = useState<TaskStatusKey | null>(() => {
    const s = searchParams.get("status")?.toUpperCase();
    if (s && (TASK_STATUS as Record<string, unknown>)[s]) return s as TaskStatusKey;
    return null;
  });
  const [assigneeFilter, setAssigneeFilter] = useState<string>("ALL");
  const [query, setQuery] = useState("");
  const [sortBy, setSortBy] = useState<"dueDate" | "priority" | "updatedAt">("dueDate");
  const [viewMode, setViewMode] = useState<ViewMode>("BOARD");
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [dragOverColumn, setDragOverColumn] = useState<BoardColumnKey | null>(null);
  /** BDR-169-39 §5 (همان الگو): منوی «به کدام وضعیت؟» برای ستون چندوضعیتی */
  const [pendingDrop, setPendingDrop] = useState<{ task: MyTaskEntry; columnKey: BoardColumnKey } | null>(null);
  const [mobileCol, setMobileCol] = useState<BoardColumnKey>("ready");
  const touchStartRef = useRef<number | null>(null);

  useEffect(() => {
    setOptimisticTasks(tasks);
  }, [tasks]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("beidar-my-tasks-view");
      if (saved === "BOARD" || saved === "LIST") {
        setViewMode(saved);
      } else if (window.innerWidth < 768) {
        setViewMode("LIST");
      }
    } catch {
      // ignore
    }
  }, []);

  function changeViewMode(next: ViewMode) {
    setViewMode(next);
    try {
      localStorage.setItem("beidar-my-tasks-view", next);
    } catch {
      // ignore
    }
  }

  const scopedTasks = useMemo(
    () =>
      onlyAssignedToMe
        ? optimisticTasks.filter((t) => t.assigneeId === currentUserId)
        : optimisticTasks,
    [optimisticTasks, onlyAssignedToMe, currentUserId]
  );

  const counts = useMemo(() => {
    const now = new Date();
    let all = 0;
    let open = 0;
    let today = 0;
    let upcoming = 0;
    let overdue = 0;
    let inProgress = 0;
    let done = 0;

    for (const t of scopedTasks) {
      const norm = normalizeTaskStatus(t.status);
      all += 1;
      if (norm === "COMPLETED" || norm === "CANCELLED") {
        done += 1;
        continue;
      }
      open += 1;
      const b = classifyMyTaskBucket(t, now);
      if (b === "OVERDUE") overdue += 1;
      if (b === "TODAY") today += 1;
      if (b === "UPCOMING") upcoming += 1;
      if (norm === "IN_PROGRESS") inProgress += 1;
    }
    return { all, open, today, upcoming, overdue, inProgress, done };
  }, [scopedTasks]);

  const filtered = useMemo(() => {
    const now = new Date();
    const q = query.trim().toLowerCase();

    const list = scopedTasks.filter((t) => {
      const norm = normalizeTaskStatus(t.status);
      // BDR-169-46 §2: فیلتر پروژه چندانتخابی
      if (selectedProjects.length > 0 && !selectedProjects.includes(t.projectId)) return false;
      if (priorityFilter !== "ALL" && t.priority !== priorityFilter) return false;
      if (assigneeFilter !== "ALL" && t.assigneeId !== assigneeFilter) return false;
      if (q) {
        const hay = `${t.title} ${t.description} ${t.projectName} ${t.assigneeName ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      if (statusChip) return norm === statusChip;

      if (bucket === "ALL") return true;
      if (bucket === "DONE") return norm === "COMPLETED" || norm === "CANCELLED";
      if (norm === "COMPLETED" || norm === "CANCELLED") return false;

      if (bucket === "ALL_OPEN") return true;
      const b = classifyMyTaskBucket(t, now);
      if (bucket === "TODAY") return b === "TODAY";
      if (bucket === "UPCOMING") return b === "UPCOMING";
      if (bucket === "OVERDUE") return b === "OVERDUE";
      if (bucket === "IN_PROGRESS") return norm === "IN_PROGRESS";
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === "priority") {
        const pa = PRIORITY_RANK[a.priority] ?? 9;
        const pb = PRIORITY_RANK[b.priority] ?? 9;
        if (pa !== pb) return pa - pb;
      }
      if (sortBy === "dueDate") {
        const da = a.dueDate ? new Date(a.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
        const db = b.dueDate ? new Date(b.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
        if (da !== db) return da - db;
      }
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });
  }, [scopedTasks, bucket, selectedProjects, priorityFilter, statusChip, assigneeFilter, query, sortBy]);

  const activeFilterCount =
    (bucket !== "ALL" ? 1 : 0) +
    (statusChip !== null ? 1 : 0) +
    (priorityFilter !== "ALL" ? 1 : 0) +
    (assigneeFilter !== "ALL" ? 1 : 0) +
    (selectedProjects.length > 0 ? 1 : 0);

  const hasActiveFilters =
    onlyAssignedToMe ||
    bucket !== "ALL" ||
    selectedProjects.length > 0 ||
    priorityFilter !== "ALL" ||
    statusChip !== null ||
    assigneeFilter !== "ALL" ||
    query.trim() !== "";

  function clearFilters() {
    setOnlyAssignedToMe(true);
    setBucket("ALL");
    setSelectedProjects([]);
    setPriorityFilter("ALL");
    setStatusChip(null);
    setAssigneeFilter("ALL");
    setQuery("");
  }

  async function handleStatusChange(task: MyTaskEntry, nextStatusRaw: string) {
    if (!task.canManage) return;
    const nextStatus = normalizeTaskStatus(nextStatusRaw);
    const prev = optimisticTasks;
    setUpdatingId(task.id);
    setOptimisticTasks((curr) =>
      curr.map((x) => (x.id === task.id ? { ...x, status: nextStatus } : x))
    );
    const res = await updateTaskStatus(task.projectId, task.id, nextStatus);
    setUpdatingId(null);
    if (res.ok) {
      toast.success("وضعیت وظیفه به‌روزرسانی شد.");
      // رفتار فیلتر پس از Drag & Drop (v1.6.7): اگر وضعیت جدید از فیلتر وضعیت خارج شد،
      // فیلتر وضعیت خودکار به «همه» برمی‌گردد؛ بقیه فیلترها حفظ می‌شوند.
      if (statusChip && nextStatus !== statusChip) {
        setStatusChip(null);
        toast.info("وضعیت وظیفه تغییر کرد؛ فیلتر وضعیت برای نمایش نتیجه روی همه تنظیم شد.");
      }
      router.refresh();
    } else {
      setOptimisticTasks(prev);
      toast.error(res.error || "تغییر وضعیت انجام نشد.", { duration: Infinity });
    }
  }

  const filterTabs: { key: BucketFilter; label: string; count: number }[] = [
    { key: "ALL", label: "همه وظایف", count: counts.all },
    { key: "ALL_OPEN", label: "وظایف باز", count: counts.open },
    { key: "OVERDUE", label: "عقب‌افتاده", count: counts.overdue },
    { key: "TODAY", label: "امروز", count: counts.today },
    { key: "UPCOMING", label: "نزدیک موعد", count: counts.upcoming },
    { key: "IN_PROGRESS", label: "در حال انجام", count: counts.inProgress },
    { key: "DONE", label: "انجام‌شده / لغوشده", count: counts.done },
  ];

  const tasksByColumn = useMemo(() => {
    const map = new Map<BoardColumnKey, MyTaskEntry[]>();
    for (const col of BOARD_COLUMNS) map.set(col.key, []);
    for (const t of filtered) {
      const colKey = boardColumnForStatus(t.status);
      if (!colKey) continue;
      map.get(colKey)?.push(t);
    }
    for (const [key, list] of map) {
      const dueTime = (t: MyTaskEntry) =>
        t.dueDate ? new Date(t.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
      if (key === "ready") {
        list.sort((a, b) => {
          const sa = READY_COLUMN_STATUS_ORDER.indexOf(normalizeTaskStatus(a.status) as TaskStatusKey);
          const sb = READY_COLUMN_STATUS_ORDER.indexOf(normalizeTaskStatus(b.status) as TaskStatusKey);
          if (sa !== sb) return sa - sb;
          return dueTime(a) - dueTime(b);
        });
      } else if (key === "closed") {
        list.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
      } else {
        list.sort((a, b) => dueTime(a) - dueTime(b));
      }
    }
    return map;
  }, [filtered]);

  const statusOf = (t: MyTaskEntry) => normalizeTaskStatus(t.status) as TaskStatusKey;

  function handleDrop(colKey: BoardColumnKey, id: string) {
    const dragged = optimisticTasks.find((x) => x.id === id);
    if (!dragged || !dragged.canManage) return;
    const currCol = boardColumnForStatus(dragged.status);
    if (currCol === colKey) return;
    const col = BOARD_COLUMNS.find((c) => c.key === colKey);
    if (!col) return;
    const options = (col.statuses as readonly TaskStatusKey[]).filter(
      (s) => s !== statusOf(dragged)
    );
    if (options.length === 0) {
      toast.error("این کارت در ستون مقصد وضعیت مجازی ندارد و در جای خود ماند.", { duration: Infinity });
      return;
    }
    if (options.length === 1) {
      handleStatusChange(dragged, options[0]);
      return;
    }
    setPendingDrop({ task: dragged, columnKey: colKey });
  }

  const dropColumn = pendingDrop ? BOARD_COLUMNS.find((c) => c.key === pendingDrop.columnKey) : null;
  const dropOptions =
    dropColumn && pendingDrop
      ? (dropColumn.statuses as readonly TaskStatusKey[]).filter(
          (s) => s !== statusOf(pendingDrop.task)
        )
      : [];

  const openTask = (task: MyTaskEntry) => {
    if (onOpenTask) onOpenTask(task);
    else window.location.href = `/projects/${task.projectId}?tab=tasks&task=${task.id}`;
  };

  const projectOptions = projects;

  return (
    <div className="space-y-4">
      {/* BDR-169-57: نوار کنترل فشرده — فقط جست‌وجو، شمارنده، فیلتر پروژه،
          «واگذارشده به من»، «فیلتر وضعیت» و سوییچ نمای برد/فهرست. */}
      <div className="space-y-3 rounded-2xl border bg-card p-3 shadow-xs">
        <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="جست‌وجو در عنوان وظیفه، مسئول یا نام پروژه..."
              aria-label="جست‌وجو در وظایف من"
              className="h-9 pr-9 text-sm"
            />
          </div>

          {/* BDR-169-45 §3: شمارندهٔ «N مورد از M مورد» با اعلام aria-live */}
          <p className="text-xs text-muted-foreground tabular-nums" aria-live="polite">
            {faNum(filtered.length)} وظیفه از {faNum(scopedTasks.length)} وظیفه
          </p>

          <div className="flex flex-wrap items-center gap-2">
            {/* فیلتر پروژه چندانتخابی */}
            <Popover>
              <PopoverTrigger asChild>
                <Button type="button" variant="outline" size="sm" className="h-9 rounded-lg text-xs">
                  {selectedProjects.length === 0
                    ? "همه پروژه‌ها"
                    : `${faNum(selectedProjects.length)} پروژه انتخاب‌شده`}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="max-h-72 w-64 overflow-y-auto" dir="rtl" align="start">
                {projectOptions.length === 0 ? (
                  <p className="text-xs text-muted-foreground">پروژه‌ای در دسترس نیست.</p>
                ) : (
                  projectOptions.map((p) => {
                    const checked = selectedProjects.includes(p.id);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        role="menuitemcheckbox"
                        aria-checked={checked}
                        onClick={() =>
                          setSelectedProjects((prev) =>
                            prev.includes(p.id) ? prev.filter((x) => x !== p.id) : [...prev, p.id]
                          )
                        }
                        className="flex min-h-11 w-full items-center gap-2 rounded-md px-2 text-right text-xs hover:bg-muted"
                      >
                        <span
                          className={cn(
                            "flex h-4 w-4 shrink-0 items-center justify-center rounded border",
                            checked ? "border-primary bg-primary text-primary-foreground" : "border-border"
                          )}
                        >
                          {checked && <Check className="h-3 w-3" aria-hidden="true" />}
                        </span>
                        <span className="truncate">{p.name}</span>
                      </button>
                    );
                  })
                )}
              </PopoverContent>
            </Popover>

            {/* «فقط واگذارشده به من / همهٔ تیم‌های من» */}
            <Button
              type="button"
              variant={onlyAssignedToMe ? "default" : "outline"}
              size="sm"
              onClick={() => setOnlyAssignedToMe((v) => !v)}
              aria-pressed={onlyAssignedToMe}
              className="h-9 rounded-lg text-xs"
            >
              {onlyAssignedToMe ? <UserCheck className="ml-1 h-3.5 w-3.5" /> : <Users className="ml-1 h-3.5 w-3.5" />}
              {onlyAssignedToMe ? "فقط واگذارشده به من" : "همهٔ تیم‌های من"}
            </Button>

            {/* فیلتر وضعیت — Chipهای ۹گانه و فیلترهای بیشتر داخل Popover */}
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-9 rounded-lg text-xs"
                  aria-label="فیلتر وضعیت"
                >
                  <SlidersHorizontal className="ml-1 h-3.5 w-3.5" aria-hidden="true" />
                  فیلتر وضعیت
                  {activeFilterCount > 0 && (
                    <span className="tabular-nums rounded-full bg-brand-gold px-1.5 py-0.5 text-[11px] font-bold leading-none text-[#3a2604]">
                      {faNum(activeFilterCount)}
                    </span>
                  )}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-80" dir="rtl" align="start">
                <p className="mb-2 text-xs font-semibold text-muted-foreground">بازهٔ زمانی</p>
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="فیلتر بازهٔ زمانی">
                  {filterTabs.map((tab) => {
                    const active = bucket === tab.key;
                    return (
                      <button
                        key={tab.key}
                        type="button"
                        onClick={() => setBucket(tab.key)}
                        aria-pressed={active}
                        className={cn(
                          "rounded-md border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap tabular-nums",
                          active
                            ? "border-primary bg-primary text-primary-foreground"
                            : "bg-card text-muted-foreground hover:bg-muted hover:text-foreground"
                        )}
                      >
                        {tab.label}: {faNum(tab.count)}
                      </button>
                    );
                  })}
                </div>

                <p className="mb-2 mt-4 text-xs font-semibold text-muted-foreground">وضعیت دقیق</p>
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="فیلتر وضعیت دقیق">
                  <button
                    type="button"
                    onClick={() => setStatusChip(null)}
                    aria-pressed={statusChip === null}
                    className={cn(
                      "min-h-8 rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                      statusChip === null
                        ? "border-primary bg-brand-soft text-primary"
                        : "border-border bg-card text-muted-foreground hover:text-foreground"
                    )}
                  >
                    همه
                  </button>
                  {BOARD_COLUMNS.flatMap((col) =>
                    (col.statuses as readonly TaskStatusKey[]).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setStatusChip((prev) => (prev === st ? null : st))}
                        aria-pressed={statusChip === st}
                        className={cn(
                          "min-h-8 rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                          statusChip === st
                            ? "border-primary bg-brand-soft text-primary"
                            : "border-border bg-card text-muted-foreground hover:text-foreground"
                        )}
                      >
                        {TASK_STATUS[st]?.label ?? st}
                      </button>
                    ))
                  )}
                </div>

                <p className="mb-2 mt-4 text-xs font-semibold text-muted-foreground">فیلترهای بیشتر</p>
                <div className="grid gap-2 sm:grid-cols-3">
                  <Select value={priorityFilter} onValueChange={setPriorityFilter}>
                    <SelectTrigger className="h-8 text-xs" aria-label="فیلتر اولویت">
                      <SelectValue placeholder="همه اولویت‌ها" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">همه اولویت‌ها</SelectItem>
                      <SelectItem value="URGENT">فوری</SelectItem>
                      <SelectItem value="IMPORTANT">بالا</SelectItem>
                      <SelectItem value="NORMAL">عادی</SelectItem>
                    </SelectContent>
                  </Select>

                  <Select value={assigneeFilter} onValueChange={setAssigneeFilter}>
                    <SelectTrigger className="h-8 text-xs" aria-label="فیلتر مسئول انجام">
                      <SelectValue placeholder="همه مسئول‌ها" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">همه مسئول‌ها</SelectItem>
                      {Array.from(
                        new Map(
                          optimisticTasks
                            .filter((t) => t.assigneeId && t.assigneeName)
                            .map((t) => [t.assigneeId as string, t.assigneeName as string])
                        ).entries()
                      ).map(([id, name]) => (
                        <SelectItem key={id} value={id}>
                          {name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <Select
                    value={sortBy}
                    onValueChange={(v) => setSortBy(v as "dueDate" | "priority" | "updatedAt")}
                  >
                    <SelectTrigger className="h-8 text-xs" aria-label="مرتب‌سازی">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="dueDate">نزدیک‌ترین موعد</SelectItem>
                      <SelectItem value="priority">اولویت</SelectItem>
                      <SelectItem value="updatedAt">آخرین تغییر</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                    حذف فیلترها
                  </button>
                )}
              </PopoverContent>
            </Popover>

            {/* سوییچ نمای برد/فهرست — دکمهٔ دوحالتهٔ کوچک */}
            <div
              className="flex items-center gap-0.5 rounded-lg border border-border/60 bg-muted/75 p-0.5"
              role="group"
              aria-label="نوع نمایش وظایف"
            >
              <button
                type="button"
                onClick={() => changeViewMode("BOARD")}
                aria-pressed={viewMode === "BOARD"}
                aria-label="نمای برد کانبان"
                title="نمای برد کانبان"
                className={cn(
                  "inline-flex h-7 w-7 items-center justify-center rounded-md transition-colors",
                  viewMode === "BOARD"
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "text-muted-foreground hover:bg-card/60 hover:text-foreground"
                )}
              >
                <Kanban className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => changeViewMode("LIST")}
                aria-pressed={viewMode === "LIST"}
                aria-label="نمای فهرست"
                title="نمای فهرست"
                className={cn(
                  "inline-flex h-7 w-7 items-center justify-center rounded-md transition-colors",
                  viewMode === "LIST"
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "text-muted-foreground hover:bg-card/60 hover:text-foreground"
                )}
              >
                <ListIcon className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs leading-5 text-muted-foreground">
            {BOARD_HELPER.movable}
          </p>
          {(selectedProjects.length > 0 ||
            bucket !== "ALL" ||
            statusChip !== null ||
            priorityFilter !== "ALL" ||
            assigneeFilter !== "ALL" ||
            !onlyAssignedToMe ||
            query.trim() !== "") && (
            <div className="flex flex-wrap items-center gap-1.5" aria-label="فیلترهای فعال">
              {!onlyAssignedToMe && (
                <button
                  type="button"
                  onClick={() => setOnlyAssignedToMe(true)}
                  className="inline-flex items-center gap-1 rounded-full border border-primary/30 bg-brand-soft px-2.5 py-0.5 text-xs font-medium text-primary hover:bg-primary/15"
                >
                  همهٔ تیم‌های من
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              )}
              {bucket !== "ALL" && (
                <button
                  type="button"
                  onClick={() => setBucket("ALL")}
                  className="inline-flex items-center gap-1 rounded-full border border-primary/30 bg-brand-soft px-2.5 py-0.5 text-xs font-medium text-primary hover:bg-primary/15"
                >
                  {filterTabs.find((t) => t.key === bucket)?.label ?? bucket}
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              )}
              {statusChip && (
                <button
                  type="button"
                  onClick={() => setStatusChip(null)}
                  className="inline-flex items-center gap-1 rounded-full border border-primary/30 bg-brand-soft px-2.5 py-0.5 text-xs font-medium text-primary hover:bg-primary/15"
                >
                  وضعیت: {TASK_STATUS[statusChip]?.label ?? statusChip}
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              )}
              {priorityFilter !== "ALL" && (
                <button
                  type="button"
                  onClick={() => setPriorityFilter("ALL")}
                  className="inline-flex items-center gap-1 rounded-full border border-primary/30 bg-brand-soft px-2.5 py-0.5 text-xs font-medium text-primary hover:bg-primary/15"
                >
                  اولویت: {priorityFilter === "URGENT" ? "فوری" : priorityFilter === "IMPORTANT" ? "بالا" : "عادی"}
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              )}
              {selectedProjects.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedProjects([])}
                  className="inline-flex items-center gap-1 rounded-full border border-primary/30 bg-brand-soft px-2.5 py-0.5 text-xs font-medium text-primary hover:bg-primary/15"
                >
                  پروژه‌ها ({faNum(selectedProjects.length)})
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              )}
              {assigneeFilter !== "ALL" && (
                <button
                  type="button"
                  onClick={() => setAssigneeFilter("ALL")}
                  className="inline-flex items-center gap-1 rounded-full border border-primary/30 bg-brand-soft px-2.5 py-0.5 text-xs font-medium text-primary hover:bg-primary/15"
                >
                  مسئول مشخص
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              )}
              {query.trim() !== "" && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  className="inline-flex items-center gap-1 rounded-full border border-primary/30 bg-brand-soft px-2.5 py-0.5 text-xs font-medium text-primary hover:bg-primary/15"
                >
                  جست‌وجو: {query.trim()}
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                onClick={clearFilters}
                className="text-xs font-medium text-muted-foreground underline underline-offset-4 hover:text-foreground"
              >
                پاک‌کردن همه
              </button>
            </div>
          )}
        </div>
      </div>

      {optimisticTasks.length === 0 ? (
        <EmptyState
          title="هنوز وظیفه‌ای ثبت نشده است"
          description="از دکمهٔ «+ ثبت وظیفه» در بالای صفحه یا وارد شدن به یکی از پروژه‌ها اولین وظیفه را ثبت کنید."
          action={
            <Button asChild>
              <Link href="/projects">مشاهده پروژه‌ها</Link>
            </Button>
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<AlertTriangle className="h-5 w-5 text-status-waitingdata-fg" />}
          title="در این بخش وظیفه‌ای یافت نشد"
          description="فیلتر انتخاب‌شده یا عبارت جست‌وجو را تغییر دهید تا وظایف دیگر نمایش داده شوند."
          action={
            <Button type="button" variant="outline" onClick={clearFilters}>
              نمایش همه وظایف باز
            </Button>
          }
        />
      ) : viewMode === "BOARD" ? (
        <div className="space-y-3">
          {/* BDR-169-20 §4: انتخاب‌گر ستون با شمارنده در موبایل */}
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

          <div className="grid min-w-0 grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
            {BOARD_COLUMNS.map((col) => {
              const colTasks = tasksByColumn.get(col.key) ?? [];
              const isOver = dragOverColumn === col.key;
              return (
                <div
                  key={col.key}
                  onDragOver={(e) => {
                    if (!draggedTaskId) return;
                    const dragged = optimisticTasks.find((x) => x.id === draggedTaskId);
                    if (!dragged?.canManage) return;
                    e.preventDefault();
                    if (dragOverColumn !== col.key) setDragOverColumn(col.key);
                  }}
                  onDragLeave={() => {
                    if (dragOverColumn === col.key) setDragOverColumn(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOverColumn(null);
                    const id = e.dataTransfer.getData("text/plain") || draggedTaskId;
                    setDraggedTaskId(null);
                    if (!id) return;
                    handleDrop(col.key, id);
                  }}
                  className={cn(
                    "flex min-h-[260px] min-w-0 flex-col rounded-2xl border border-border/70 bg-muted/55 p-3 transition-colors",
                    isOver && "bg-brand-soft/60 ring-2 ring-primary/40",
                    mobileCol !== col.key && "hidden",
                    "md:flex"
                  )}
                >
                  <div className="mb-3 flex items-start justify-between gap-1.5 border-b border-border/50 pb-2">
                    <div className="min-w-0">
                      <span className="truncate text-xs font-bold text-foreground">{col.title}</span>
                      <p className="mt-0.5 truncate text-xs text-muted-foreground">{col.subtitle}</p>
                    </div>
                    <span
                      aria-label={`تعداد کارت‌های قابل مشاهده در ${col.title}`}
                      className="shrink-0 text-[20px] font-extrabold leading-none text-foreground tabular-nums"
                    >
                      {faNum(colTasks.length)}
                    </span>
                  </div>

                  <div className="flex-1 space-y-2.5">
                    {colTasks.length === 0 ? (
                      <div className="flex min-h-[84px] items-center justify-center rounded-xl border border-dashed border-border/80 bg-card/40 p-4 text-center text-xs text-muted-foreground">
                        {statusChip ? "با این فیلترها کارتی در این ستون نیست" : "وظیفه‌ای در این ستون نیست"}
                      </div>
                    ) : (
                      colTasks.map((task) => (
                        <TaskCard
                          key={task.id}
                          task={toCardTask(task, teamNameMap)}
                          context="global"
                          density="normal"
                          dragging={draggedTaskId === task.id}
                          draggable={task.canManage}
                          onDragStart={(e) => {
                            if (!task.canManage) return;
                            setDraggedTaskId(task.id);
                            e.dataTransfer.setData("text/plain", task.id);
                            e.dataTransfer.effectAllowed = "move";
                          }}
                          onDragEnd={() => {
                            setDraggedTaskId(null);
                            setDragOverColumn(null);
                          }}
                          onOpen={() => openTask(task)}
                          onStatusChange={
                            task.canManage && updatingId !== task.id
                              ? (_t, nextStatus) => handleStatusChange(task, nextStatus)
                              : undefined
                          }
                        />
                      ))
                    )}
                  </div>

                  {/* BDR-169-39 §5: منوی «به کدام وضعیت؟» برای ستون چندوضعیتی */}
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
                              if (drop) handleStatusChange(drop.task, s);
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
        </div>
      ) : (
        /* BDR-169-46 §4: نمای فهرست — همان TaskCard در حالت compact در یک ستون (نه جدول) */
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {filtered.map((task) => (
            <TaskCard
              key={task.id}
              task={toCardTask(task, teamNameMap)}
              context="global"
              density="compact"
              onOpen={() => openTask(task)}
              onStatusChange={
                task.canManage && updatingId !== task.id
                  ? (_t, nextStatus) => handleStatusChange(task, nextStatus)
                  : undefined
              }
            />
          ))}
        </div>
      )}
    </div>
  );
}
