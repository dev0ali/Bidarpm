"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  ChevronDown,
  Inbox,
  Kanban,
  List,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
  Tag,
  Wrench,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { updateProjectLabels } from "@/lib/actions/tasks";
import {
  CANONICAL_TASK_STATUSES,
  TASK_PRIORITY,
  TASK_STATUS,
  TASK_TYPE,
  type TaskStatusKey,
} from "@/lib/constants";
import { faNum, formatDate } from "@/lib/format";
import { isTaskOverdue, normalizeTaskStatus } from "@/lib/dashboard-helpers";
import {
  computeGroupProgress,
  filterAndSortTasks,
} from "@/lib/workflow-helpers";
import type {
  EpicOption,
  MilestoneOption,
  ReleaseOption,
  SavedViewItem,
  TaskActivityItem,
  TaskItem,
  TaskRelatedConversation,
} from "./task-types";
import { NewTaskDialog } from "./new-task-dialog";
import { TaskDetailSheet } from "./task-detail-sheet";
import { TaskKanbanBoard } from "./task-kanban-board";
import { TaskTableView } from "./task-table-view";
import { TaskBacklogView } from "./task-backlog-view";
import { StatusGuidePopover } from "./status-guide-popover";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/app/empty-state";
import { cn } from "@/lib/utils";

type ViewMode = "BOARD" | "LIST" | "BACKLOG";

export function TaskList({
  projectId,
  tasks,
  documents = [],
  releases = [],
  milestones = [],
  projectLabels = [],
  savedViews = [],
  conversations = [],
  activities = [],
  viewerRole,
  selectedTaskId,
  readOnly = false,
  openNew = false,
  teams = [],
  myTeamName = null,
  currentUserId = "",
}: {
  projectId: string;
  tasks: TaskItem[];
  documents?: { id: string; title: string }[];
  releases?: ReleaseOption[];
  milestones?: MilestoneOption[];
  projectLabels?: string[];
  savedViews?: SavedViewItem[];
  conversations?: TaskRelatedConversation[];
  activities?: TaskActivityItem[];
  viewerRole?: string;
  selectedTaskId?: string;
  readOnly?: boolean;
  openNew?: boolean;
  teams?: { id: string; name: string; isActive?: boolean }[];
  myTeamName?: string | null;
  currentUserId?: string;
}) {
  const isProjectManager = viewerRole === "PROJECT_MANAGER";
  const editLockedForDetail = (t: TaskItem | null) => {
    if (!t) return false;
    if (isProjectManager) return false;
    if (t.createdByUserId !== currentUserId) return true;
    return Date.now() - new Date(t.createdAt).getTime() > 5 * 60 * 1000;
  };
  const teamNameMap = Object.fromEntries(teams.map((t) => [t.id, t.name]) as [string, string][]);
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    const paramView = searchParams.get("view");
    if (paramView === "BOARD" || paramView === "LIST" || paramView === "BACKLOG") {
      if (readOnly && paramView === "BACKLOG") return "BOARD";
      return paramView;
    }
    return "BOARD";
  });

  useEffect(() => {
    try {
      const paramView = searchParams.get("view");
      if (paramView) return;
      const saved = localStorage.getItem(`beidar-task-view-${readOnly ? "client" : "dev"}-${projectId}`);
      if (saved === "BOARD" || saved === "LIST" || (saved === "BACKLOG" && !readOnly)) {
        setViewMode(saved);
      }
    } catch {
      // ignore storage failure
    }
  }, [projectId, readOnly, searchParams]);

  function changeViewMode(next: ViewMode) {
    setViewMode(next);
    try {
      localStorage.setItem(`beidar-task-view-${readOnly ? "client" : "dev"}-${projectId}`, next);
    } catch {
      // ignore
    }
  }

  const [query, setQuery] = useState(() => searchParams.get("q") ?? "");
  const [statusFilter, setStatusFilter] = useState(() => searchParams.get("status") ?? "ALL");
  const [priorityFilter, setPriorityFilter] = useState(() => searchParams.get("priority") ?? "ALL");
  const [typeFilter, setTypeFilter] = useState(() => searchParams.get("type") ?? "ALL");
  const [epicFilter, setEpicFilter] = useState(() => searchParams.get("epic") ?? "ALL");
  const [labelFilter, setLabelFilter] = useState(() => searchParams.get("label") ?? "ALL");
  const [overdueOnly, setOverdueOnly] = useState(() => searchParams.get("overdue") === "1");
  const [blockedOnly, setBlockedOnly] = useState(() => searchParams.get("blocked") === "1");
  const [sortBy, setSortBy] = useState<"default" | "dueDate" | "updatedAt" | "position">(
    () =>
      (searchParams.get("sort") as "default" | "dueDate" | "updatedAt" | "position") ||
      "default"
  );

  // همگام‌سازی سبک با URL برای حفظ فیلترها در رفرش
  useEffect(() => {
    const next = new URLSearchParams(searchParams.toString());
    const defaultView = "BOARD";
    if (viewMode !== defaultView) next.set("view", viewMode);
    else next.delete("view");
    if (query.trim()) next.set("q", query.trim());
    else next.delete("q");
    if (statusFilter !== "ALL") next.set("status", statusFilter);
    else next.delete("status");
    if (priorityFilter !== "ALL") next.set("priority", priorityFilter);
    else next.delete("priority");
    if (typeFilter !== "ALL") next.set("type", typeFilter);
    else next.delete("type");
    if (epicFilter !== "ALL") next.set("epic", epicFilter);
    else next.delete("epic");
    if (labelFilter !== "ALL") next.set("label", labelFilter);
    else next.delete("label");
    if (overdueOnly) next.set("overdue", "1");
    else next.delete("overdue");
    if (blockedOnly) next.set("blocked", "1");
    else next.delete("blocked");
    if (sortBy !== "default") next.set("sort", sortBy);
    else next.delete("sort");

    const nextStr = next.toString();
    if (nextStr !== searchParams.toString()) {
      router.replace(`${pathname}?${nextStr}`, { scroll: false });
    }
  }, [
    viewMode,
    query,
    statusFilter,
    priorityFilter,
    typeFilter,
    epicFilter,
    labelFilter,
    overdueOnly,
    blockedOnly,
    sortBy,
    pathname,
    router,
    searchParams,
  ]);

  const [detailTaskId, setDetailTaskId] = useState<string | null>(selectedTaskId ?? null);
  useEffect(() => {
    if (selectedTaskId) setDetailTaskId(selectedTaskId);
  }, [selectedTaskId]);

  const detailTask = useMemo(
    () => (detailTaskId ? tasks.find((t) => t.id === detailTaskId) ?? null : null),
    [detailTaskId, tasks]
  );

  // دیالوگ ثبت وظیفه
  const [heroCreateOpen, setHeroCreateOpen] = useState(openNew);
  useEffect(() => {
    if (openNew) setHeroCreateOpen(true);
  }, [openNew]);

  function handleHeroCreateChange(nextOpen: boolean) {
    setHeroCreateOpen(nextOpen);
    if (!nextOpen && searchParams.get("new")) {
      const next = new URLSearchParams(searchParams.toString());
      next.delete("new");
      router.replace(`${pathname}?${next.toString()}`, { scroll: false });
    }
  }

  const [columnCreateOpen, setColumnCreateOpen] = useState(false);
  const [columnCreateStatus, setColumnCreateStatus] = useState<TaskStatusKey>("NOT_STARTED");
  const [filtersOpen, setFiltersOpen] = useState(() =>
    Boolean(
      (searchParams.get("type") && searchParams.get("type") !== "ALL") ||
        (searchParams.get("priority") && searchParams.get("priority") !== "ALL") ||
        (searchParams.get("epic") && searchParams.get("epic") !== "ALL") ||
        (searchParams.get("label") && searchParams.get("label") !== "ALL") ||
        searchParams.get("overdue") === "1" ||
        searchParams.get("blocked") === "1" ||
        (searchParams.get("sort") && searchParams.get("sort") !== "default")
    )
  );


  const [labelsDialogOpen, setLabelsDialogOpen] = useState(false);
  const [editableLabels, setEditableLabels] = useState<string[]>(projectLabels);
  const [newLabelInput, setNewLabelInput] = useState("");
  const [labelsSaving, setLabelsSaving] = useState(false);

  useEffect(() => {
    setEditableLabels(projectLabels);
  }, [projectLabels]);

  const epics = useMemo<EpicOption[]>(
    () =>
      tasks
        .filter((t) => t.type === "EPIC")
        .map((t) => ({ id: t.id, title: t.title, status: t.status, dueDate: t.dueDate })),
    [tasks]
  );

  const regularTasks = useMemo(
    () =>
      tasks.filter(
        (t) => t.type !== "EPIC" && t.type !== "SUBTASK" && !t.parentTaskId
      ),
    [tasks]
  );

  const filtered = useMemo(
    () =>
      filterAndSortTasks(tasks, {
        query,
        status: statusFilter,
        priority: priorityFilter,
        type: typeFilter,
        epicId: epicFilter,
        label: labelFilter,
        overdueOnly,
        blockedOnly,
        excludeEpics: true,
        excludeSubtasks: true,
        sortBy,
      }),
    [
      tasks,
      query,
      statusFilter,
      priorityFilter,
      typeFilter,
      epicFilter,
      labelFilter,
      overdueOnly,
      blockedOnly,
      sortBy,
    ]
  );

  const secondaryFilterCount =
    (typeFilter !== "ALL" ? 1 : 0) +
    (priorityFilter !== "ALL" ? 1 : 0) +
    (epicFilter !== "ALL" ? 1 : 0) +
    (labelFilter !== "ALL" ? 1 : 0) +
    (overdueOnly ? 1 : 0) +
    (blockedOnly ? 1 : 0) +
    (sortBy !== "default" ? 1 : 0);

  const hasActiveFilters = query.trim() !== "" || statusFilter !== "ALL" || secondaryFilterCount > 0;

  // BDR-12: پس از انتقال کارت، فیلتر حفظ می‌شود و پیام «دیدن در مقصد» نشان داده می‌شود.
  const handleTaskMoved = useCallback(
    (task: TaskItem, nextStatus: string) => {
      if (statusFilter !== "ALL") {
        const target = normalizeTaskStatus(statusFilter);
        if (target !== normalizeTaskStatus(nextStatus)) {
          toast(`وظیفه «${task.title}» منتقل شد؛ در فیلتر فعلی دیده نمی‌شود.`, {
            action: {
              label: "دیدن در مقصد",
              onClick: () => setStatusFilter(normalizeTaskStatus(nextStatus)),
            },
          });
        }
      }
    },
    [statusFilter]
  );

  function clearFilters() {
    setQuery("");
    setStatusFilter("ALL");
    setPriorityFilter("ALL");
    setTypeFilter("ALL");
    setEpicFilter("ALL");
    setLabelFilter("ALL");
    setOverdueOnly(false);
    setBlockedOnly(false);
    setSortBy("default");
  }

  async function handleSaveProjectLabels() {
    setLabelsSaving(true);
    const res = await updateProjectLabels(projectId, editableLabels);
    setLabelsSaving(false);
    if (res.ok) {
      toast.success("برچسب‌های پروژه ذخیره شد.");
      setLabelsDialogOpen(false);
      router.refresh();
    } else {
      toast.error(res.error || "ذخیره برچسب‌ها ناموفق بود.", { duration: Infinity });
    }
  }

  const overdueCount = regularTasks.filter((t) => isTaskOverdue(t.dueDate, t.status)).length;
  const blockedCount = regularTasks.filter((t) => {
    const s = normalizeTaskStatus(t.status);
    return t.isBlocked && s !== "COMPLETED" && s !== "CANCELLED";
  }).length;
  const bugCount = regularTasks.filter((t) => t.type === "BUG").length;
  const backlogCount = regularTasks.filter(
    (t) => normalizeTaskStatus(t.status) === "BACKLOG"
  ).length;

  return (
    <div className="space-y-4">
      {/* نوار ابزار وظایف */}
      <div className="space-y-3 rounded-2xl border border-border/90 bg-card p-3 shadow-[0_1px_2px_rgba(48,20,56,0.04)]">
        <div className="flex flex-wrap items-center gap-2">
          <div
            className="flex items-center gap-1 rounded-xl border border-border/60 bg-muted/75 p-1"
            role="group"
            aria-label="نوع نمایش وظایف"
          >
            <button
              type="button"
              onClick={() => changeViewMode("BOARD")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap",
                viewMode === "BOARD"
                  ? "bg-primary font-semibold text-primary-foreground shadow-xs"
                  : "text-muted-foreground hover:bg-card/80 hover:text-foreground"
              )}
            >
              <Kanban className="h-3.5 w-3.5" />
              برد کانبان
            </button>
            <button
              type="button"
              onClick={() => changeViewMode("LIST")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap",
                viewMode === "LIST"
                  ? "bg-primary font-semibold text-primary-foreground shadow-xs"
                  : "text-muted-foreground hover:bg-card/80 hover:text-foreground"
              )}
            >
              <List className="h-3.5 w-3.5" />
              فهرست
            </button>
            {!readOnly && (
              <button
                type="button"
                onClick={() => changeViewMode("BACKLOG")}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap",
                  viewMode === "BACKLOG"
                    ? "bg-primary font-semibold text-primary-foreground shadow-xs"
                    : "text-muted-foreground hover:bg-card/80 hover:text-foreground"
                )}
              >
                <Inbox className="h-3.5 w-3.5" />
                بک‌لاگ
                {backlogCount > 0 && (
                  <span className="tabular-nums text-muted-foreground">({faNum(backlogCount)})</span>
                )}
              </button>
            )}
          </div>

          <StatusGuidePopover />

          <div className="relative min-w-[180px] flex-1">
            <Search className="pointer-events-none absolute right-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="جست‌وجو در وظایف..."
              aria-label="جست‌وجوی وظایف"
              className="h-9 pr-8 text-sm"
            />
          </div>

          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="h-9 w-full text-xs sm:w-44" aria-label="فیلتر وضعیت">
              <SelectValue placeholder="همه وضعیت‌ها" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">همه وضعیت‌ها ({faNum(regularTasks.length)})</SelectItem>
              {CANONICAL_TASK_STATUSES.map((key) => {
                const count = regularTasks.filter(
                  (t) => normalizeTaskStatus(t.status) === key
                ).length;
                return (
                  <SelectItem key={key} value={key}>
                    {TASK_STATUS[key].label} ({faNum(count)})
                  </SelectItem>
                );
              })}
            </SelectContent>
          </Select>

          <Button
            type="button"
            size="sm"
            variant={filtersOpen || secondaryFilterCount > 0 ? "secondary" : "outline"}
            onClick={() => setFiltersOpen((v) => !v)}
            className="h-9 gap-1.5 text-xs whitespace-nowrap"
            aria-expanded={filtersOpen}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            فیلترها
            {secondaryFilterCount > 0 && (
              <span className="rounded-md bg-primary px-1.5 py-0.5 text-xs font-bold text-primary-foreground tabular-nums">
                {faNum(secondaryFilterCount)}
              </span>
            )}
            <ChevronDown
              className={cn("h-3.5 w-3.5 transition-transform", filtersOpen && "rotate-180")}
            />
          </Button>

          {!readOnly && (
            <DropdownMenu dir="rtl">
              <DropdownMenuTrigger asChild>
                <Button type="button" size="sm" variant="outline" className="h-9 gap-1.5 text-xs whitespace-nowrap">
                  <Wrench className="h-3.5 w-3.5" />
                  ابزارها
                  <ChevronDown className="h-3.5 w-3.5 opacity-70" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-44">
                <DropdownMenuItem onClick={() => setLabelsDialogOpen(true)}>
                  <Tag className="ml-2 h-3.5 w-3.5" />
                  مدیریت برچسب‌ها
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}

          {!readOnly && (
            <Button
              type="button"
              size="sm"
              onClick={() => setHeroCreateOpen(true)}
              className="h-9 gap-1 text-xs whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              ثبت وظیفه
            </Button>
          )}

          <span className="mr-auto text-xs text-muted-foreground tabular-nums">
            {faNum(filtered.length)} از {faNum(regularTasks.length)} وظیفه
          </span>
        </div>

        {/* فیلترهای پیشرفته */}
        {filtersOpen && (
          <div className="space-y-3 border-t border-border/70 pt-3">
            <div className="flex flex-wrap items-center gap-2">
              <Select value={typeFilter} onValueChange={setTypeFilter}>
                <SelectTrigger className="h-8 w-full text-xs sm:w-32" aria-label="فیلتر نوع وظیفه">
                  <SelectValue placeholder="همه نوع‌ها" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">همه نوع‌ها</SelectItem>
                  {(["TASK", "BUG", "FEATURE"] as const).map((k) => (
                    <SelectItem key={k} value={k}>
                      {TASK_TYPE[k].label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select value={priorityFilter} onValueChange={setPriorityFilter}>
                <SelectTrigger className="h-8 w-full text-xs sm:w-28" aria-label="فیلتر اولویت">
                  <SelectValue placeholder="همه اولویت‌ها" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">همه اولویت‌ها</SelectItem>
                  <SelectItem value="URGENT">{TASK_PRIORITY.URGENT.label}</SelectItem>
                  <SelectItem value="IMPORTANT">{TASK_PRIORITY.IMPORTANT.label}</SelectItem>
                  <SelectItem value="NORMAL">{TASK_PRIORITY.NORMAL.label}</SelectItem>
                </SelectContent>
              </Select>

              {projectLabels.length > 0 && (
                <Select value={labelFilter} onValueChange={setLabelFilter}>
                  <SelectTrigger className="h-8 w-full text-xs sm:w-32" aria-label="فیلتر برچسب">
                    <SelectValue placeholder="همه برچسب‌ها" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">همه برچسب‌ها</SelectItem>
                    {projectLabels.map((lbl) => (
                      <SelectItem key={lbl} value={lbl}>
                        {lbl}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}

              <Select
                value={sortBy}
                onValueChange={(v) =>
                  setSortBy(v as "default" | "dueDate" | "updatedAt" | "position")
                }
              >
                <SelectTrigger className="h-8 w-full text-xs sm:w-36" aria-label="مرتب‌سازی">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="default">مرتب‌سازی: پیش‌فرض</SelectItem>
                  <SelectItem value="dueDate">نزدیک‌ترین سررسید</SelectItem>
                  <SelectItem value="updatedAt">آخرین تغییر</SelectItem>
                </SelectContent>
              </Select>

              <button
                type="button"
                onClick={() => setOverdueOnly((v) => !v)}
                className={cn(
                  "inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap tabular-nums",
                  overdueOnly
                    ? "border-feedback-error/40 bg-feedback-error text-white"
                    : overdueCount > 0
                      ? "border-feedback-error/30 bg-status-changes-bg text-feedback-error hover:bg-status-changes-bg/70"
                      : "bg-muted/45 text-muted-foreground hover:bg-muted"
                )}
              >
                عقب‌افتاده: {faNum(overdueCount)}
              </button>

              {bugCount > 0 && (
                <button
                  type="button"
                  onClick={() => setTypeFilter((t) => (t === "BUG" ? "ALL" : "BUG"))}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap tabular-nums",
                    typeFilter === "BUG"
                      ? "border-primary bg-primary text-primary-foreground"
                      : "bg-muted/45 text-muted-foreground hover:bg-muted"
                  )}
                >
                  باگ‌ها: {faNum(bugCount)}
                </button>
              )}

              {blockedCount > 0 && (
                <button
                  type="button"
                  onClick={() => setBlockedOnly((v) => !v)}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap tabular-nums",
                    blockedOnly
                      ? "border-feedback-error/40 bg-feedback-error text-white"
                      : "border-feedback-error/30 bg-status-changes-bg text-feedback-error hover:bg-status-changes-bg/70"
                  )}
                >
                  مسدود: {faNum(blockedCount)}
                </button>
              )}

              {hasActiveFilters && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={clearFilters}
                  className="h-8 text-xs text-muted-foreground"
                >
                  <X className="ml-1 h-3.5 w-3.5" />
                  پاک‌کردن فیلترها
                </Button>
              )}
            </div>

          </div>
        )}
      </div>

      {/* نوار بخش‌های بزرگ */}
      {epics.length > 0 && (
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {epics.map((epic) => {
            const epicFull = tasks.find((t) => t.id === epic.id);
            const childTasks = regularTasks.filter((t) => t.epicId === epic.id);
            const prog = computeGroupProgress(childTasks);
            const active = epicFilter === epic.id;
            return (
              <div
                key={epic.id}
                className={cn(
                  "rounded-2xl border bg-card p-3 shadow-[0_1px_2px_rgba(48,20,56,0.04)] transition-colors",
                  active && "border-primary bg-brand-soft/45"
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setEpicFilter((curr) => (curr === epic.id ? "ALL" : epic.id))
                    }
                    className="flex-1 text-right"
                  >
                    <p className="truncate text-xs font-bold text-foreground">{epic.title}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                      {faNum(prog.done)} از {faNum(prog.active)} وظیفه
                      {epic.dueDate ? ` · ${formatDate(epic.dueDate)}` : ""}
                    </p>
                  </button>
                  {!readOnly && epicFull && (
                    <button
                      type="button"
                      aria-label={`ویرایش ${epic.title}`}
                      onClick={() => setDetailTaskId(epicFull.id)}
                      className="rounded-lg p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                      <Pencil className="h-3 w-3" />
                    </button>
                  )}
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-primary transition-all"
                    style={{ width: `${prog.percent ?? 0}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {filtered.length === 0 && tasks.length === 0 ? (
        <EmptyState
          title="هنوز وظیفه‌ای ثبت نشده است"
          description="وظایف را اضافه کنید تا درصد پیشرفت پروژه از روی آن‌ها محاسبه شود."
        />
      ) : viewMode === "BACKLOG" && !readOnly ? (
        <TaskBacklogView
          projectId={projectId}
          tasks={filtered}
          epics={epics}
          releases={releases}
          readOnly={readOnly}
          teamNameMap={teamNameMap}
          onOpenDetail={(t) => setDetailTaskId(t.id)}
        />
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed bg-card p-8 text-center text-sm text-muted-foreground">
          {tasks.length === 0 ? (
            <>
              <p>هنوز وظیفه‌ای در این پروژه ثبت نشده است.</p>
              {!readOnly && (
                <button
                  type="button"
                  onClick={() => setHeroCreateOpen(true)}
                  className="mt-2 rounded text-xs font-semibold text-primary underline decoration-primary/40 underline-offset-4 hover:decoration-primary"
                >
                  ثبت اولین وظیفه
                </button>
              )}
            </>
          ) : (
            <>
              <p>نتیجه‌ای برای این فیلتر نیست؛ وظیفه‌ای با این شرایط پیدا نشد.</p>
              <button
                type="button"
                onClick={() => {
                  setStatusFilter("ALL");
                  setPriorityFilter("ALL");
                  setTypeFilter("ALL");
                  setEpicFilter("ALL");
                  setLabelFilter("ALL");
                  setOverdueOnly(false);
                  setBlockedOnly(false);
                  setQuery("");
                }}
                className="mt-2 rounded text-xs font-semibold text-primary underline decoration-primary/40 underline-offset-4 hover:decoration-primary"
              >
                پاک‌کردن فیلترها
              </button>
            </>
          )}
        </div>
      ) : viewMode === "BOARD" ? (
        <TaskKanbanBoard
          projectId={projectId}
          tasks={filtered}
          readOnly={readOnly}
          teamNameMap={teamNameMap}
          onOpenDetail={(t) => setDetailTaskId(t.id)}
          onMoved={handleTaskMoved}
          onAddInColumn={
            readOnly
              ? undefined
              : (st) => {
                  setColumnCreateStatus(st);
                  setColumnCreateOpen(true);
                }
          }
        />
      ) : (
        <TaskTableView
          projectId={projectId}
          tasks={filtered}
          projectLabels={projectLabels}
          readOnly={readOnly}
          selectedTaskId={selectedTaskId}
          teamNameMap={teamNameMap}
          onOpenDetail={(t) => setDetailTaskId(t.id)}
        />
      )}

      {/* مودال مرکزی جزئیات وظیفه (بدون ریست فیلتر و اسکرول هنگام بستن) */}
      <TaskDetailSheet
        projectId={projectId}
        task={detailTask}
        allTasks={regularTasks}
        documents={documents}
        epics={epics}
        teamName={detailTask?.owningTeamId ? teamNameMap[detailTask.owningTeamId] ?? null : null}
        teamOptions={teams.filter((t) => t.isActive !== false)}
        editLocked={editLockedForDetail(detailTask)}
        releases={releases}
        milestones={milestones}
        projectLabels={projectLabels}
        conversations={conversations}
        activities={activities}
        viewerRole={viewerRole ?? (readOnly ? "OBSERVER" : "EXECUTOR")}
        readOnly={readOnly}
        open={Boolean(detailTask)}
        onOpenChange={(o) => {
          if (!o) {
            setDetailTaskId(null);
            if (searchParams.get("task")) {
              const next = new URLSearchParams(searchParams.toString());
              next.delete("task");
              router.replace(`${pathname}?${next.toString()}`, { scroll: false });
            }
          }
        }}
        onSelectTask={(id) => setDetailTaskId(id)}
      />

      {/* دیالوگ ثبت وظیفه */}
      {!readOnly && (
        <NewTaskDialog
          projectId={projectId}
          documents={documents}
          epics={epics}
          releases={releases}
          milestones={milestones}
          projectLabels={projectLabels}
          teams={teams}
          isProjectManager={isProjectManager}
          myTeamName={myTeamName}
          defaultStatus={viewMode === "BACKLOG" ? "BACKLOG" : "NOT_STARTED"}
          open={heroCreateOpen}
          onOpenChange={handleHeroCreateChange}
          trigger={null}
        />
      )}

      {/* دیالوگ ثبت وظیفه از ستون کانبان */}
      {!readOnly && (
        <NewTaskDialog
          projectId={projectId}
          documents={documents}
          epics={epics}
          releases={releases}
          milestones={milestones}
          projectLabels={projectLabels}
          teams={teams}
          isProjectManager={isProjectManager}
          myTeamName={myTeamName}
          defaultStatus={columnCreateStatus}
          open={columnCreateOpen}
          onOpenChange={setColumnCreateOpen}
          trigger={null}
        />
      )}


      {/* دیالوگ مدیریت برچسب‌های پروژه */}
      <Dialog open={labelsDialogOpen} onOpenChange={setLabelsDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="pl-8">مدیریت برچسب‌های پروژه</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {editableLabels.map((lbl) => (
                <span
                  key={lbl}
                  className="inline-flex items-center gap-1 rounded-md border bg-muted/40 px-2 py-1 text-xs"
                >
                  {lbl}
                  <button
                    type="button"
                    aria-label={`حذف برچسب ${lbl}`}
                    onClick={() =>
                      setEditableLabels((prev) => prev.filter((x) => x !== lbl))
                    }
                    className="text-muted-foreground hover:text-feedback-error"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
            <div className="flex gap-2">
              <Input
                value={newLabelInput}
                onChange={(e) => setNewLabelInput(e.target.value)}
                placeholder="نام برچسب جدید (مثلاً سئو، پرداخت)"
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    const v = newLabelInput.trim();
                    if (v && !editableLabels.includes(v)) {
                      setEditableLabels((prev) => [...prev, v]);
                      setNewLabelInput("");
                    }
                  }
                }}
              />
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  const v = newLabelInput.trim();
                  if (v && !editableLabels.includes(v)) {
                    setEditableLabels((prev) => [...prev, v]);
                    setNewLabelInput("");
                  }
                }}
              >
                <Plus className="h-4 w-4" />
              </Button>
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setLabelsDialogOpen(false)}>
              انصراف
            </Button>
            <Button type="button" disabled={labelsSaving} onClick={handleSaveProjectLabels}>
              {labelsSaving ? "در حال ذخیره..." : "ذخیره برچسب‌ها"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
