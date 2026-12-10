"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, ChevronUp, Plus, Sparkles, Tag } from "lucide-react";
import { toast } from "sonner";
import { createTask } from "@/lib/actions/tasks";
import { improveTaskDescription } from "@/lib/actions/ai";
import {
  FORM_SAVE_STATUS,
  TASK_ESTIMATE_SIZE,
  TASK_PRIORITY,
  TASK_TEMPLATES,
  TASK_TYPE,
  type TaskTemplatePreset,
} from "@/lib/constants";
import { formatTaskVisibilityLabel } from "@/lib/workflow-helpers";
import type { ActionState } from "@/lib/actions/auth";
import type { EpicOption, MilestoneOption, ReleaseOption } from "./task-types";
import { JalaliDatePicker } from "@/components/app/jalali-date-picker";
import { MentionTextarea } from "@/components/app/mention-textarea";
import { AssigneeSelect } from "./assignee-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { cn } from "@/lib/utils";

const initial: ActionState = { ok: false };
const CREATE_TYPES = ["TASK", "BUG", "FEATURE", "EPIC"] as const;

export function NewTaskDialog({
  projectId,
  documents = [],
  epics = [],
  releases = [],
  milestones = [],
  projectLabels = [],
  teams = [],
  isProjectManager = false,
  myTeamName = null,
  defaultOpen = false,
  defaultStatus = "NOT_STARTED",
  defaultType = "TASK",
  open: controlledOpen,
  onOpenChange: controlledOnOpenChange,
  trigger,
}: {
  projectId: string;
  documents?: { id: string; title: string }[];
  epics?: EpicOption[];
  releases?: ReleaseOption[];
  milestones?: MilestoneOption[];
  projectLabels?: string[];
  teams?: { id: string; name: string; isActive?: boolean }[];
  isProjectManager?: boolean;
  myTeamName?: string | null;
  defaultOpen?: boolean;
  defaultStatus?: string;
  defaultType?: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  trigger?: ReactNode;
}) {
  const router = useRouter();
  const activeTeams = teams.filter((t) => t.isActive !== false);
  const [owningTeamId, setOwningTeamId] = useState<string>(() => {
    if (isProjectManager) return activeTeams[0]?.id ?? "";
    return "";
  });
  const [internalOpen, setInternalOpen] = useState(defaultOpen);
  const isControlled = controlledOpen !== undefined;
  const open = isControlled ? controlledOpen : internalOpen;
  const setOpen = (next: boolean) => {
    if (!isControlled) setInternalOpen(next);
    controlledOnOpenChange?.(next);
  };

  const [state, setState] = useState<ActionState>(initial);
  const [pending, setPending] = useState(false);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState("NORMAL");
  const [type, setType] = useState(defaultType);
  const [estimateSize, setEstimateSize] = useState("NONE");
  const [startDate, setStartDate] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [isPrivate, setIsPrivate] = useState(false);
  const [documentId, setDocumentId] = useState("NONE");
  const [epicId, setEpicId] = useState("NONE");
  const [targetReleaseId, setTargetReleaseId] = useState("NONE");
  const [milestoneId, setMilestoneId] = useState("NONE");
  const [assigneeId, setAssigneeId] = useState("");
  const [selectedLabels, setSelectedLabels] = useState<string[]>([]);
  const [checklistItems, setChecklistItems] = useState<{ id: string; text: string; done: boolean }[]>([]);
  const [activeTemplateId, setActiveTemplateId] = useState<string | null>(null);
  const [showMore, setShowMore] = useState(false);

  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState("");
  const [aiDraft, setAiDraft] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setType(defaultType);
    }
  }, [open, defaultType]);

  function resetFields() {
    setTitle("");
    setDescription("");
    setPriority("NORMAL");
    setType(defaultType);
    setEstimateSize("NONE");
    setStartDate("");
    setDueDate("");
    setIsPrivate(false);
    setDocumentId("NONE");
    setEpicId("NONE");
    setTargetReleaseId("NONE");
    setMilestoneId("NONE");
    setAssigneeId("");
    setSelectedLabels([]);
    setChecklistItems([]);
    setActiveTemplateId(null);
    setShowMore(false);
    setAiDraft(null);
    setAiError("");
    setState(initial);
  }

  function applyTemplate(tpl: TaskTemplatePreset) {
    setActiveTemplateId(tpl.id);
    setType(tpl.type);
    setPriority(tpl.priority);
    if (!title.trim()) {
      setTitle(tpl.titlePrefix);
    }
    setDescription(tpl.description);
    setChecklistItems(
      tpl.checklist.map((text, idx) => ({
        id: `tpl-${tpl.id}-${idx}`,
        text,
        done: false,
      }))
    );
  }

  function toggleLabel(lbl: string) {
    setSelectedLabels((prev) =>
      prev.includes(lbl) ? prev.filter((x) => x !== lbl) : [...prev, lbl]
    );
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    setPending(true);
    setState(initial);
    const fd = new FormData();
    fd.set("title", title);
    fd.set("description", description);
    fd.set("status", defaultStatus === "BACKLOG" ? "BACKLOG" : "NOT_STARTED");
    fd.set("priority", priority);
    fd.set("type", type);
    fd.set("estimateSize", estimateSize === "NONE" ? "" : estimateSize);
    fd.set("startDate", startDate);
    fd.set("dueDate", dueDate);
    if (isPrivate) fd.set("isPrivate", "on");
    if (documentId !== "NONE") fd.set("documentId", documentId);
    if (epicId !== "NONE" && type !== "EPIC") fd.set("epicId", epicId);
    if (targetReleaseId !== "NONE") fd.set("targetReleaseId", targetReleaseId);
    if (milestoneId !== "NONE") fd.set("milestoneId", milestoneId);
    fd.set("assigneeId", assigneeId || "NONE");
    fd.set("labelsJson", JSON.stringify(selectedLabels));
    fd.set("checklistJson", JSON.stringify(checklistItems));

    const res = await createTask(projectId, initial, fd);
    setPending(false);
    setState(res);
    if (res.ok) {
      toast.success(res.success || "وظیفه ثبت شد.");
      resetFields();
      setOpen(false);
      router.refresh();
    }
  }

  async function handleAi() {
    setAiLoading(true);
    setAiError("");
    const res = await improveTaskDescription(projectId, title, description);
    setAiLoading(false);
    if (!res.ok) {
      setAiError(res.error || "خطا در ارتباط با دستیار هوشمند");
      return;
    }
    setAiDraft(res.text || "");
  }

  const formStatus = pending
    ? FORM_SAVE_STATUS.SAVING
    : state.error
      ? FORM_SAVE_STATUS.ERROR
      : title.trim() || description.trim()
        ? FORM_SAVE_STATUS.DIRTY
        : FORM_SAVE_STATUS.IDLE;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {trigger !== undefined ? (
        trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>
      ) : (
        <DialogTrigger asChild>
          <Button size="sm" className="whitespace-nowrap shrink-0">
            <Plus className="ml-1 h-4 w-4" />
            ثبت وظیفه
          </Button>
        </DialogTrigger>
      )}
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <div className="flex items-center justify-between gap-2 pl-8">
            <DialogTitle>ثبت وظیفه</DialogTitle>
            <span className="text-xs text-muted-foreground">{formStatus}</span>
          </div>
          <DialogDescription>
            {defaultStatus === "BACKLOG"
              ? "وظیفه در صف بک‌لاگ ثبت می‌شود و با @ می‌توانید به اعضای پروژه اشاره کنید."
              : "وظیفه به‌صورت خودکار در وضعیت «انجام نشده» ثبت می‌شود؛ با @ می‌توانید به اعضای پروژه اشاره کنید."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {state.error && (
            <Alert variant="destructive">
              <AlertDescription>{state.error}</AlertDescription>
            </Alert>
          )}

          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">قالب آماده (اختیاری)</Label>
            <div className="flex flex-wrap gap-1.5">
              {TASK_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => applyTemplate(tpl)}
                  className={cn(
                    "rounded-md border px-2.5 py-1 text-xs transition-colors whitespace-nowrap",
                    activeTemplateId === tpl.id
                      ? "border-primary bg-brand-soft font-medium text-primary"
                      : "bg-card text-muted-foreground hover:bg-muted hover:text-foreground"
                  )}
                >
                  {tpl.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="task-title">عنوان وظیفه *</Label>
            <Input
              id="task-title"
              name="title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              minLength={2}
              placeholder="مثلاً طراحی فرم ثبت سفارش"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-2">
              <Label>نوع وظیفه</Label>
              <Select value={type} onValueChange={setType}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CREATE_TYPES.map((k) => (
                    <SelectItem key={k} value={k}>
                      {TASK_TYPE[k].label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>مسئول انجام</Label>
              <AssigneeSelect projectId={projectId} value={assigneeId} onChange={setAssigneeId} />
            </div>
            <div className="space-y-2">
              <Label>اولویت</Label>
              <Select value={priority} onValueChange={setPriority}>
                <SelectTrigger>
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

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="task-desc">توضیحات (با پشتیبانی از @mention)</Label>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleAi}
                disabled={aiLoading}
                className="h-7 px-2 text-xs"
              >
                <Sparkles className="ml-1 h-3.5 w-3.5" />
                {aiLoading ? "در حال پیشنهاد..." : "بهبود توضیح وظیفه"}
              </Button>
            </div>
            <MentionTextarea
              id="task-desc"
              name="description"
              projectId={projectId}
              rows={3}
              value={description}
              onChange={setDescription}
              placeholder="توضیحات و معیار انجام؛ برای اشاره به همکار @ بزنید..."
            />
            {aiError && <p className="text-xs text-rose-600">{aiError}</p>}
            {aiDraft !== null && (
              <div className="space-y-2 rounded-lg border border-primary/30 bg-primary/5 p-3">
                <p className="text-xs font-medium text-foreground">
                  پیشنهاد قابل ویرایش (خودکار ذخیره نمی‌شود):
                </p>
                <Textarea
                  value={aiDraft}
                  onChange={(e) => setAiDraft(e.target.value)}
                  rows={3}
                  className="bg-white text-sm"
                />
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      setDescription(aiDraft);
                      setAiDraft(null);
                    }}
                  >
                    جایگزینی متن
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setDescription((prev) =>
                        prev.trim() ? `${prev.trim()}\n\n${aiDraft}` : aiDraft
                      );
                      setAiDraft(null);
                    }}
                  >
                    افزودن به متن
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setAiDraft(null)}
                  >
                    لغو
                  </Button>
                </div>
              </div>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="task-start">تاریخ شروع (اختیاری)</Label>
              <JalaliDatePicker
                id="task-start"
                value={startDate}
                onChange={setStartDate}
                placeholder="انتخاب تاریخ شروع"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="task-due">موعد انجام (اختیاری)</Label>
              <JalaliDatePicker
                id="task-due"
                value={dueDate}
                onChange={setDueDate}
                placeholder="انتخاب موعد شمسی"
              />
            </div>
          </div>

          {/* تیم مالک وظیفه (v1.6.7) */}
          {isProjectManager ? (
            <div className="space-y-1.5">
              <Label>تیم مالک وظیفه</Label>
              <Select value={owningTeamId} onValueChange={setOwningTeamId}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue placeholder="انتخاب تیم" />
                </SelectTrigger>
                <SelectContent>
                  {activeTeams.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <input type="hidden" name="owningTeamId" value={owningTeamId} />
            </div>
          ) : (
            <div className="rounded-lg border bg-muted/20 px-3 py-2 text-xs text-muted-foreground">
              تیم مالک وظیفه:{" "}
              <strong className="text-foreground">{myTeamName ?? "بدون تیم"}</strong>
              {myTeamName ? (
                <span className="block leading-5">
                  تیم وظیفه به‌طور خودکار تیم شما در این پروژه است؛ تغییر آن فقط توسط مدیر پروژه ممکن است.
                </span>
              ) : (
                <span className="block font-medium text-amber-800">
                  تیم شما در این پروژه تعیین نشده است؛ تا تعیین تیم، ثبت وظیفه ممکن نیست.
                </span>
              )}
            </div>
          )}

          <div className="flex items-center justify-between gap-3 rounded-lg border bg-muted/20 p-3">
            <div>
              <Label htmlFor="task-client-visible" className="cursor-pointer text-sm font-medium">
                نمایش برای همه اعضا و ناظران
              </Label>
              <p className="mt-0.5 text-xs text-muted-foreground">
                وضعیت فعلی:{" "}
                <strong className="text-foreground">{formatTaskVisibilityLabel(isPrivate)}</strong>
              </p>
            </div>
            <Switch
              id="task-client-visible"
              dir="ltr"
              checked={!isPrivate}
              onCheckedChange={(checked) => setIsPrivate(!checked)}
            />
          </div>

          {checklistItems.length > 0 && (
            <div className="rounded-lg border bg-muted/10 p-3 text-xs">
              <p className="font-medium text-foreground">
                چک‌لیست پیش‌فرض قالب ({checklistItems.length.toLocaleString("fa-IR")} مورد):
              </p>
              <ul className="mt-1.5 list-inside list-disc space-y-1 text-muted-foreground">
                {checklistItems.map((item) => (
                  <li key={item.id}>{item.text}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="border-t pt-2">
            <button
              type="button"
              onClick={() => setShowMore((v) => !v)}
              className="flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
            >
              {showMore ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              گزینه‌های برنامه‌ریزی بیشتر (بخش بزرگ، نسخه، برچسب‌ها، سند)
            </button>
            {showMore && (
              <div className="mt-3 space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label>اندازه وظیفه (تخمینی)</Label>
                    <Select value={estimateSize} onValueChange={setEstimateSize}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="NONE">مشخص‌نشده</SelectItem>
                        {Object.entries(TASK_ESTIMATE_SIZE).map(([k, v]) => (
                          <SelectItem key={k} value={k}>
                            {v.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {type !== "EPIC" && (
                    <div className="space-y-1.5">
                      <Label>بخش بزرگ (Epic)</Label>
                      <Select value={epicId} onValueChange={setEpicId}>
                        <SelectTrigger>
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
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="NONE">بدون نسخه هدف</SelectItem>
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
                      <SelectTrigger>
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
                </div>

                {documents.length > 0 && (
                  <div className="space-y-1.5">
                    <Label>ارتباط با سند پروژه</Label>
                    <Select value={documentId} onValueChange={setDocumentId}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="NONE">بدون سند مرتبط</SelectItem>
                        {documents.map((doc) => (
                          <SelectItem key={doc.id} value={doc.id}>
                            {doc.title}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}

                {projectLabels.length > 0 && (
                  <div className="space-y-1.5">
                    <Label className="flex items-center gap-1 text-xs">
                      <Tag className="h-3.5 w-3.5" />
                      برچسب‌ها
                    </Label>
                    <div className="flex flex-wrap gap-1.5">
                      {projectLabels.map((lbl) => {
                        const active = selectedLabels.includes(lbl);
                        return (
                          <button
                            key={lbl}
                            type="button"
                            onClick={() => toggleLabel(lbl)}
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
              </div>
            )}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              انصراف
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "در حال ذخیره..." : "ثبت وظیفه"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
