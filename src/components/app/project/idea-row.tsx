"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  Bug,
  Clock3,
  MessageSquarePlus,
  Plus,
  Send,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import {
  convertIdeaToTask,
  createIdea,
  editIdea,
  submitIdeaClientReply,
  updateIdeaDetails,
  updateIdeaStatus,
} from "@/lib/actions/ideas";
import { ideaToTaskDraft } from "@/lib/actions/ai";
import {
  IDEA_STATUS,
  REQUEST_TYPE,
  TASK_PRIORITY,
  TASK_STATUS,
  type RequestTypeKey,
} from "@/lib/constants";
import { normalizeTaskStatus } from "@/lib/dashboard-helpers";
import { formatDate } from "@/lib/format";
import type { ActionState } from "@/lib/actions/auth";
import { JalaliDatePicker } from "@/components/app/jalali-date-picker";
import { CopyLinkButton } from "@/components/app/copy-link-button";
import { StatusBadge } from "@/components/app/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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

export type IdeaDetailsData = {
  pageOrSection?: string;
  currentBehavior?: string;
  expectedBehavior?: string;
  desiredOutcome?: string;
  urgency?: string;
  neededByDate?: string;
};

export type IdeaItem = {
  id: string;
  title: string;
  body: string;
  status: string;
  requestType?: string;
  detailsJson?: string;
  developerNote?: string;
  clientReply?: string;
  isChangeRequest?: boolean;
  estimateNote?: string;
  convertedTaskId?: string | null;
  convertedTask?: {
    id: string;
    title: string;
    status: string;
    isPrivate?: boolean;
  } | null;
  createdAt: Date | string;
  createdById?: string;
  createdBy: { name: string; role?: string; jobTitle?: string | null } | null;
};

const REQUEST_CARDS: {
  key: RequestTypeKey;
  title: string;
  hint: string;
  icon: typeof Bug;
}[] = [
  { key: "BUG", title: "گزارش مشکل (باگ)", hint: "صفحه یا قابلیتی درست کار نمی‌کند", icon: Bug },
  { key: "FEATURE", title: "قابلیت جدید", hint: "پیشنهاد یک امکان تازه در برنامه", icon: Sparkles },
  {
    key: "CHANGE",
    title: "تغییر در بخش فعلی",
    hint: "بهبود یا ویرایش یک بخش موجود",
    icon: SlidersHorizontal,
  },
  { key: "OTHER", title: "مورد دیگر", hint: "سایر درخواست‌ها و نکات", icon: MessageSquarePlus },
];

function parseDetails(raw?: string): IdeaDetailsData {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return typeof parsed === "object" && parsed ? parsed : {};
  } catch {
    return {};
  }
}

export function IdeaCreateDialog({ projectId }: { projectId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<ActionState>({ ok: false });
  const [pending, setPending] = useState(false);

  const [requestType, setRequestType] = useState<RequestTypeKey>("FEATURE");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [pageOrSection, setPageOrSection] = useState("");
  const [currentBehavior, setCurrentBehavior] = useState("");
  const [expectedBehavior, setExpectedBehavior] = useState("");
  const [desiredOutcome, setDesiredOutcome] = useState("");
  const [urgency, setUrgency] = useState<"LOW" | "MEDIUM" | "HIGH">("MEDIUM");
  const [neededByDate, setNeededByDate] = useState("");

  function reset() {
    setRequestType("FEATURE");
    setTitle("");
    setBody("");
    setPageOrSection("");
    setCurrentBehavior("");
    setExpectedBehavior("");
    setDesiredOutcome("");
    setUrgency("MEDIUM");
    setNeededByDate("");
    setState({ ok: false });
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    setPending(true);
    const fd = new FormData();
    fd.set("requestType", requestType);
    fd.set("title", title);
    fd.set("body", body);
    fd.set(
      "detailsJson",
      JSON.stringify({
        pageOrSection,
        currentBehavior,
        expectedBehavior,
        desiredOutcome,
        urgency,
        neededByDate,
      })
    );

    const res = await createIdea(projectId, { ok: false }, fd);
    setPending(false);
    setState(res);
    if (res.ok) {
      toast.success(res.success || "درخواست ثبت شد.");
      reset();
      setOpen(false);
      router.refresh();
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm">
          <Plus className="ml-1 h-4 w-4" />
          ثبت درخواست جدید
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader className="pl-8">
          <DialogTitle>ثبت درخواست یا پیشنهاد جدید</DialogTitle>
          <DialogDescription>
            نوع درخواست را انتخاب کنید تا جزئیات دقیق‌تر برای تیم اجرایی پروژه ثبت شود.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          {state.error && (
            <Alert variant="destructive">
              <AlertDescription>{state.error}</AlertDescription>
            </Alert>
          )}

          <div className="space-y-2">
            <Label className="text-xs text-muted-foreground">نوع درخواست</Label>
            <div className="grid gap-2 sm:grid-cols-2">
              {REQUEST_CARDS.map((card) => {
                const Icon = card.icon;
                const active = requestType === card.key;
                return (
                  <button
                    key={card.key}
                    type="button"
                    onClick={() => setRequestType(card.key)}
                    className={cn(
                      "flex items-start gap-2.5 rounded-lg border p-2.5 text-right transition-colors",
                      active
                        ? "border-primary bg-brand-soft/40 text-foreground"
                        : "bg-card text-muted-foreground hover:bg-muted/50 hover:text-foreground"
                    )}
                  >
                    <Icon className={cn("mt-0.5 h-4 w-4 shrink-0", active && "text-primary")} />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-foreground">{card.title}</p>
                      <p className="text-xs text-muted-foreground">{card.hint}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="idea-title">عنوان خلاصه *</Label>
            <Input
              id="idea-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              minLength={3}
              placeholder="مثلاً افزودن خروجی اکسل به جدول سفارش‌ها"
            />
          </div>

          {(requestType === "BUG" || requestType === "CHANGE") && (
            <div className="space-y-3 rounded-lg border bg-muted/15 p-3">
              <div className="space-y-1.5">
                <Label htmlFor="idea-page" className="text-xs">
                  در کدام صفحه یا بخش؟
                </Label>
                <Input
                  id="idea-page"
                  value={pageOrSection}
                  onChange={(e) => setPageOrSection(e.target.value)}
                  placeholder="مثلاً صفحه سبد خرید یا موبایل"
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="idea-current" className="text-xs">
                    الان چه اتفاقی می‌افتد؟
                  </Label>
                  <Textarea
                    id="idea-current"
                    rows={2}
                    value={currentBehavior}
                    onChange={(e) => setCurrentBehavior(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="idea-expected" className="text-xs">
                    انتظار دارید چه شود؟
                  </Label>
                  <Textarea
                    id="idea-expected"
                    rows={2}
                    value={expectedBehavior}
                    onChange={(e) => setExpectedBehavior(e.target.value)}
                  />
                </div>
              </div>
            </div>
          )}

          {requestType === "FEATURE" && (
            <div className="space-y-1.5 rounded-lg border bg-muted/15 p-3">
              <Label htmlFor="idea-outcome" className="text-xs">
                این قابلیت چه مشکلی را حل می‌کند یا چه نتیجه‌ای دارد؟
              </Label>
              <Textarea
                id="idea-outcome"
                rows={2}
                value={desiredOutcome}
                onChange={(e) => setDesiredOutcome(e.target.value)}
              />
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="idea-body">توضیحات بیشتر (اختیاری)</Label>
            <Textarea
              id="idea-body"
              rows={3}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="هر توضیح یا نمونه دیگری که به درک بهتر کمک می‌کند..."
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>میزان اهمیت</Label>
              <Select
                value={urgency}
                onValueChange={(v) => setUrgency(v as "LOW" | "MEDIUM" | "HIGH")}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="LOW">کم — در فرصت مناسب</SelectItem>
                  <SelectItem value="MEDIUM">متوسط</SelectItem>
                  <SelectItem value="HIGH">زیاد — اولویت بالا</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>تاریخ پیشنهادی نیاز (اختیاری)</Label>
              <JalaliDatePicker value={neededByDate} onChange={setNeededByDate} />
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              انصراف
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "در حال ثبت..." : "ثبت درخواست"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function IdeaRow({
  projectId,
  idea,
  canManage,
  isProjectManager = false,
  teams = [],
  currentUserId = "",
  highlighted = false,
}: {
  projectId: string;
  idea: IdeaItem;
  canManage: boolean;
  isProjectManager?: boolean;
  teams?: { id: string; name: string }[];
  currentUserId?: string;
  highlighted?: boolean;
}) {
  const router = useRouter();
  const [aiError, setAiError] = useState("");
  const [aiLoading, setAiLoading] = useState(false);

  const [draftOpen, setDraftOpen] = useState(false);
  const [draftTitle, setDraftTitle] = useState(idea.title);
  const [draftDescription, setDraftDescription] = useState(idea.body);
  const [draftType, setDraftType] = useState<"FEATURE" | "BUG" | "TASK">(
    idea.requestType === "BUG" ? "BUG" : idea.requestType === "FEATURE" ? "FEATURE" : "TASK"
  );
  const [draftPriority, setDraftPriority] = useState<"NORMAL" | "IMPORTANT" | "URGENT">("NORMAL");
  const [draftTeamId, setDraftTeamId] = useState<string>(teams[0]?.id ?? "");
  const [converting, setConverting] = useState(false);

  const [editOpen, setEditOpen] = useState(false);
  const [editTitle, setEditTitle] = useState(idea.title);
  const [editBody, setEditBody] = useState(idea.body);
  const [editType, setEditType] = useState(idea.requestType ?? "FEATURE");
  const [editPending, setEditPending] = useState(false);

  const [estimate, setEstimate] = useState(idea.estimateNote ?? "");
  const [isCr, setIsCr] = useState(Boolean(idea.isChangeRequest));
  const [developerNote, setDeveloperNote] = useState(idea.developerNote ?? "");
  const [savingMeta, setSavingMeta] = useState(false);

  const [noteDialogStatus, setNoteDialogStatus] = useState<string | null>(null);
  const [statusNoteDraft, setStatusNoteDraft] = useState(idea.developerNote ?? "");

  const [clientReplyText, setClientReplyText] = useState("");
  const [replyPending, setReplyPending] = useState(false);

  const canEditRequest =
    isProjectManager ||
    (Boolean(idea.createdById) &&
      idea.createdById === currentUserId &&
      Date.now() - new Date(idea.createdAt).getTime() <= 5 * 60 * 1000);

  const details = parseDetails(idea.detailsJson);
  const st = IDEA_STATUS[idea.status as keyof typeof IDEA_STATUS];
  const rt = REQUEST_TYPE[(idea.requestType ?? "FEATURE") as keyof typeof REQUEST_TYPE];

  async function handleAi() {
    setAiLoading(true);
    setAiError("");
    const res = await ideaToTaskDraft(projectId, idea.id);
    setAiLoading(false);
    setDraftTitle(idea.title);
    if (res.ok && res.text) {
      setDraftDescription(res.text);
    } else {
      setAiError(res.error || "تولید پیش‌نویس با AI ناموفق بود؛ می‌توانید دستی ویرایش کنید.");
      setDraftDescription(idea.body);
    }
    setDraftOpen(true);
  }

  async function handleConvert() {
    if (!draftTeamId) {
      toast.error("تیم مقصد وظیفه را انتخاب کنید.", { duration: Infinity });
      return;
    }
    setConverting(true);
    const res = await convertIdeaToTask(projectId, idea.id, {
      title: draftTitle,
      description: draftDescription,
      type: draftType,
      priority: draftPriority,
      targetTeamId: draftTeamId,
    });
    setConverting(false);
    if (res.ok) {
      setDraftOpen(false);
      toast.success("درخواست به وظیفهٔ پروژه تبدیل شد.");
      router.refresh();
    } else {
      toast.error(res.error || "تبدیل به وظیفه انجام نشد.", { duration: Infinity });
    }
  }

  async function handleSaveMeta() {
    setSavingMeta(true);
    const res = await updateIdeaDetails(projectId, idea.id, {
      isChangeRequest: isCr,
      estimateNote: estimate,
      developerNote,
    });
    setSavingMeta(false);
    if (res.ok) {
      toast.success("تغییرات درخواست ذخیره شد.");
      router.refresh();
    } else {
      toast.error(res.error || "ذخیره انجام نشد.", { duration: Infinity });
    }
  }

  async function handleEditRequest() {
    setEditPending(true);
    const res = await editIdea(projectId, idea.id, {
      title: editTitle,
      body: editBody,
      requestType: editType,
    });
    setEditPending(false);
    if (res.ok) {
      toast.success("درخواست ویرایش شد.");
      setEditOpen(false);
      router.refresh();
    } else {
      toast.error(res.error || "ویرایش درخواست انجام نشد.", { duration: Infinity });
    }
  }

  async function handleStatusTransition(nextStatus: string, noteOverride?: string) {
    if (
      (nextStatus === "NEEDS_INFO" || nextStatus === "DEFERRED" || nextStatus === "REJECTED") &&
      noteOverride === undefined
    ) {
      setStatusNoteDraft(developerNote);
      setNoteDialogStatus(nextStatus);
      return;
    }
    const res = await updateIdeaStatus(projectId, idea.id, nextStatus, noteOverride);
    if (res.ok) {
      toast.success("وضعیت درخواست تغییر کرد.");
      setNoteDialogStatus(null);
      router.refresh();
    } else {
      toast.error(res.error || "تغییر وضعیت انجام نشد.", { duration: Infinity });
    }
  }

  async function handleClientReply(e: React.FormEvent) {
    e.preventDefault();
    if (replyPending) return;
    setReplyPending(true);
    const res = await submitIdeaClientReply(projectId, idea.id, clientReplyText);
    setReplyPending(false);
    if (res.ok) {
      setClientReplyText("");
      toast.success("توضیح تکمیلی برای تیم پروژه ارسال شد.");
      router.refresh();
    } else {
      toast.error(res.error || "ارسال پاسخ انجام نشد.", { duration: Infinity });
    }
  }

  const convertedTaskHref = idea.convertedTask
    ? canManage || !idea.convertedTask.isPrivate
      ? `/projects/${projectId}?tab=tasks&task=${idea.convertedTask.id}`
      : null
    : null;

  const convertedNormStatus = idea.convertedTask
    ? normalizeTaskStatus(idea.convertedTask.status)
    : null;

  return (
    <div
      className={cn(
        "rounded-xl border bg-white p-4",
        highlighted && "ring-2 ring-primary/40",
        idea.status === "NEEDS_INFO" && "border-amber-300 bg-amber-50/20"
      )}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            {rt && <StatusBadge label={rt.short} color={rt.color} />}
            <p className="text-sm font-semibold">{idea.title}</p>
            {idea.isChangeRequest && (
              <Badge variant="outline" className="gap-1 border-amber-300 bg-amber-50 text-amber-800">
                <AlertCircle className="h-3 w-3" />
                درخواست تغییر محدوده
              </Badge>
            )}
            {idea.estimateNote && (
              <Badge variant="outline" className="gap-1">
                <Clock3 className="h-3 w-3" />
                برآورد: {idea.estimateNote}
              </Badge>
            )}
          </div>

          {(details.pageOrSection ||
            details.currentBehavior ||
            details.expectedBehavior ||
            details.desiredOutcome ||
            details.neededByDate) && (
            <div className="grid gap-1.5 rounded-lg border bg-muted/20 p-2.5 text-xs sm:grid-cols-2">
              {details.pageOrSection && (
                <p>
                  <span className="text-muted-foreground">بخش / صفحه: </span>
                  <span className="font-medium">{details.pageOrSection}</span>
                </p>
              )}
              {details.neededByDate && (
                <p className="tabular-nums">
                  <span className="text-muted-foreground">تاریخ پیشنهادی نیاز: </span>
                  <span className="font-medium">{formatDate(details.neededByDate)}</span>
                </p>
              )}
              {details.currentBehavior && (
                <p>
                  <span className="text-muted-foreground">وضعیت فعلی: </span>
                  {details.currentBehavior}
                </p>
              )}
              {details.expectedBehavior && (
                <p>
                  <span className="text-muted-foreground">رفتار مورد انتظار: </span>
                  {details.expectedBehavior}
                </p>
              )}
              {details.desiredOutcome && (
                <p className="sm:col-span-2">
                  <span className="text-muted-foreground">نتیجه مورد انتظار: </span>
                  {details.desiredOutcome}
                </p>
              )}
            </div>
          )}

          {idea.body && (
            <p className="whitespace-pre-wrap text-xs leading-6 text-muted-foreground">
              {idea.body}
            </p>
          )}

          {idea.developerNote && (
            <div className="rounded-lg border border-sky-200 bg-sky-50/70 p-2.5 text-xs text-sky-900">
              <strong className="block text-sky-950">پاسخ و یادداشت تیم اجرایی:</strong>
              <p className="mt-1 whitespace-pre-wrap leading-6">{idea.developerNote}</p>
            </div>
          )}

          {idea.clientReply && (
            <div className="rounded-lg border bg-muted/25 p-2.5 text-xs">
              <strong className="block text-foreground">توضیح تکمیلی ثبت‌کننده:</strong>
              <p className="mt-1 whitespace-pre-wrap leading-6 text-muted-foreground">
                {idea.clientReply}
              </p>
            </div>
          )}

          {idea.convertedTask && convertedNormStatus && (
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-violet-200 bg-violet-50/50 px-3 py-2 text-xs">
              <span className="font-medium text-violet-900">
                تبدیل‌شده به وظیفه: {idea.convertedTask.title}
              </span>
              <StatusBadge
                label={TASK_STATUS[convertedNormStatus]?.label ?? idea.convertedTask.status}
                color={TASK_STATUS[convertedNormStatus]?.color ?? ""}
              />
              {convertedTaskHref && (
                <Link
                  href={convertedTaskHref}
                  className="mr-auto inline-flex items-center gap-1 font-medium text-primary hover:underline"
                >
                  مشاهده وظیفه
                  <ArrowLeft className="h-3 w-3" />
                </Link>
              )}
            </div>
          )}

          <p className="text-xs text-muted-foreground tabular-nums">
            ثبت‌کننده: {idea.createdBy?.name ?? "نامشخص"}
            {idea.createdBy?.jobTitle ? ` (${idea.createdBy.jobTitle})` : ""} · {formatDate(idea.createdAt)}
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <StatusBadge label={st?.label ?? idea.status} color={st?.color ?? ""} />
          {canManage && (
            <CopyLinkButton
              path={`/projects/${projectId}?tab=conversations&section=ideas&idea=${idea.id}`}
              label={`کپی لینک درخواست ${idea.title}`}
              variant="ghost"
              iconOnly
            />
          )}
          {canManage && idea.status !== "CONVERTED" && (
            <Select value={idea.status} onValueChange={(v) => handleStatusTransition(v)}>
              <SelectTrigger className="h-8 w-40 text-xs" aria-label="تغییر وضعیت درخواست">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(IDEA_STATUS)
                  .filter(([key]) => key !== "CONVERTED")
                  .map(([key, v]) => (
                    <SelectItem key={key} value={key}>
                      {v.label}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          )}
          {canEditRequest && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setEditTitle(idea.title);
                setEditBody(idea.body);
                setEditType(idea.requestType ?? "FEATURE");
                setEditOpen(true);
              }}
            >
              ویرایش درخواست
              {!isProjectManager && " (۵ دقیقه)"}
            </Button>
          )}
          {isProjectManager && idea.status !== "CONVERTED" && (
            <>
              <Button variant="ghost" size="sm" onClick={handleAi} disabled={aiLoading}>
                <Sparkles className="ml-1 h-4 w-4" />
                {aiLoading ? "..." : "پیش‌نویس وظیفه با AI"}
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setAiError("");
                  setDraftTitle(idea.title);
                  setDraftDescription(idea.body);
                  setDraftOpen(true);
                }}
              >
                تبدیل به وظیفه
              </Button>
            </>
          )}
        </div>
      </div>

      {/* فرم ارسال توضیح تکمیلی در وضعیت NEEDS_INFO */}
      {!canManage && idea.status === "NEEDS_INFO" && (
        <form onSubmit={handleClientReply} className="mt-3 space-y-2 border-t pt-3">
          <Label htmlFor={`reply-${idea.id}`} className="text-xs font-medium text-amber-900">
            تیم اجرایی برای بررسی دقیق‌تر نیاز به توضیح بیشتر دارد:
          </Label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Textarea
              id={`reply-${idea.id}`}
              rows={2}
              value={clientReplyText}
              onChange={(e) => setClientReplyText(e.target.value)}
              placeholder="توضیحات تکمیلی خود را اینجا بنویسید..."
              className="text-xs"
            />
            <Button type="submit" size="sm" disabled={replyPending} className="shrink-0">
              <Send className="ml-1 h-3.5 w-3.5" />
              {replyPending ? "در حال ارسال..." : "ارسال توضیحات تکمیلی"}
            </Button>
          </div>
        </form>
      )}

      {/* تنظیمات محدوده و برآورد */}
      {canManage && idea.status !== "CONVERTED" && (
        <div className="mt-3 space-y-2 border-t pt-3 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex cursor-pointer items-center gap-1.5">
              <Checkbox checked={isCr} onCheckedChange={(v) => setIsCr(Boolean(v))} />
              <span>درخواست تغییر محدوده / زمان</span>
            </label>
            <Input
              value={estimate}
              onChange={(e) => setEstimate(e.target.value)}
              placeholder="برآورد زمانی ساده (مثلاً ۲ روز)"
              className="h-8 w-48 text-xs"
            />
            <Input
              value={developerNote}
              onChange={(e) => setDeveloperNote(e.target.value)}
              placeholder="یادداشت شفاف برای ثبت‌کننده و ناظران (اختیاری)"
              className="h-8 min-w-[220px] flex-1 text-xs"
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={savingMeta}
              onClick={handleSaveMeta}
              className="h-8 text-xs"
            >
              {savingMeta ? "در حال ذخیره..." : "ذخیره برآورد و یادداشت"}
            </Button>
          </div>
        </div>
      )}

      {/* دیالوگ یادداشت */}
      <Dialog open={!!noteDialogStatus} onOpenChange={(o) => !o && setNoteDialogStatus(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader className="pl-8">
            <DialogTitle>
              یادداشت برای وضعیت «
              {noteDialogStatus
                ? IDEA_STATUS[noteDialogStatus as keyof typeof IDEA_STATUS]?.label
                : ""}
              »
            </DialogTitle>
            <DialogDescription>
              این توضیح به ثبت‌کننده نمایش داده و اعلان می‌شود.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor={`dev-note-${idea.id}`}>توضیح یا پرسش تکمیلی</Label>
            <Textarea
              id={`dev-note-${idea.id}`}
              rows={3}
              value={statusNoteDraft}
              onChange={(e) => setStatusNoteDraft(e.target.value)}
              placeholder="مثلاً لطفاً نمونه صفحه یا متن دقیق مورد نظرتان را مشخص کنید..."
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setNoteDialogStatus(null)}>
              انصراف
            </Button>
            <Button
              type="button"
              onClick={() => {
                if (noteDialogStatus) {
                  setDeveloperNote(statusNoteDraft);
                  handleStatusTransition(noteDialogStatus, statusNoteDraft);
                }
              }}
            >
              ثبت تغییر وضعیت
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* دیالوگ تبدیل به وظیفه */}
      <Dialog open={draftOpen} onOpenChange={setDraftOpen}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader className="pl-8">
            <DialogTitle>تبدیل درخواست به وظیفه</DialogTitle>
            <DialogDescription>
              مشخصات وظیفهٔ جدید را پیش از ایجاد بررسی کنید.
            </DialogDescription>
          </DialogHeader>
          {aiError && (
            <Alert variant="destructive">
              <AlertDescription>{aiError}</AlertDescription>
            </Alert>
          )}
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor={`idea-task-title-${idea.id}`}>عنوان وظیفه</Label>
              <Input
                id={`idea-task-title-${idea.id}`}
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>نوع وظیفه</Label>
                <Select
                  value={draftType}
                  onValueChange={(v) => setDraftType(v as "FEATURE" | "BUG" | "TASK")}
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="FEATURE">قابلیت جدید</SelectItem>
                    <SelectItem value="BUG">باگ</SelectItem>
                    <SelectItem value="TASK">وظیفه</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>اولویت</Label>
                <Select
                  value={draftPriority}
                  onValueChange={(v) => setDraftPriority(v as "NORMAL" | "IMPORTANT" | "URGENT")}
                >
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
              <div className="space-y-1.5">
                <Label>تیم مقصد (اجباری)</Label>
                <Select value={draftTeamId} onValueChange={setDraftTeamId}>
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue placeholder="انتخاب تیم" />
                  </SelectTrigger>
                  <SelectContent>
                    {teams.map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`idea-task-desc-${idea.id}`}>شرح وظیفه</Label>
              <Textarea
                id={`idea-task-desc-${idea.id}`}
                value={draftDescription}
                onChange={(e) => setDraftDescription(e.target.value)}
                rows={5}
              />
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setDraftOpen(false)}>
              لغو
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={converting || draftTitle.trim().length < 2}
              onClick={handleConvert}
            >
              {converting ? "در حال تبدیل..." : "ایجاد وظیفه"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* دیالوگ ویرایش درخواست — سازنده تا ۵ دقیقه و مدیر پروژه همیشه */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>ویرایش درخواست</DialogTitle>
            <DialogDescription>
              {isProjectManager
                ? "مدیر پروژه در هر زمان می‌تواند درخواست را ویرایش کند."
                : "ویرایش فقط تا ۵ دقیقه پس از ثبت درخواست ممکن است."}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor={`idea-edit-title-${idea.id}`}>عنوان درخواست *</Label>
              <Input
                id={`idea-edit-title-${idea.id}`}
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`idea-edit-type-${idea.id}`}>نوع درخواست</Label>
              <Select value={editType} onValueChange={setEditType}>
                <SelectTrigger id={`idea-edit-type-${idea.id}`} className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="BUG">گزارش مشکل (باگ)</SelectItem>
                  <SelectItem value="FEATURE">قابلیت جدید</SelectItem>
                  <SelectItem value="CHANGE">تغییر در بخش فعلی</SelectItem>
                  <SelectItem value="OTHER">مورد دیگر</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`idea-edit-body-${idea.id}`}>توضیحات</Label>
              <Textarea
                id={`idea-edit-body-${idea.id}`}
                rows={5}
                value={editBody}
                onChange={(e) => setEditBody(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setEditOpen(false)}>
              لغو
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={editPending || editTitle.trim().length < 3}
              onClick={handleEditRequest}
            >
              {editPending ? "در حال ذخیره..." : "ذخیره تغییرات"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
