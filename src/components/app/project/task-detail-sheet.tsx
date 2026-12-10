"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileText,
  GitCommitHorizontal,
  Link2,
  ListChecks,
  Lock,
  Eye,
  MessageSquare,
  MessagesSquare,
  OctagonAlert,
  Plus,
  Send,
  Sparkles,
  Tag,
  Trash2,
  UserCheck,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  addTaskComment,
  addTaskTimeLog,
  createSubtask,
  deleteTask,
  deleteTaskTimeLog,
  toggleTaskBlocked,
  toggleTaskTimeClientVisibility,
  updateTask,
  updateTaskChecklist,
  updateTaskStatus,
} from "@/lib/actions/tasks";
import { createTaskLink, deleteTaskLink } from "@/lib/actions/task-links";
import {
  improveTaskDescription,
  suggestSubtasksForFeature,
  suggestTaskChecklist,
} from "@/lib/actions/ai";
import {
  CANONICAL_TASK_STATUSES,
  FORM_SAVE_STATUS,
  TASK_ESTIMATE_SIZE,
  TASK_PRIORITY,
  TASK_STATUS,
  TASK_TYPE,
  type TaskStatusKey,
} from "@/lib/constants";
import { faNum, formatDate, formatDateTime, formatIsoDateInput, todayIsoDate } from "@/lib/format";
import { isTaskOverdue, normalizeTaskStatus } from "@/lib/dashboard-helpers";
import { projectRoleLabel } from "@/lib/project-roles";
import {
  formatTaskVisibilityLabel,
  parseChecklistJson,
  parseLabelsJson,
  parseTimeLogJson,
  type ChecklistItem,
} from "@/lib/workflow-helpers";
import type {
  EpicOption,
  MilestoneOption,
  ReleaseOption,
  TaskActivityItem,
  TaskItem,
  TaskRelatedConversation,
} from "./task-types";
import {
  TaskBlockedBadge,
  TaskPriorityBadge,
  TaskStatusBadge,
  TaskTypeBadge,
} from "./task-badges";
import { JalaliDatePicker } from "@/components/app/jalali-date-picker";
import { MentionTextarea } from "@/components/app/mention-textarea";
import { CopyLinkButton } from "@/components/app/copy-link-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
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
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { AssigneeSelect } from "./assignee-select";
import { TaskAttachments } from "./task-attachments";
import { TaskReviewPanel } from "./task-review-panel";
import { cn } from "@/lib/utils";

const EDITABLE_TYPES = ["TASK", "BUG", "FEATURE", "EPIC"] as const;

function formatMinutesFa(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  if (h > 0 && m > 0) return `${faNum(h)} ساعت و ${faNum(m)} دقیقه`;
  if (h > 0) return `${faNum(h)} ساعت`;
  return `${faNum(m)} دقیقه`;
}

function nextWorkflowAction(currStatus: string): { status: TaskStatusKey; label: string } | null {
  const norm = normalizeTaskStatus(currStatus);
  if (norm === "BACKLOG" || norm === "NOT_STARTED" || norm === "CHANGES_REQUESTED") {
    return { status: "IN_PROGRESS", label: "شروع کار" };
  }
  if (norm === "IN_PROGRESS") {
    return { status: "IN_REVIEW", label: "ارسال برای بررسی" };
  }
  if (norm === "IN_REVIEW" || norm === "WAITING_FOR_DATA" || norm === "AWAITING_SUPERVISOR_APPROVAL") {
    return { status: "COMPLETED", label: "تکمیل وظیفه" };
  }
  if (norm === "COMPLETED" || norm === "CANCELLED") {
    return { status: "IN_PROGRESS", label: "بازگشایی" };
  }
  return null;
}

export function TaskDetailSheet({
  projectId,
  task,
  allTasks = [],
  documents = [],
  teamName = null,
  epics = [],
  releases = [],
  milestones = [],
  projectLabels = [],
  conversations = [],
  activities = [],
  viewerRole,
  teamOptions = [],
  editLocked = false,
  readOnly = false,
  open,
  onOpenChange,
  onChanged,
  onSelectTask,
}: {
  projectId: string;
  task: TaskItem | null;
  allTasks?: TaskItem[];
  documents?: { id: string; title: string }[];
  teamName?: string | null;
  epics?: EpicOption[];
  releases?: ReleaseOption[];
  milestones?: MilestoneOption[];
  projectLabels?: string[];
  conversations?: TaskRelatedConversation[];
  activities?: TaskActivityItem[];
  viewerRole?: string;
  teamOptions?: { id: string; name: string }[];
  editLocked?: boolean;
  readOnly?: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onChanged?: () => void;
  onSelectTask?: (taskId: string) => void;
}) {
  const router = useRouter();

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState("NOT_STARTED");
  const [priority, setPriority] = useState("NORMAL");
  const [type, setType] = useState("TASK");
  const [estimateSize, setEstimateSize] = useState("NONE");
  const [assigneeId, setAssigneeId] = useState(task?.assigneeId ?? "");
  const [owningTeamId, setOwningTeamId] = useState<string>(task?.owningTeamId ?? "");
  const [startDate, setStartDate] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [isPrivate, setIsPrivate] = useState(false);
  const [documentId, setDocumentId] = useState("NONE");
  const [epicId, setEpicId] = useState("NONE");
  const [targetReleaseId, setTargetReleaseId] = useState("NONE");
  const [milestoneId, setMilestoneId] = useState("NONE");
  const [labels, setLabels] = useState<string[]>([]);
  const [isBlocked, setIsBlocked] = useState(false);
  const [blockedReason, setBlockedReason] = useState("");

  const [savingMeta, setSavingMeta] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [checklist, setChecklist] = useState<ChecklistItem[]>([]);
  const [newCheckText, setNewCheckText] = useState("");
  const [newSubtaskTitle, setNewSubtaskTitle] = useState("");
  const [subtaskPending, setSubtaskPending] = useState(false);

  const [commentBody, setCommentBody] = useState("");
  const [commentPending, setCommentPending] = useState(false);

  const [linkTargetId, setLinkTargetId] = useState("NONE");
  const [linkDirection, setLinkDirection] = useState<"BLOCKED_BY" | "BLOCKS" | "RELATES_TO">(
    "BLOCKED_BY"
  );
  const [linkPending, setLinkPending] = useState(false);
  const [linkWarning, setLinkWarning] = useState("");

  const [timeHours, setTimeHours] = useState("0");
  const [timeMins, setTimeMins] = useState("30");
  const [timeNote, setTimeNote] = useState("");
  const [timeDate, setTimeDate] = useState(() => todayIsoDate());
  const [timePending, setTimePending] = useState(false);
  const [timeVisibleClient, setTimeVisibleClient] = useState(false);

  const [aiDescLoading, setAiDescLoading] = useState(false);
  const [aiCheckLoading, setAiCheckLoading] = useState(false);
  const [aiSubtaskLoading, setAiSubtaskLoading] = useState(false);
  const [suggestedSubtasks, setSuggestedSubtasks] = useState<string[]>([]);

  const [doneConfirmOpen, setDoneConfirmOpen] = useState(false);

  useEffect(() => {
    if (!task) return;
    setTitle(task.title);
    setDescription(task.description);
    setStatus(normalizeTaskStatus(task.status));
    setPriority(task.priority);
    setType(task.type ?? "TASK");
    setEstimateSize(task.estimateSize || "NONE");
    setStartDate(formatIsoDateInput(task.startDate));
    setDueDate(formatIsoDateInput(task.dueDate));
    setIsPrivate(task.isPrivate);
    setDocumentId(task.documentId ?? "NONE");
    setEpicId(task.epicId ?? "NONE");
    setTargetReleaseId(task.targetReleaseId ?? "NONE");
    setMilestoneId(task.milestoneId ?? "NONE");
    setAssigneeId(task.assigneeId ?? "");
    setOwningTeamId(task.owningTeamId ?? "");
    setLabels(parseLabelsJson(task.labelsJson));
    setChecklist(parseChecklistJson(task.checklistJson));
    setIsBlocked(Boolean(task.isBlocked));
    setBlockedReason(task.blockedReason || "");
    setTimeVisibleClient(Boolean(task.timeVisibleClient));
    setCommentBody("");
    setLinkWarning("");
    setSuggestedSubtasks([]);
  }, [task]);

  const subtasks = useMemo(() => {
    if (!task) return [];
    const visible = task.subtasks ?? [];
    return readOnly ? visible.filter((s) => !s.isPrivate) : visible;
  }, [task, readOnly]);

  const openSubtasks = useMemo(
    () =>
      subtasks.filter((s) => {
        const st = normalizeTaskStatus(s.status);
        return st !== "COMPLETED" && st !== "CANCELLED";
      }),
    [subtasks]
  );

  const timeEntries = useMemo(() => {
    if (!task) return [];
    return parseTimeLogJson(task.timeLogJson);
  }, [task]);

  const visibleCommits = useMemo(() => {
    if (!task) return [];
    return (task.linkedCommits ?? []).filter((c) =>
      readOnly ? Boolean(c.summaryPublished && c.clientSummary) : true
    );
  }, [task, readOnly]);

  const relatedConversations = useMemo(() => {
    if (!task) return [];
    return conversations.filter((c) => c.taskId === task.id);
  }, [task, conversations]);

  const linkableTasks = useMemo(() => {
    if (!task) return [];
    return allTasks.filter((t) => t.id !== task.id);
  }, [allTasks, task]);

  const taskHistory = useMemo(() => {
    if (!task) return [];
    const actRows = activities
      .filter((a) => a.entityId === task.id && (!readOnly || !a.isPrivate))
      .map((a) => ({
        id: `act-${a.id}`,
        title: a.title,
        detail: a.detail ?? "",
        reason: a.reason ?? "",
        actorName: a.actorName ?? "",
        actorJobTitle: a.actorJobTitle ?? "",
        actorProjectRole: a.actorProjectRole ?? "",
        createdAt: a.createdAt,
        isComment: a.type === "TASK_COMMENT",
      }));

    const revRows = (task.revisions ?? []).map((r) => {
      const fieldLabel =
        r.field === "status"
          ? "وضعیت وظیفه"
          : r.field === "acceptance-criteria"
            ? "چک‌لیست و شرایط انجام"
            : r.field === "task-details"
              ? "مشخصات وظیفه"
              : r.field;
      return {
        id: `rev-${r.id}`,
        title: `اصلاح ${fieldLabel} توسط ناظر`,
        detail: "",
        reason: r.reason ?? "",
        actorName: r.changedByName || r.actorName || "سامانه",
        actorJobTitle: r.actorJobTitle ?? "",
        actorProjectRole: r.actorProjectRole ?? "",
        createdAt: r.createdAt,
        isComment: false,
      };
    });

    return [...actRows, ...revRows].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }, [activities, task, readOnly]);

  function refreshAll() {
    onChanged?.();
    router.refresh();
  }

  async function saveMainFields(overrideStatus?: string, completeSubtasks?: boolean) {
    if (!task || readOnly) return;
    const nextStatus = normalizeTaskStatus(overrideStatus ?? status);
    const currStatus = normalizeTaskStatus(task.status);
    if (
      nextStatus === "COMPLETED" &&
      currStatus !== "COMPLETED" &&
      openSubtasks.length > 0 &&
      completeSubtasks === undefined
    ) {
      setDoneConfirmOpen(true);
      return;
    }

    setSavingMeta(true);
    const fd = new FormData();
    fd.set("assigneeId", assigneeId || "NONE");
    fd.set("owningTeamId", owningTeamId || "");
    fd.set("title", title.trim() || task.title);
    fd.set("description", description);
    fd.set("status", nextStatus);
    fd.set("priority", priority);
    fd.set("type", task.parentTaskId ? "SUBTASK" : type);
    fd.set("estimateSize", estimateSize === "NONE" ? "" : estimateSize);
    fd.set("startDate", startDate);
    fd.set("dueDate", dueDate);
    if (isPrivate) fd.set("isPrivate", "on");
    fd.set("documentId", documentId === "NONE" ? "" : documentId);
    fd.set("epicId", epicId === "NONE" ? "" : epicId);
    fd.set("targetReleaseId", targetReleaseId === "NONE" ? "" : targetReleaseId);
    fd.set("milestoneId", milestoneId === "NONE" ? "" : milestoneId);
    fd.set("labelsJson", JSON.stringify(labels));
    if (isBlocked) fd.set("isBlocked", "on");
    fd.set("blockedReason", blockedReason);

    const res = await updateTask(projectId, task.id, { ok: false }, fd);
    if (res.ok && nextStatus === "COMPLETED" && completeSubtasks) {
      await updateTaskStatus(projectId, task.id, "COMPLETED", { completeSubtasks: true });
    }
    setSavingMeta(false);
    if (res.ok) {
      setStatus(nextStatus);
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 3000);
      toast.success("تغییرات وظیفه ذخیره شد.");
      refreshAll();
    } else {
      toast.error(res.error || "ذخیره وظیفه ناموفق بود.", { duration: Infinity });
    }
  }

  async function handleAddComment(e: React.FormEvent) {
    e.preventDefault();
    if (!task || commentPending || commentBody.trim().length < 2) return;
    setCommentPending(true);
    const res = await addTaskComment(projectId, task.id, commentBody);
    setCommentPending(false);
    if (res.ok) {
      setCommentBody("");
      toast.success("یادداشت ثبت شد.");
      refreshAll();
    } else {
      toast.error(res.error || "ثبت یادداشت ناموفق بود.", { duration: Infinity });
    }
  }

  async function handleBlockedToggle(nextBlocked: boolean) {
    if (!task || readOnly) return;
    setIsBlocked(nextBlocked);
    const res = await toggleTaskBlocked(projectId, task.id, nextBlocked, blockedReason);
    if (res.ok) {
      toast.success(nextBlocked ? "وظیفه مسدود علامت‌گذاری شد." : "انسداد وظیفه برطرف شد.");
      refreshAll();
    } else {
      setIsBlocked(!nextBlocked);
      toast.error(res.error || "ثبت وضعیت انسداد ناموفق بود.", { duration: Infinity });
    }
  }

  async function handleSaveChecklist(nextItems: ChecklistItem[]) {
    if (!task || readOnly) return;
    setChecklist(nextItems);
    const res = await updateTaskChecklist(projectId, task.id, nextItems);
    if (!res.ok) {
      toast.error(res.error || "ذخیره چک‌لیست انجام نشد.", { duration: Infinity });
    } else {
      refreshAll();
    }
  }

  async function handleAddChecklistItem() {
    const clean = newCheckText.trim();
    if (!clean) return;
    const next = [...checklist, { id: `chk-${Date.now()}`, text: clean, done: false }];
    setNewCheckText("");
    await handleSaveChecklist(next);
  }

  async function handleSuggestChecklist() {
    if (!task || readOnly) return;
    setAiCheckLoading(true);
    const res = await suggestTaskChecklist(projectId, title, description);
    setAiCheckLoading(false);
    if (!res.ok || !res.items) {
      toast.error(res.error || "پیشنهاد چک‌لیست ناموفق بود.", { duration: Infinity });
      return;
    }
    const existingTexts = new Set(checklist.map((c) => c.text));
    const added = res.items
      .filter((t) => !existingTexts.has(t))
      .map((t, i) => ({ id: `ai-chk-${Date.now()}-${i}`, text: t, done: false }));
    if (added.length > 0) {
      await handleSaveChecklist([...checklist, ...added]);
      toast.success(`${faNum(added.length)} مورد به چک‌لیست اضافه شد.`);
    }
  }

  async function handleAddSubtask(customTitle?: string) {
    if (!task || readOnly) return;
    const clean = (customTitle ?? newSubtaskTitle).trim();
    if (clean.length < 2) return;
    setSubtaskPending(true);
    const res = await createSubtask(projectId, task.id, clean);
    setSubtaskPending(false);
    if (res.ok) {
      if (!customTitle) setNewSubtaskTitle("");
      toast.success("زیروظیفه اضافه شد.");
      refreshAll();
    } else {
      toast.error(res.error || "ثبت زیروظیفه انجام نشد.", { duration: Infinity });
    }
  }

  async function handleToggleSubtaskStatus(subId: string, currentStatus: string) {
    if (readOnly) return;
    const next = normalizeTaskStatus(currentStatus) === "COMPLETED" ? "NOT_STARTED" : "COMPLETED";
    const res = await updateTaskStatus(projectId, subId, next);
    if (res.ok) {
      refreshAll();
    } else {
      toast.error(res.error || "تغییر وضعیت زیروظیفه ناموفق بود.", { duration: Infinity });
    }
  }

  async function handleSuggestSubtasks() {
    if (!task || readOnly) return;
    setAiSubtaskLoading(true);
    const res = await suggestSubtasksForFeature(projectId, task.id);
    setAiSubtaskLoading(false);
    if (!res.ok || !res.items) {
      toast.error(res.error || "پیشنهاد زیروظیفه ناموفق بود.", { duration: Infinity });
      return;
    }
    setSuggestedSubtasks(res.items);
  }

  async function handleCreateLink() {
    if (!task || readOnly || linkTargetId === "NONE") return;
    setLinkPending(true);
    setLinkWarning("");
    const payload =
      linkDirection === "BLOCKED_BY"
        ? { sourceTaskId: linkTargetId, targetTaskId: task.id, type: "BLOCKS" as const }
        : linkDirection === "BLOCKS"
          ? { sourceTaskId: task.id, targetTaskId: linkTargetId, type: "BLOCKS" as const }
          : { sourceTaskId: task.id, targetTaskId: linkTargetId, type: "RELATES_TO" as const };

    const res = await createTaskLink(projectId, payload);
    setLinkPending(false);
    if (!res.ok) {
      toast.error(res.error || "ثبت ارتباط انجام نشد.", { duration: Infinity });
      return;
    }
    if (res.warning) setLinkWarning(res.warning);
    setLinkTargetId("NONE");
    toast.success("ارتباط بین وظایف ثبت شد.");
    refreshAll();
  }

  async function handleDeleteLink(linkId: string) {
    if (readOnly) return;
    const res = await deleteTaskLink(projectId, linkId);
    if (res.ok) {
      toast.success("ارتباط حذف شد.");
      refreshAll();
    } else {
      toast.error(res.error || "حذف ارتباط ناموفق بود.", { duration: Infinity });
    }
  }

  async function handleAddTimeLog() {
    if (!task || readOnly) return;
    const totalMins = Math.max(0, Number(timeHours || 0)) * 60 + Math.max(0, Number(timeMins || 0));
    if (!Number.isFinite(totalMins) || totalMins <= 0) {
      toast.error("مدت زمان باید بیشتر از صفر باشد.", { duration: Infinity });
      return;
    }
    setTimePending(true);
    const res = await addTaskTimeLog(projectId, task.id, {
      minutes: totalMins,
      note: timeNote,
      date: timeDate,
    });
    setTimePending(false);
    if (res.ok) {
      setTimeNote("");
      toast.success("زمان وظیفه ثبت شد.");
      refreshAll();
    } else {
      toast.error(res.error || "ثبت زمان ناموفق بود.", { duration: Infinity });
    }
  }

  async function handleDeleteTimeLog(entryId: string) {
    if (!task || readOnly) return;
    const res = await deleteTaskTimeLog(projectId, task.id, entryId);
    if (res.ok) {
      toast.success("رکورد زمان حذف شد.");
      refreshAll();
    }
  }

  async function handleToggleTimeVisibility(next: boolean) {
    if (!task || readOnly) return;
    setTimeVisibleClient(next);
    const res = await toggleTaskTimeClientVisibility(projectId, task.id, next);
    if (res.ok) {
      refreshAll();
    } else {
      setTimeVisibleClient(!next);
      toast.error(res.error || "ذخیره تنظیم انجام نشد.", { duration: Infinity });
    }
  }

  async function handleDeleteTask() {
    if (!task || readOnly) return;
    const res = await deleteTask(projectId, task.id);
    if (res.ok) {
      toast.success("وظیفه حذف شد.");
      onOpenChange(false);
      refreshAll();
    } else {
      toast.error(res.error || "حذف وظیفه انجام نشد.", { duration: Infinity });
    }
  }

  async function handleImproveDesc() {
    if (!task || readOnly) return;
    setAiDescLoading(true);
    const res = await improveTaskDescription(projectId, title, description);
    setAiDescLoading(false);
    if (!res.ok || !res.text) {
      toast.error(res.error || "پیشنهاد هوشمند ناموفق بود.", { duration: Infinity });
      return;
    }
    setDescription(res.text);
    toast.info("توضیح پیشنهادی جایگذاری شد؛ برای ذخیره نهایی دکمهٔ ذخیره تغییرات را بزنید.");
  }

  if (!task) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>جزئیات وظیفه</DialogTitle>
          </DialogHeader>
        </DialogContent>
      </Dialog>
    );
  }

  const overdue = isTaskOverdue(task.dueDate, task.status);
  const checkDone = checklist.filter((c) => c.done).length;
  const effectiveViewerRole = viewerRole ?? (readOnly ? "OBSERVER" : "EXECUTOR");
  const assigneeName = task.assignee ? task.assignee.displayName || task.assignee.name : null;
  const isDirty =
    !readOnly &&
    (title !== task.title ||
      description !== task.description ||
      status !== normalizeTaskStatus(task.status) ||
      priority !== task.priority ||
      blockedReason !== (task.blockedReason || ""));
  const saveStatusText = savingMeta
    ? FORM_SAVE_STATUS.SAVING
    : isDirty
      ? FORM_SAVE_STATUS.DIRTY
      : savedNotice
        ? FORM_SAVE_STATUS.SAVED
        : null;
  const primaryNext = !readOnly ? nextWorkflowAction(status) : null;

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="flex h-[100dvh] w-full max-w-full flex-col gap-0 overflow-hidden rounded-none border-0 p-0 sm:h-auto sm:max-h-[90vh] sm:max-w-3xl sm:rounded-2xl sm:border">
          <DialogHeader className="shrink-0 border-b bg-muted/25 px-5 py-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pl-8">
              <div className="flex flex-wrap items-center gap-1.5">
                <TaskTypeBadge type={task.type ?? "TASK"} />
                <TaskStatusBadge status={task.status} />
                <TaskPriorityBadge priority={task.priority} />
                {isBlocked && <TaskBlockedBadge reason={blockedReason} />}
                {overdue && (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-rose-600">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    عقب‌افتاده
                  </span>
                )}
                {saveStatusText && (
                  <span
                    role="status"
                    className={cn(
                      "rounded-md border px-2 py-0.5 text-xs font-medium",
                      savingMeta
                        ? "border-sky-200 bg-sky-50 text-sky-800"
                        : isDirty
                          ? "border-amber-200 bg-amber-50 text-amber-800"
                          : "border-emerald-200 bg-emerald-50 text-emerald-800"
                    )}
                  >
                    {saveStatusText}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {primaryNext && (
                  <Button
                    type="button"
                    size="sm"
                    disabled={savingMeta}
                    onClick={() => saveMainFields(primaryNext.status)}
                    className="h-8 text-xs"
                  >
                    {primaryNext.label}
                  </Button>
                )}
                {!readOnly && (
                  <CopyLinkButton
                    path={`/projects/${projectId}?tab=tasks&task=${task.id}`}
                    label="کپی لینک وظیفه"
                  />
                )}
              </div>
            </div>
            <DialogTitle className="pt-1.5 text-right text-base leading-7">
              {readOnly ? task.title : title || task.title}
            </DialogTitle>
          </DialogHeader>

          {readOnly && (
            <div className="shrink-0 border-b bg-muted/40 px-5 py-2.5 text-xs leading-5 text-muted-foreground">
              حالت فقط‌خواندنی: با توجه به نقش شما، امکان تغییر مشخصات وظیفه غیرفعال است ولی می‌توانید جزئیات، وضعیت و یادداشت‌ها را پیگیری کنید.
            </div>
          )}

          {editLocked && !readOnly && (
            <div className="shrink-0 border-b bg-amber-50 px-5 py-2.5 text-xs leading-5 text-amber-900">
              ویرایش مشخصات وظیفه فقط توسط مدیر پروژه یا سازندهٔ وظیفه تا ۵ دقیقه پس از ثبت امکان‌پذیر است؛
              تغییر وضعیت و ثبت یادداشت همچنان در دسترس شماست.
            </div>
          )}

          <div className="flex-1 space-y-6 overflow-y-auto p-5 text-sm">
            {/* عنوان، توضیحات و مشخصات اصلی */}
            {readOnly ? (
              <div className="space-y-3">
                <div>
                  <p className="text-xs font-medium text-muted-foreground">توضیحات</p>
                  <p className="mt-1 whitespace-pre-wrap leading-6 text-foreground">
                    {task.description || "توضیحی ثبت نشده است."}
                  </p>
                </div>
                <div className="grid gap-2.5 rounded-xl border bg-muted/20 p-3.5 text-xs sm:grid-cols-2">
                  <p className="flex items-center gap-1.5">
                    <UserCheck className="h-3.5 w-3.5 text-primary" />
                    <span className="text-muted-foreground">مسئول انجام: </span>
                    <span className="font-medium text-foreground">
                      {assigneeName ?? "بدون مسئول"}
                      {task.assignee?.jobTitle ? ` (${task.assignee.jobTitle})` : ""}
                    </span>
                  </p>
                  <p className="tabular-nums">
                    <span className="text-muted-foreground">وضعیت: </span>
                    <span className="font-medium text-foreground">
                      {TASK_STATUS[normalizeTaskStatus(task.status)]?.label}
                    </span>
                  </p>
                  <p>
                    <span className="text-muted-foreground">تیم مالک: </span>
                    <span className="font-medium text-foreground">{teamName ?? "—"}</span>
                  </p>
                  <p className="tabular-nums">
                    <span className="text-muted-foreground">تاریخ شروع: </span>
                    {formatDate(task.startDate)}
                  </p>
                  <p className="tabular-nums">
                    <span className="text-muted-foreground">موعد انجام: </span>
                    {formatDate(task.dueDate)}
                  </p>
                  {task.epic && (
                    <p>
                      <span className="text-muted-foreground">بخش بزرگ: </span>
                      {task.epic.title}
                    </p>
                  )}
                  {task.targetRelease && (
                    <p>
                      <span className="text-muted-foreground">نسخه هدف: </span>
                      {task.targetRelease.version}
                    </p>
                  )}
                  {task.milestone && (
                    <p>
                      <span className="text-muted-foreground">نقطه عطف: </span>
                      {task.milestone.title}
                    </p>
                  )}
                  <p className="tabular-nums">
                    <span className="text-muted-foreground">آخرین تغییر: </span>
                    {formatDateTime(task.updatedAt)}
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="detail-title">عنوان وظیفه</Label>
                  <Input
                    id="detail-title"
                    disabled={editLocked}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="detail-desc">توضیحات (با پشتیبانی از @mention){editLocked ? " — قفل ویرایش" : ""}</Label>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={handleImproveDesc}
                      disabled={aiDescLoading}
                      className="h-7 px-2 text-xs"
                    >
                      <Sparkles className="ml-1 h-3.5 w-3.5" />
                      {aiDescLoading ? "در حال بهبود..." : "بهبود با AI"}
                    </Button>
                  </div>
                  <MentionTextarea
                    id="detail-desc"
                    projectId={projectId}
                    rows={3}
                    value={description}
                    onChange={setDescription}
                    placeholder="شرح وظیفه؛ برای اشاره به همکار @ بزنید..."
                  />
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <Label>نوع وظیفه</Label>
                    <Select
                      value={task.parentTaskId ? "SUBTASK" : type}
                      onValueChange={setType}
                      disabled={Boolean(task.parentTaskId)}
                    >
                      <SelectTrigger className="h-9 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {task.parentTaskId ? (
                          <SelectItem value="SUBTASK">{TASK_TYPE.SUBTASK.label}</SelectItem>
                        ) : (
                          EDITABLE_TYPES.map((k) => (
                            <SelectItem key={k} value={k}>
                              {TASK_TYPE[k].label}
                            </SelectItem>
                          ))
                        )}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label>وضعیت</Label>
                    <Select
                      value={status}
                      onValueChange={(next) => {
                        if (next === "COMPLETED" && openSubtasks.length > 0) {
                          setDoneConfirmOpen(true);
                          return;
                        }
                        setStatus(next);
                      }}
                    >
                      <SelectTrigger className="h-9 text-xs">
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
                  </div>

                  <div className="space-y-1.5">
                    <Label>تیم مالک</Label>
                    {(viewerRole ?? "") === "PROJECT_MANAGER" && (teamOptions?.length ?? 0) > 0 ? (
                      <Select
                        value={owningTeamId || "NONE"}
                        onValueChange={(v) => setOwningTeamId(v === "NONE" ? "" : v)}
                      >
                        <SelectTrigger className="h-9 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="NONE">بدون تیم</SelectItem>
                          {teamOptions.map((t) => (
                            <SelectItem key={t.id} value={t.id}>
                              {t.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : (
                      <div className="rounded-lg border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
                        {teamName ?? "بدون تیم"}
                        <span className="block leading-5">
                          تغییر تیم مالک فقط توسط مدیر پروژه امکان‌پذیر است.
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label>اولویت{editLocked ? " (قفل)" : ""}</Label>
                    <Select value={priority} onValueChange={setPriority}>
                      <SelectTrigger className="h-9 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="NORMAL">{TASK_PRIORITY.NORMAL.label}</SelectItem>
                        <SelectItem value="IMPORTANT">{TASK_PRIORITY.IMPORTANT.label}</SelectItem>
                        <SelectItem value="URGENT">{TASK_PRIORITY.URGENT.label}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label>مسئول انجام</Label>
                    <AssigneeSelect
                      projectId={projectId}
                      value={assigneeId}
                      onChange={setAssigneeId}
                      className="h-9 text-xs"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label>اندازه تخمینی</Label>
                    <Select value={estimateSize} onValueChange={setEstimateSize}>
                      <SelectTrigger className="h-9 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="NONE">نامشخص</SelectItem>
                        {Object.entries(TASK_ESTIMATE_SIZE).map(([k, v]) => (
                          <SelectItem key={k} value={k}>
                            {v.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label>تاریخ شروع</Label>
                    <JalaliDatePicker value={startDate} onChange={setStartDate} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>موعد انجام</Label>
                    <JalaliDatePicker value={dueDate} onChange={setDueDate} />
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  {type !== "EPIC" && !task.parentTaskId && (
                    <div className="space-y-1.5">
                      <Label>بخش بزرگ (Epic)</Label>
                      <Select value={epicId} onValueChange={setEpicId}>
                        <SelectTrigger className="h-9 text-xs">
                          <SelectValue />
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
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <Label>نسخه هدف (Release)</Label>
                    <Select value={targetReleaseId} onValueChange={setTargetReleaseId}>
                      <SelectTrigger className="h-9 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="NONE">بدون نسخه</SelectItem>
                        {releases.map((r) => (
                          <SelectItem key={r.id} value={r.id}>
                            {r.version}
                            {r.title ? ` — ${r.title}` : ""}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label>نقطه عطف (Milestone)</Label>
                    <Select value={milestoneId} onValueChange={setMilestoneId}>
                      <SelectTrigger className="h-9 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="NONE">بدون نقطه عطف</SelectItem>
                        {milestones.map((m) => (
                          <SelectItem key={m.id} value={m.id}>
                            {m.title}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {documents.length > 0 && (
                    <div className="space-y-1.5">
                      <Label>سند مرتبط</Label>
                      <Select value={documentId} onValueChange={setDocumentId}>
                        <SelectTrigger className="h-9 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="NONE">بدون سند</SelectItem>
                          {documents.map((d) => (
                            <SelectItem key={d.id} value={d.id}>
                              {d.title}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}
                </div>

                {projectLabels.length > 0 && (
                  <div className="space-y-1.5">
                    <Label className="flex items-center gap-1 text-xs">
                      <Tag className="h-3.5 w-3.5" />
                      برچسب‌ها
                    </Label>
                    <div className="flex flex-wrap gap-1.5">
                      {projectLabels.map((lbl) => {
                        const active = labels.includes(lbl);
                        return (
                          <button
                            key={lbl}
                            type="button"
                            onClick={() =>
                              setLabels((prev) =>
                                prev.includes(lbl)
                                  ? prev.filter((x) => x !== lbl)
                                  : [...prev, lbl]
                              )
                            }
                            className={cn(
                              "rounded-md border px-2 py-1 text-xs transition-colors",
                              active
                                ? "border-primary bg-brand-soft font-medium text-primary"
                                : "bg-card text-muted-foreground hover:bg-muted"
                            )}
                          >
                            {lbl}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="flex items-center justify-between gap-2 rounded-lg border bg-muted/20 p-3">
                    <div>
                      <p className="flex items-center gap-1 text-xs font-medium">
                        {isPrivate ? <Lock className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                        نمایش برای همه اعضا و ناظران
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {formatTaskVisibilityLabel(isPrivate)}
                      </p>
                    </div>
                    <Switch
                      dir="ltr"
                      checked={!isPrivate}
                      onCheckedChange={(v) => setIsPrivate(!v)}
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2 rounded-lg border bg-muted/20 p-3">
                    <div>
                      <p className="flex items-center gap-1 text-xs font-medium text-rose-700">
                        <OctagonAlert className="h-3.5 w-3.5" />
                        این وظیفه مسدود است
                      </p>
                      <p className="text-xs text-muted-foreground">
                        ثبت مانع و هشدار روی کارت
                      </p>
                    </div>
                    <Switch dir="ltr" checked={isBlocked} onCheckedChange={handleBlockedToggle} />
                  </div>
                </div>

                {isBlocked && (
                  <div className="space-y-1.5 rounded-lg border border-rose-200 bg-rose-50/40 p-3">
                    <Label htmlFor="blocked-reason" className="text-xs text-rose-800">
                      علت انسداد
                    </Label>
                    <Input
                      id="blocked-reason"
                      value={blockedReason}
                      onChange={(e) => setBlockedReason(e.target.value)}
                      placeholder="مثلاً منتظر ارسال کلید API یا تأیید محصول"
                    />
                  </div>
                )}

                <div className="flex justify-end">
                  <Button
                    type="button"
                    onClick={() => saveMainFields()}
                    disabled={savingMeta}
                  >
                    {savingMeta ? "در حال ذخیره..." : "ذخیره تغییرات وظیفه"}
                  </Button>
                </div>
              </div>
            )}

            {/* پنل بازبینی و تأیید ناظر */}
            <TaskReviewPanel
              projectId={projectId}
              task={task}
              viewerRole={effectiveViewerRole}
            />

            {/* چک‌لیست شرایط انجام */}
            {(checklist.length > 0 || !readOnly) && (
              <div className="space-y-2.5 border-t pt-4">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                    <ListChecks className="h-4 w-4 text-primary" />
                    چک‌لیست و شرایط انجام
                    {checklist.length > 0 && (
                      <span className="text-muted-foreground tabular-nums">
                        ({faNum(checkDone)} از {faNum(checklist.length)})
                      </span>
                    )}
                  </h4>
                  {!readOnly && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={handleSuggestChecklist}
                      disabled={aiCheckLoading}
                      className="h-7 px-2 text-xs"
                    >
                      <Sparkles className="ml-1 h-3.5 w-3.5" />
                      {aiCheckLoading ? "در حال پیشنهاد..." : "پیشنهاد چک‌لیست با AI"}
                    </Button>
                  )}
                </div>

                {checklist.length > 0 && (
                  <div className="space-y-1.5">
                    {checklist.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-2 rounded-md border bg-card px-2.5 py-2 text-xs"
                      >
                        <label className="flex flex-1 cursor-pointer items-center gap-2">
                          <Checkbox
                            checked={item.done}
                            disabled={readOnly}
                            onCheckedChange={(checked) => {
                              if (readOnly) return;
                              const next = checklist.map((x) =>
                                x.id === item.id ? { ...x, done: Boolean(checked) } : x
                              );
                              handleSaveChecklist(next);
                            }}
                          />
                          <span className={item.done ? "text-muted-foreground line-through" : ""}>
                            {item.text}
                          </span>
                        </label>
                        {!readOnly && (
                          <button
                            type="button"
                            aria-label={`حذف ${item.text}`}
                            onClick={() =>
                              handleSaveChecklist(checklist.filter((x) => x.id !== item.id))
                            }
                            className="text-muted-foreground hover:text-rose-600"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {!readOnly && (
                  <div className="flex gap-2">
                    <Input
                      value={newCheckText}
                      onChange={(e) => setNewCheckText(e.target.value)}
                      placeholder="افزودن مورد جدید به چک‌لیست..."
                      className="h-8 text-xs"
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleAddChecklistItem();
                        }
                      }}
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={handleAddChecklistItem}
                      className="h-8 text-xs"
                    >
                      <Plus className="ml-1 h-3.5 w-3.5" />
                      افزودن
                    </Button>
                  </div>
                )}
              </div>
            )}

            {/* زیروظیفه‌ها */}
            {!task.parentTaskId && (task.type ?? "TASK") !== "EPIC" && (subtasks.length > 0 || !readOnly) && (
              <div className="space-y-2.5 border-t pt-4">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs font-semibold text-foreground">
                    زیروظیفه‌ها
                    {subtasks.length > 0 && (
                      <span className="mr-1 text-muted-foreground tabular-nums">
                        ({faNum(subtasks.length - openSubtasks.length)} از {faNum(subtasks.length)})
                      </span>
                    )}
                  </h4>
                  {!readOnly && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={handleSuggestSubtasks}
                      disabled={aiSubtaskLoading}
                      className="h-7 px-2 text-xs"
                    >
                      <Sparkles className="ml-1 h-3.5 w-3.5" />
                      {aiSubtaskLoading ? "در حال تقسیم..." : "پیشنهاد تقسیم وظیفه با AI"}
                    </Button>
                  )}
                </div>

                {suggestedSubtasks.length > 0 && (
                  <div className="space-y-1.5 rounded-lg border border-primary/30 bg-primary/5 p-2.5 text-xs">
                    <p className="font-medium">زیروظیفه‌های پیشنهادی (برای ثبت کلیک کنید):</p>
                    <div className="flex flex-wrap gap-1.5">
                      {suggestedSubtasks.map((st, idx) => (
                        <Button
                          key={idx}
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-7 bg-white text-xs"
                          onClick={async () => {
                            await handleAddSubtask(st);
                            setSuggestedSubtasks((prev) => prev.filter((_, i) => i !== idx));
                          }}
                        >
                          <Plus className="ml-1 h-3 w-3" />
                          {st}
                        </Button>
                      ))}
                    </div>
                  </div>
                )}

                {subtasks.length > 0 && (
                  <div className="space-y-1.5">
                    {subtasks.map((sub) => {
                      const subCompleted = normalizeTaskStatus(sub.status) === "COMPLETED";
                      return (
                        <div
                          key={sub.id}
                          className="flex items-center justify-between gap-2 rounded-md border bg-card px-2.5 py-2 text-xs"
                        >
                          <label className="flex flex-1 cursor-pointer items-center gap-2">
                            <Checkbox
                              checked={subCompleted}
                              disabled={readOnly}
                              onCheckedChange={() => handleToggleSubtaskStatus(sub.id, sub.status)}
                            />
                            <span className={subCompleted ? "text-muted-foreground line-through" : ""}>
                              {sub.title}
                            </span>
                          </label>
                          <TaskStatusBadge status={sub.status} />
                        </div>
                      );
                    })}
                  </div>
                )}

                {!readOnly && (
                  <div className="flex gap-2">
                    <Input
                      value={newSubtaskTitle}
                      onChange={(e) => setNewSubtaskTitle(e.target.value)}
                      placeholder="عنوان زیروظیفه جدید..."
                      className="h-8 text-xs"
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleAddSubtask();
                        }
                      }}
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={subtaskPending}
                      onClick={() => handleAddSubtask()}
                      className="h-8 text-xs"
                    >
                      <Plus className="ml-1 h-3.5 w-3.5" />
                      ثبت زیروظیفه
                    </Button>
                  </div>
                )}
              </div>
            )}

            {/* وابستگی‌ها */}
            {((task.incomingLinks?.length ?? 0) > 0 || (task.outgoingLinks?.length ?? 0) > 0 || !readOnly) && (
              <div className="space-y-2.5 border-t pt-4">
                <h4 className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                  <Link2 className="h-4 w-4 text-primary" />
                  وابستگی‌ها و وظایف مرتبط
                </h4>

                {linkWarning && (
                  <p className="rounded-md border border-amber-200 bg-amber-50 p-2 text-xs text-amber-800">
                    {linkWarning}
                  </p>
                )}

                <div className="space-y-1.5">
                  {(task.incomingLinks ?? []).map((l) => (
                    <div
                      key={l.id}
                      className="flex items-center justify-between gap-2 rounded-md border bg-amber-50/40 px-2.5 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <span className="font-medium text-amber-800">
                          {l.type === "BLOCKS" ? "منتظر پیش‌نیاز: " : "مرتبط با: "}
                        </span>
                        <button
                          type="button"
                          onClick={() => l.sourceTask && onSelectTask?.(l.sourceTask.id)}
                          className="font-medium text-foreground hover:text-primary hover:underline"
                        >
                          {l.sourceTask?.title ?? l.sourceTaskId}
                        </button>
                      </div>
                      {!readOnly && (
                        <button
                          type="button"
                          aria-label="حذف ارتباط"
                          onClick={() => handleDeleteLink(l.id)}
                          className="text-muted-foreground hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  ))}

                  {(task.outgoingLinks ?? []).map((l) => (
                    <div
                      key={l.id}
                      className="flex items-center justify-between gap-2 rounded-md border bg-card px-2.5 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <span className="font-medium text-muted-foreground">
                          {l.type === "BLOCKS" ? "این وظیفه پیش‌نیاز است برای: " : "مرتبط با: "}
                        </span>
                        <button
                          type="button"
                          onClick={() => l.targetTask && onSelectTask?.(l.targetTask.id)}
                          className="font-medium text-foreground hover:text-primary hover:underline"
                        >
                          {l.targetTask?.title ?? l.targetTaskId}
                        </button>
                      </div>
                      {!readOnly && (
                        <button
                          type="button"
                          aria-label="حذف ارتباط"
                          onClick={() => handleDeleteLink(l.id)}
                          className="text-muted-foreground hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                {!readOnly && linkableTasks.length > 0 && (
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <Select
                      value={linkDirection}
                      onValueChange={(v) =>
                        setLinkDirection(v as "BLOCKED_BY" | "BLOCKS" | "RELATES_TO")
                      }
                    >
                      <SelectTrigger className="h-8 text-xs sm:w-44">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="BLOCKED_BY">منتظر پیش‌نیاز است</SelectItem>
                        <SelectItem value="BLOCKS">پیش‌نیازِ وظیفه دیگری است</SelectItem>
                        <SelectItem value="RELATES_TO">مرتبط با</SelectItem>
                      </SelectContent>
                    </Select>
                    <Select value={linkTargetId} onValueChange={setLinkTargetId}>
                      <SelectTrigger className="h-8 flex-1 text-xs">
                        <SelectValue placeholder="انتخاب وظیفه..." />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="NONE">انتخاب وظیفه...</SelectItem>
                        {linkableTasks.map((t) => (
                          <SelectItem key={t.id} value={t.id}>
                            {t.title}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={linkPending || linkTargetId === "NONE"}
                      onClick={handleCreateLink}
                      className="h-8 text-xs"
                    >
                      افزودن ارتباط
                    </Button>
                  </div>
                )}
              </div>
            )}

            {/* ثبت زمان */}
            {(!readOnly || (task.timeVisibleClient && (task.timeSpentMinutes ?? 0) > 0)) && (
              <div className="space-y-2.5 border-t pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="flex items-center gap-1.5 text-xs font-semibold text-foreground tabular-nums">
                    <Clock className="h-4 w-4 text-primary" />
                    زمان صرف‌شده: {formatMinutesFa(task.timeSpentMinutes ?? 0)}
                  </h4>
                  {!readOnly && (
                    <label className="flex items-center gap-2 text-xs text-muted-foreground">
                      <span>نمایش برای همه اعضا و ناظران</span>
                      <Switch
                        dir="ltr"
                        checked={timeVisibleClient}
                        onCheckedChange={handleToggleTimeVisibility}
                      />
                    </label>
                  )}
                </div>

                {timeEntries.length > 0 && (
                  <div className="space-y-1.5">
                    {timeEntries.map((entry) => (
                      <div
                        key={entry.id}
                        className="flex items-center justify-between gap-2 rounded-md border bg-muted/20 px-2.5 py-1.5 text-xs tabular-nums"
                      >
                        <div>
                          <span className="font-medium">{formatMinutesFa(entry.minutes)}</span>
                          {entry.date && (
                            <span className="mr-2 text-muted-foreground">· {formatDate(entry.date)}</span>
                          )}
                          {entry.note && (
                            <span className="mr-2 text-muted-foreground">— {entry.note}</span>
                          )}
                        </div>
                        {!readOnly && (
                          <button
                            type="button"
                            aria-label="حذف رکورد زمان"
                            onClick={() => handleDeleteTimeLog(entry.id)}
                            className="text-muted-foreground hover:text-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {!readOnly && (
                  <div className="grid gap-2 rounded-lg border bg-muted/10 p-2.5 sm:grid-cols-12">
                    <div className="sm:col-span-2">
                      <Label className="text-xs">ساعت</Label>
                      <Input
                        type="number"
                        min={0}
                        max={24}
                        value={timeHours}
                        onChange={(e) => setTimeHours(e.target.value)}
                        className="h-8 text-xs tabular-nums"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <Label className="text-xs">دقیقه</Label>
                      <Input
                        type="number"
                        min={0}
                        max={59}
                        value={timeMins}
                        onChange={(e) => setTimeMins(e.target.value)}
                        className="h-8 text-xs tabular-nums"
                      />
                    </div>
                    <div className="sm:col-span-4">
                      <Label className="text-xs">تاریخ</Label>
                      <JalaliDatePicker
                        value={timeDate}
                        onChange={setTimeDate}
                        allowClear={false}
                      />
                    </div>
                    <div className="sm:col-span-4">
                      <Label className="text-xs">توضیح کوتاه</Label>
                      <div className="flex gap-1.5">
                        <Input
                          value={timeNote}
                          onChange={(e) => setTimeNote(e.target.value)}
                          placeholder="مثلاً دیباگ فرم"
                          className="h-8 text-xs"
                        />
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={timePending}
                          onClick={handleAddTimeLog}
                          className="h-8 shrink-0 text-xs"
                        >
                          ثبت
                        </Button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* سند، کامیت‌ها، گفتگوهای مرتبط و پیوست‌ها */}
            {task.document && (
              <div className="flex items-center justify-between rounded-lg border p-2.5 text-xs">
                <span className="flex items-center gap-1.5">
                  <FileText className="h-3.5 w-3.5 text-primary" />
                  سند مرتبط: <strong>{task.document.title}</strong>
                </span>
                <Button asChild variant="ghost" size="sm" className="h-7 text-xs">
                  <Link href="?tab=documents">مشاهده سند</Link>
                </Button>
              </div>
            )}

            {visibleCommits.length > 0 && (
              <div className="space-y-1.5 border-t pt-4">
                <p className="text-xs font-medium text-muted-foreground">
                  {readOnly ? "تغییرات ثبت‌شده مرتبط" : "Commitهای مرتبط"}
                </p>
                <div className="space-y-1.5">
                  {visibleCommits.map((c) => (
                    <div
                      key={c.id}
                      className="flex items-start gap-2 rounded-lg border bg-muted/20 p-2 text-xs"
                    >
                      {readOnly ? (
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                      ) : (
                        <GitCommitHorizontal className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                      )}
                      {readOnly ? (
                        <span>{c.clientSummary}</span>
                      ) : (
                        <div className="min-w-0">
                          <span dir="ltr" className="ml-2 font-mono text-muted-foreground">
                            {c.sha?.slice(0, 7)}
                          </span>
                          <span>{(c.message || "").split("\n")[0]}</span>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {relatedConversations.length > 0 && (
              <div className="space-y-1.5 border-t pt-4">
                <p className="text-xs font-medium text-muted-foreground">گفت‌وگوهای مرتبط</p>
                <div className="space-y-1.5">
                  {relatedConversations.map((c) => (
                    <Link
                      key={c.id}
                      href={`?tab=conversations&c=${c.id}`}
                      className="flex items-center justify-between rounded-lg border p-2 text-xs hover:bg-muted"
                    >
                      <span className="flex items-center gap-1.5 font-medium">
                        <MessagesSquare className="h-3.5 w-3.5 text-primary" />
                        {c.title}
                      </span>
                      <span className="text-muted-foreground">مشاهده</span>
                    </Link>
                  ))}
                </div>
              </div>
            )}

            <TaskAttachments
              taskId={task.id}
              canUpload={!readOnly}
              canDelete={!readOnly}
            />

            {/* ثبت یادداشت با @mention */}
            <div className="space-y-2.5 border-t pt-4">
              <h4 className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                <MessageSquare className="h-4 w-4 text-primary" />
                یادداشت و پیگیری (@mention)
              </h4>
              <form onSubmit={handleAddComment} className="space-y-2">
                <MentionTextarea
                  id="task-comment-input"
                  projectId={projectId}
                  rows={2}
                  value={commentBody}
                  onChange={setCommentBody}
                  placeholder="یادداشت یا گزارش کوتاه درباره این وظیفه بنویسید؛ با @ به همکار اشاره کنید..."
                />
                <div className="flex justify-end">
                  <Button
                    type="submit"
                    size="sm"
                    variant="outline"
                    disabled={commentPending || commentBody.trim().length < 2}
                  >
                    <Send className="ml-1 h-3.5 w-3.5" />
                    {commentPending ? "در حال ثبت..." : "ثبت یادداشت"}
                  </Button>
                </div>
              </form>
            </div>

            {/* تاریخچه و گزارش فعالیت این وظیفه */}
            <div className="space-y-2.5 border-t pt-4">
              <h4 className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                <Activity className="h-4 w-4 text-primary" />
                تاریخچه تغییرات و یادداشت‌های وظیفه ({faNum(taskHistory.length)})
              </h4>
              {taskHistory.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  هنوز رویداد یا یادداشتی برای این وظیفه ثبت نشده است.
                </p>
              ) : (
                <div className="space-y-2">
                  {taskHistory.slice(0, 20).map((entry) => (
                    <div
                      key={entry.id}
                      className={cn(
                        "rounded-xl border px-3 py-2 text-xs",
                        entry.isComment ? "border-primary/20 bg-brand-soft/30" : "bg-muted/20"
                      )}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-foreground">{entry.title}</span>
                          {entry.actorName && (
                            <span className="text-xs text-muted-foreground">
                              — {entry.actorName}
                              {entry.actorJobTitle ? ` (${entry.actorJobTitle})` : ""}
                            </span>
                          )}
                          {entry.actorProjectRole && (
                            <span className="rounded bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">
                              {projectRoleLabel(entry.actorProjectRole)}
                            </span>
                          )}
                        </div>
                        <span className="text-xs text-muted-foreground tabular-nums">
                          {formatDateTime(entry.createdAt)}
                        </span>
                      </div>
                      {entry.detail && (
                        <p className="mt-1 whitespace-pre-wrap leading-5 text-foreground/90">
                          {entry.detail}
                        </p>
                      )}
                      {entry.reason && (
                        <p className="mt-1 text-xs text-rose-700">دلیل: {entry.reason}</p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {!readOnly && (
              <div className="flex items-center justify-between border-t pt-4">
                <span className="text-xs text-muted-foreground tabular-nums">
                  آخرین تغییر: {formatDateTime(task.updatedAt)}
                </span>
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button type="button" variant="outline" size="sm" className="text-rose-600">
                      <Trash2 className="ml-1 h-3.5 w-3.5" />
                      حذف وظیفه
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>حذف وظیفه</AlertDialogTitle>
                      <AlertDialogDescription>
                        وظیفهٔ «{task.title}» برای همیشه حذف می‌شود. ادامه می‌دهید؟
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>انصراف</AlertDialogCancel>
                      <AlertDialogAction
                        onClick={handleDeleteTask}
                        className="bg-rose-600 hover:bg-rose-700"
                      >
                        حذف
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={doneConfirmOpen} onOpenChange={setDoneConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>تکمیل زیروظیفه‌های باز</AlertDialogTitle>
            <AlertDialogDescription>
              این وظیفه هنوز {faNum(openSubtasks.length)} زیروظیفهٔ انجام‌نشده دارد. آیا زیروظیفه‌های باز هم تکمیل شوند؟
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>انصراف</AlertDialogCancel>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setDoneConfirmOpen(false);
                saveMainFields("COMPLETED", false);
              }}
            >
              فقط همین وظیفه
            </Button>
            <AlertDialogAction
              onClick={() => {
                setDoneConfirmOpen(false);
                saveMainFields("COMPLETED", true);
              }}
            >
              بله، همه را تکمیل کن
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
