"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  EyeOff,
  Flag,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
} from "lucide-react";
import { toast } from "sonner";
import {
  createMilestone,
  deleteMilestone,
  updateMilestone,
} from "@/lib/actions/milestones";
import { MILESTONE_STATUS, TASK_STATUS } from "@/lib/constants";
import { computeGroupProgress } from "@/lib/workflow-helpers";
import { isTaskOverdue, normalizeTaskStatus } from "@/lib/dashboard-helpers";
import { faNum, formatDate, formatIsoDateInput } from "@/lib/format";
import type { MilestoneOption, TaskItem } from "@/components/app/project/task-types";
import type { SingleRailMilestone } from "@/components/app/project/single-rail-timeline";
import { StatusBadge } from "@/components/app/status-badge";
import { JalaliDatePicker } from "@/components/app/jalali-date-picker";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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

export type MilestoneMemberOption = {
  userId: string;
  name: string;
  jobTitle?: string;
};

export type MilestoneItem = MilestoneOption & SingleRailMilestone;

export function MilestoneManager({
  projectId,
  milestones,
  tasks,
  members = [],
  currentUserId,
  readOnly = false,
  onSelectMilestone,
  externalEditMilestone,
  onClearExternalEdit,
}: {
  projectId: string;
  milestones: MilestoneItem[];
  tasks: TaskItem[];
  members?: MilestoneMemberOption[];
  currentUserId?: string;
  readOnly?: boolean;
  onSelectMilestone?: (milestoneId: string) => void;
  externalEditMilestone?: SingleRailMilestone | null;
  onClearExternalEdit?: () => void;
}) {
  const router = useRouter();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<MilestoneItem | null>(null);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [status, setStatus] = useState("PLANNED");
  const [ownerId, setOwnerId] = useState<string>("NONE");
  const [requiresApproval, setRequiresApproval] = useState(false);
  const [clientVisible, setClientVisible] = useState(true);
  const [selectedTaskIds, setSelectedTaskIds] = useState<string[]>([]);
  const [taskSearch, setTaskSearch] = useState("");
  const [pending, setPending] = useState(false);

  const selectableTasks = useMemo(
    () =>
      tasks.filter(
        (t) => t.type !== "EPIC" && t.type !== "SUBTASK" && !t.parentTaskId
      ),
    [tasks]
  );

  const filteredSelectableTasks = useMemo(() => {
    const q = taskSearch.trim().toLowerCase();
    if (!q) return selectableTasks;
    return selectableTasks.filter((t) => t.title.toLowerCase().includes(q));
  }, [selectableTasks, taskSearch]);

  const visibleMilestones = useMemo(() => {
    const filtered = readOnly ? milestones.filter((m) => !m.isPrivate) : milestones;
    return [...filtered].sort((a, b) => {
      const da = a.dueDate ? new Date(a.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
      const db = b.dueDate ? new Date(b.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
      if (da !== db) return da - db;
      return (a.position ?? 0) - (b.position ?? 0);
    });
  }, [milestones, readOnly]);

  function openCreate() {
    setEditing(null);
    setTitle("");
    setDescription("");
    setDueDate("");
    setStatus("PLANNED");
    setOwnerId(currentUserId || members[0]?.userId || "NONE");
    setRequiresApproval(false);
    setClientVisible(true);
    setSelectedTaskIds([]);
    setTaskSearch("");
    setDialogOpen(true);
  }

  function openEdit(m: MilestoneItem) {
    setEditing(m);
    setTitle(m.title);
    setDescription(m.description ?? "");
    setDueDate(formatIsoDateInput(m.dueDate));
    setStatus(m.status);
    setOwnerId(m.ownerId || "NONE");
    setRequiresApproval(Boolean(m.requiresApproval));
    setClientVisible(!m.isPrivate);
    const linked = selectableTasks
      .filter((t) => t.milestoneId === m.id)
      .map((t) => t.id);
    setSelectedTaskIds(linked);
    setTaskSearch("");
    setDialogOpen(true);
  }

  // Sync external edit trigger from rail modal cleanly
  if (externalEditMilestone && (!dialogOpen || editing?.id !== externalEditMilestone.id)) {
    const found = milestones.find((m) => m.id === externalEditMilestone.id);
    onClearExternalEdit?.();
    if (found) {
      queueMicrotask(() => openEdit(found));
    }
  }

  function toggleTask(taskId: string) {
    setSelectedTaskIds((prev) =>
      prev.includes(taskId) ? prev.filter((id) => id !== taskId) : [...prev, taskId]
    );
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (title.trim().length < 2) {
      toast.error("عنوان نقطه عطف باید حداقل ۲ نویسه باشد.", { duration: Infinity });
      return;
    }
    if (selectedTaskIds.length === 0) {
      toast.error("حداقل یک وظیفه باید به نقطه عطف متصل شود.", { duration: Infinity });
      return;
    }
    setPending(true);
    const res = editing
      ? await updateMilestone(projectId, editing.id, {
          title: title.trim(),
          description: description.trim(),
          dueDate,
          status,
          isPrivate: !clientVisible,
          ownerId: ownerId === "NONE" ? "" : ownerId,
          requiresApproval,
          linkedTaskIds: selectedTaskIds,
        })
      : await createMilestone(projectId, {
          title: title.trim(),
          description: description.trim(),
          dueDate,
          status,
          isPrivate: !clientVisible,
          ownerId: ownerId === "NONE" ? "" : ownerId,
          requiresApproval,
          linkedTaskIds: selectedTaskIds,
        });
    setPending(false);

    if (!res.ok) {
      toast.error(res.error || "ذخیره نقطه عطف انجام نشد.", { duration: Infinity });
      return;
    }

    toast.success(editing ? "نقطه عطف به‌روزرسانی شد." : "نقطه عطف جدید ثبت شد.");
    setDialogOpen(false);
    router.refresh();
  }

  async function handleStatusChange(milestoneId: string, nextStatus: string) {
    const res = await updateMilestone(projectId, milestoneId, { status: nextStatus });
    if (!res.ok) {
      toast.error(res.error || "تغییر وضعیت انجام نشد.", { duration: Infinity });
      return;
    }
    toast.success("وضعیت نقطه عطف تغییر کرد.");
    router.refresh();
  }

  async function handleDelete(milestoneId: string) {
    const res = await deleteMilestone(projectId, milestoneId);
    if (!res.ok) {
      toast.error(res.error || "حذف نقطه عطف انجام نشد.", { duration: Infinity });
      return;
    }
    toast.success("نقطه عطف حذف شد.");
    router.refresh();
  }

  return (
    <Card className="rounded-2xl shadow-xs">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Flag className="h-4 w-4 text-primary" />
              نقاط عطف پروژه
            </CardTitle>
            <p className="mt-1 text-xs text-muted-foreground">
              هر نقطه عطف به وظایف مشخص پروژه متصل است و پیشرفت آن به‌صورت خودکار محاسبه می‌شود.
            </p>
          </div>
          {!readOnly && (
            <Button size="sm" onClick={openCreate} className="whitespace-nowrap shrink-0">
              <Plus className="ml-1 h-4 w-4" />
              نقطه عطف جدید
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent>
        {visibleMilestones.length === 0 ? (
          <div className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
            {readOnly
              ? "هنوز نقطه عطف عمومی برای این پروژه ثبت نشده است."
              : "هنوز نقطه عطفی تعریف نشده است. اولین نقطه عطف را با اتصال به وظایف پروژه ثبت کنید."}
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {visibleMilestones.map((m, index) => {
              const linkedTasks = tasks.filter(
                (t) =>
                  t.milestoneId === m.id &&
                  t.type !== "EPIC" &&
                  t.type !== "SUBTASK" &&
                  !t.parentTaskId &&
                  (!readOnly || !t.isPrivate)
              );
              const progress = computeGroupProgress(linkedTasks, { forClient: readOnly });
              const st = MILESTONE_STATUS[m.status as keyof typeof MILESTONE_STATUS];
              const overdue =
                m.status !== "COMPLETED" &&
                Boolean(m.dueDate) &&
                isTaskOverdue(m.dueDate ?? null, "NOT_STARTED");
              const taskHrefPrefix = readOnly
                ? `/client/projects/${projectId}`
                : `/projects/${projectId}`;
              const ownerName = m.owner?.displayName || m.owner?.name;

              return (
                <div
                  key={m.id}
                  className="flex flex-col justify-between gap-3 rounded-xl border bg-card p-4 transition-colors hover:border-primary/35"
                >
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-muted text-xs font-bold text-foreground tabular-nums">
                            {faNum(index + 1)}
                          </span>
                          <StatusBadge
                            label={st?.label ?? m.status}
                            color={st?.color ?? ""}
                          />
                          {m.requiresApproval && (
                            <span
                              className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-xs font-medium ${
                                m.approvedAt
                                  ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                  : "border-amber-200 bg-amber-50 text-amber-800"
                              }`}
                            >
                              <ShieldCheck className="h-3 w-3" />
                              {m.approvedAt ? "تأییدشده" : "نیازمند تأیید"}
                            </span>
                          )}
                          {!readOnly && m.isPrivate && (
                            <span className="inline-flex items-center gap-1 rounded-md border bg-slate-50 px-1.5 py-0.5 text-xs text-slate-600">
                              <EyeOff className="h-3 w-3" />
                              داخلی
                            </span>
                          )}
                          {overdue && (
                            <span className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-1.5 py-0.5 text-xs font-medium text-rose-700">
                              <AlertTriangle className="h-3 w-3" />
                              عقب‌افتاده
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => onSelectMilestone?.(m.id)}
                          className="text-right text-sm font-semibold text-foreground hover:text-primary hover:underline"
                        >
                          {m.title}
                        </button>
                      </div>

                      {!readOnly && (
                        <div className="flex items-center gap-1 shrink-0">
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7"
                            aria-label="ویرایش نقطه عطف"
                            onClick={() => openEdit(m)}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                className="h-7 w-7"
                                aria-label="حذف نقطه عطف"
                              >
                                <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle>حذف نقطه عطف</AlertDialogTitle>
                                <AlertDialogDescription>
                                  نقطه عطف «{m.title}» حذف می‌شود؛ وظایف متصل حذف نمی‌شوند و فقط ارتباط آن‌ها با این نقطه عطف برداشته می‌شود.
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>انصراف</AlertDialogCancel>
                                <AlertDialogAction
                                  onClick={() => handleDelete(m.id)}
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

                    {m.description && (
                      <p className="text-xs leading-5 text-muted-foreground">{m.description}</p>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <CalendarClock className="h-3.5 w-3.5" />
                        {m.dueDate ? `موعد: ${formatDate(m.dueDate)}` : "بدون تاریخ هدف"}
                      </span>
                      {ownerName && (
                        <span className="inline-flex items-center gap-1">
                          <UserCheck className="h-3.5 w-3.5" />
                          {ownerName}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center justify-between text-xs text-muted-foreground tabular-nums">
                      <span>
                        {progress.active > 0
                          ? `${faNum(progress.done)} از ${faNum(progress.active)} وظیفه انجام‌شده`
                          : "بدون وظیفه فعال"}
                      </span>
                      {progress.percent !== null && (
                        <span className="font-semibold text-foreground">
                          {faNum(progress.percent)}٪
                        </span>
                      )}
                    </div>

                    {progress.active > 0 && (
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-primary transition-all"
                          style={{ width: `${progress.percent ?? 0}%` }}
                        />
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-2.5">
                    {!readOnly ? (
                      <Select
                        value={m.status}
                        onValueChange={(val) => handleStatusChange(m.id, val)}
                      >
                        <SelectTrigger className="h-8 w-[145px] text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {Object.entries(MILESTONE_STATUS).map(([k, v]) => (
                            <SelectItem key={k} value={k}>
                              {v.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                        {m.status === "COMPLETED" && (
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                        )}
                        {st?.label ?? m.status}
                      </span>
                    )}

                    <div className="flex items-center gap-3">
                      {onSelectMilestone && (
                        <button
                          type="button"
                          onClick={() => onSelectMilestone(m.id)}
                          className="text-xs font-medium text-primary hover:underline"
                        >
                          جزئیات و وظایف
                        </button>
                      )}
                      {progress.active > 0 && (
                        <Link
                          href={`${taskHrefPrefix}?tab=tasks`}
                          className="text-xs font-medium text-muted-foreground hover:text-foreground hover:underline"
                        >
                          برد وظایف
                        </Link>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader className="pl-8">
            <DialogTitle>{editing ? "ویرایش نقطه عطف" : "ثبت نقطه عطف جدید"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="ms-title">عنوان *</Label>
              <Input
                id="ms-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="مثلاً: تحویل نسخه آزمایشی سبد خرید"
                required
                minLength={2}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="ms-desc">توضیح کوتاه (اختیاری)</Label>
              <Textarea
                id="ms-desc"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-2">
                <Label htmlFor="ms-due">تاریخ هدف</Label>
                <JalaliDatePicker id="ms-due" value={dueDate} onChange={setDueDate} />
              </div>

              <div className="space-y-2">
                <Label>وضعیت</Label>
                <Select value={status} onValueChange={setStatus}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(MILESTONE_STATUS).map(([k, v]) => (
                      <SelectItem key={k} value={k}>
                        {v.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>مسئول نقطه عطف</Label>
                <Select value={ownerId} onValueChange={setOwnerId}>
                  <SelectTrigger>
                    <SelectValue placeholder="انتخاب عضو" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">بدون مسئول</SelectItem>
                    {members.map((member) => (
                      <SelectItem key={member.userId} value={member.userId}>
                        {member.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* اتصال اجباری به حداقل یک وظیفه */}
            <div className="space-y-2 rounded-xl border bg-muted/15 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label className="text-xs font-semibold">
                  وظایف متصل * ({faNum(selectedTaskIds.length)} انتخاب‌شده)
                </Label>
                {selectedTaskIds.length === 0 && (
                  <span className="text-xs font-medium text-rose-600">
                    انتخاب حداقل یک وظیفه الزامی است
                  </span>
                )}
              </div>

              <div className="relative">
                <Search className="pointer-events-none absolute right-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  value={taskSearch}
                  onChange={(e) => setTaskSearch(e.target.value)}
                  placeholder="جست‌وجو در وظایف پروژه..."
                  className="h-8 pr-8 text-xs"
                />
              </div>

              {selectableTasks.length === 0 ? (
                <p className="py-3 text-center text-xs text-muted-foreground">
                  ابتدا در بخش «وظایف» حداقل یک وظیفه ثبت کنید تا بتوانید نقطه عطف بسازید.
                </p>
              ) : (
                <div className="max-h-44 space-y-1 overflow-y-auto pl-1">
                  {filteredSelectableTasks.map((t) => {
                    const checked = selectedTaskIds.includes(t.id);
                    const normalized = normalizeTaskStatus(t.status);
                    const st = TASK_STATUS[normalized];
                    const linkedElsewhere =
                      Boolean(t.milestoneId) && t.milestoneId !== editing?.id;

                    return (
                      <label
                        key={t.id}
                        className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs transition-colors ${
                          checked
                            ? "border-primary/40 bg-brand-soft/45"
                            : "border-transparent bg-card hover:bg-muted/40"
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleTask(t.id)}
                            className="h-3.5 w-3.5 accent-primary"
                          />
                          <span className="truncate font-medium text-foreground">
                            {t.title}
                          </span>
                        </span>
                        <span className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
                          {linkedElsewhere && <span>(متصل به مرحله دیگر)</span>}
                          <span>{st?.label ?? normalized}</span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between rounded-lg border bg-muted/20 px-3 py-2.5">
                <div>
                  <Label htmlFor="ms-approval" className="cursor-pointer text-sm font-medium">
                    نیازمند تأیید رسمی ناظر / مدیر
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    پس از انجام وظایف، تأیید نهایی توسط عضو دیگری ثبت شود.
                  </p>
                </div>
                <Switch
                  id="ms-approval"
                  dir="ltr"
                  checked={requiresApproval}
                  onCheckedChange={setRequiresApproval}
                />
              </div>

              <div className="flex items-center justify-between rounded-lg border bg-muted/20 px-3 py-2.5">
                <div>
                  <Label htmlFor="ms-visible" className="cursor-pointer text-sm font-medium">
                    نمایش برای همه اعضا و ناظران
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    {clientVisible
                      ? "این نقطه عطف در نقشه راه عمومی پروژه نمایش داده می‌شود."
                      : "فقط برای مدیر و مجری پروژه قابل مشاهده است."}
                  </p>
                </div>
                <Switch
                  id="ms-visible"
                  dir="ltr"
                  checked={clientVisible}
                  onCheckedChange={setClientVisible}
                />
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                انصراف
              </Button>
              <Button type="submit" disabled={pending || selectedTaskIds.length === 0}>
                {pending ? "در حال ذخیره..." : editing ? "ذخیره تغییرات" : "ثبت نقطه عطف"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
