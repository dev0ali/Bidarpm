"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  Eye,
  EyeOff,
  FileCheck2,
  History,
  MessageSquareWarning,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import {
  createProjectUpdate,
  deleteProjectUpdate,
  publishProjectUpdate,
  updateProjectUpdate,
} from "@/lib/actions/project-updates";
import { generateWeeklyUpdateDraft } from "@/lib/actions/ai";
import { PROJECT_HEALTH, type ProjectHealthKey } from "@/lib/constants";
import { faNum, formatDate, formatDateTime } from "@/lib/format";
import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogFooter,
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
import { cn } from "@/lib/utils";

export type ProjectUpdateItem = {
  id: string;
  health: string;
  summary: string;
  completedItems: string;
  inProgressItems: string;
  nextSteps: string;
  blockers: string;
  clientNeeds: string;
  deadlineNote: string;
  isPublished: boolean;
  publishedAt: Date | string | null;
  editHistoryJson: string;
  createdAt: Date | string;
  updatedAt: Date | string;
  author?: { name: string } | null;
};

type EditHistorySnapshot = {
  editedAt: string;
  healthStatus?: string;
  summary: string;
};

function parseHistory(raw: string): EditHistorySnapshot[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function WeeklyUpdateManager({
  projectId,
  updates,
  currentHealthStatus = "ON_TRACK",
  readOnly = false,
}: {
  projectId: string;
  updates: ProjectUpdateItem[];
  currentHealthStatus?: string;
  readOnly?: boolean;
}) {
  const router = useRouter();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ProjectUpdateItem | null>(null);
  const [confirmPublishOpen, setConfirmPublishOpen] = useState(false);

  const [healthStatus, setHealthStatus] = useState<string>(currentHealthStatus || "ON_TRACK");
  const [summary, setSummary] = useState("");
  const [completedItems, setCompletedItems] = useState("");
  const [inProgressItems, setInProgressItems] = useState("");
  const [nextSteps, setNextSteps] = useState("");
  const [blockers, setBlockers] = useState("");
  const [clientNeeds, setClientNeeds] = useState("");
  const [deadlineNote, setDeadlineNote] = useState("");
  const [isPublished, setIsPublished] = useState(false);

  const [pending, setPending] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);

  const visibleUpdates = readOnly ? updates.filter((u) => u.isPublished) : updates;

  function openCreate() {
    setEditing(null);
    setHealthStatus(currentHealthStatus || "ON_TRACK");
    setSummary("");
    setCompletedItems("");
    setInProgressItems("");
    setNextSteps("");
    setBlockers("");
    setClientNeeds("");
    setDeadlineNote("");
    setIsPublished(false);
    setFormOpen(true);
  }

  function openEdit(u: ProjectUpdateItem) {
    setEditing(u);
    setHealthStatus(u.health || "ON_TRACK");
    setSummary(u.summary);
    setCompletedItems(u.completedItems);
    setInProgressItems(u.inProgressItems);
    setNextSteps(u.nextSteps);
    setBlockers(u.blockers);
    setClientNeeds(u.clientNeeds);
    setDeadlineNote(u.deadlineNote);
    setIsPublished(u.isPublished);
    setFormOpen(true);
  }

  async function handleAiDraft() {
    setAiLoading(true);
    const res = await generateWeeklyUpdateDraft(projectId);
    setAiLoading(false);
    if (!res.ok || !res.draft) {
      toast.error(res.error || "ساخت پیش‌نویس با هوش مصنوعی ناموفق بود.", { duration: Infinity });
      return;
    }
    setSummary(res.draft.summary || summary);
    if (res.draft.completedItems) setCompletedItems(res.draft.completedItems);
    if (res.draft.inProgressItems) setInProgressItems(res.draft.inProgressItems);
    if (res.draft.nextSteps) setNextSteps(res.draft.nextSteps);
    if (res.draft.blockers && res.draft.blockers !== "مورد جدیدی ثبت نشده است") {
      setBlockers(res.draft.blockers);
    }
    if (res.draft.clientNeeds && res.draft.clientNeeds !== "مورد جدیدی ثبت نشده است") {
      setClientNeeds(res.draft.clientNeeds);
    }
    if (res.draft.deadlineNote) setDeadlineNote(res.draft.deadlineNote);
    toast.success("پیش‌نویس گزارش هفتگی در فرم قرار گرفت؛ پیش از انتشار بازبینی کنید.");
  }

  async function performSave() {
    if (summary.trim().length < 5) {
      toast.error("خلاصهٔ وضعیت هفتگی باید حداقل ۵ نویسه باشد.", { duration: Infinity });
      return;
    }
    setPending(true);
    const payload = {
      healthStatus,
      summary: summary.trim(),
      completedItems: completedItems.trim(),
      inProgressItems: inProgressItems.trim(),
      nextSteps: nextSteps.trim(),
      blockers: blockers.trim(),
      clientNeeds: clientNeeds.trim(),
      deadlineNote: deadlineNote.trim(),
      isPublished,
    };
    const res = editing
      ? await updateProjectUpdate(projectId, editing.id, payload)
      : await createProjectUpdate(projectId, payload);
    setPending(false);
    setConfirmPublishOpen(false);
    if (!res.ok) {
      toast.error(res.error || "ذخیره گزارش هفتگی انجام نشد.", { duration: Infinity });
      return;
    }
    toast.success(
      isPublished
        ? "گزارش هفتگی برای تیم و ناظران منتشر و وضعیت سلامت پروژه همگام‌سازی شد."
        : "پیش‌نویس گزارش هفتگی ذخیره شد."
    );
    setFormOpen(false);
    router.refresh();
  }

  function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (summary.trim().length < 5) {
      toast.error("خلاصهٔ وضعیت هفتگی باید حداقل ۵ نویسه باشد.", { duration: Infinity });
      return;
    }
    if (isPublished && (!editing || !editing.isPublished)) {
      setConfirmPublishOpen(true);
      return;
    }
    void performSave();
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <FileCheck2 className="h-4 w-4 text-primary" />
              گزارش‌های وضعیت هفتگی (Weekly Updates)
            </CardTitle>
            <p className="mt-1 text-xs text-muted-foreground">
              گزارش جامع وضعیت پروژه، وظایف انجام‌شده، برنامه هفته آینده و موارد نیازمند همراهی تیم و ناظران.
            </p>
          </div>
          {!readOnly && (
            <Button size="sm" onClick={openCreate} className="whitespace-nowrap shrink-0">
              <Plus className="ml-1 h-4 w-4" />
              ثبت گزارش هفتگی
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent>
        {visibleUpdates.length === 0 ? (
          <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
            {readOnly
              ? "هنوز گزارش هفتگی منتشر نشده است."
              : "هنوز گزارش هفتگی ثبت نشده است. با یک کلیک می‌توانید پیش‌نویس هفتگی بسازید یا گزارش ساختاریافته ثبت کنید."}
          </div>
        ) : (
          <div className="space-y-4">
            {visibleUpdates.map((u) => {
              const healthMeta =
                PROJECT_HEALTH[(u.health as ProjectHealthKey) || "ON_TRACK"] ??
                PROJECT_HEALTH.ON_TRACK;
              const history = parseHistory(u.editHistoryJson);
              const showHistory = expandedHistoryId === u.id;

              return (
                <div key={u.id} className="rounded-xl border bg-white p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-medium",
                          healthMeta.color
                        )}
                      >
                        <span className={cn("h-2 w-2 rounded-full", healthMeta.dot)} />
                        {healthMeta.label}
                      </span>
                      {!readOnly && (
                        <StatusBadge
                          label={u.isPublished ? "منتشرشده برای تیم و ناظران" : "پیش‌نویس (داخلی)"}
                          color={
                            u.isPublished
                              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                              : "border-border bg-muted text-muted-foreground"
                          }
                        />
                      )}
                      <span className="text-muted-foreground tabular-nums">
                        {u.publishedAt
                          ? `انتشار: ${formatDate(u.publishedAt)}`
                          : `ثبت: ${formatDateTime(u.createdAt)}`}
                        {u.author ? ` · ${u.author.name}` : ""}
                      </span>
                    </div>

                    {!readOnly && (
                      <div className="flex items-center gap-1">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => openEdit(u)}
                        >
                          <Pencil className="ml-1 h-3.5 w-3.5" />
                          ویرایش
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={async () => {
                            const res = await publishProjectUpdate(projectId, u.id);
                            if (res.ok) {
                              toast.success(
                                u.isPublished
                                  ? "انتشار عمومی گزارش لغو شد."
                                  : "گزارش هفتگی برای تیم و ناظران منتشر شد."
                              );
                              router.refresh();
                            }
                          }}
                        >
                          {u.isPublished ? (
                            <>
                              <EyeOff className="ml-1 h-3.5 w-3.5" />
                              لغو انتشار
                            </>
                          ) : (
                            <>
                              <Eye className="ml-1 h-3.5 w-3.5" />
                              انتشار
                            </>
                          )}
                        </Button>
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button type="button" size="icon" variant="ghost" aria-label="حذف گزارش هفتگی">
                              <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>حذف گزارش هفتگی</AlertDialogTitle>
                              <AlertDialogDescription>
                                این گزارش وضعیت هفتگی برای همیشه حذف می‌شود.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>انصراف</AlertDialogCancel>
                              <AlertDialogAction
                                className="bg-rose-600 hover:bg-rose-700"
                                onClick={async () => {
                                  await deleteProjectUpdate(projectId, u.id);
                                  toast.success("گزارش حذف شد.");
                                  router.refresh();
                                }}
                              >
                                حذف
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </div>
                    )}
                  </div>

                  <p className="whitespace-pre-wrap text-sm font-medium leading-6 text-foreground">
                    {u.summary}
                  </p>

                  <div className="grid gap-3 md:grid-cols-2">
                    {u.completedItems && (
                      <div className="rounded-lg border bg-emerald-50/30 p-3 text-xs leading-5">
                        <p className="mb-1 flex items-center gap-1 font-semibold text-emerald-800">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          وظایف تکمیل‌شده
                        </p>
                        <p className="whitespace-pre-wrap text-foreground">{u.completedItems}</p>
                      </div>
                    )}
                    {u.inProgressItems && (
                      <div className="rounded-lg border bg-brand-soft/30 p-3 text-xs leading-5">
                        <p className="mb-1 font-semibold text-primary">در حال انجام</p>
                        <p className="whitespace-pre-wrap text-foreground">{u.inProgressItems}</p>
                      </div>
                    )}
                    {u.nextSteps && (
                      <div className="rounded-lg border bg-muted/20 p-3 text-xs leading-5">
                        <p className="mb-1 font-semibold text-foreground">برنامه هفته آینده</p>
                        <p className="whitespace-pre-wrap text-muted-foreground">{u.nextSteps}</p>
                      </div>
                    )}
                    {u.clientNeeds && (
                      <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-xs leading-5 text-amber-900">
                        <p className="mb-1 flex items-center gap-1 font-semibold">
                          <MessageSquareWarning className="h-3.5 w-3.5" />
                          نیازمند همکاری یا تأیید تیم و ناظران
                        </p>
                        <p className="whitespace-pre-wrap">{u.clientNeeds}</p>
                      </div>
                    )}
                  </div>

                  {(u.blockers || u.deadlineNote) && (
                    <div className="flex flex-wrap gap-3 text-xs">
                      {u.blockers && (
                        <div className="flex-1 rounded-lg border border-rose-200 bg-rose-50/60 p-2.5 text-rose-800">
                          <span className="inline-flex items-center gap-1 font-semibold">
                            <AlertTriangle className="h-3.5 w-3.5" />
                            موانع و ریسک‌ها:{" "}
                          </span>
                          <span className="whitespace-pre-wrap">{u.blockers}</span>
                        </div>
                      )}
                      {u.deadlineNote && (
                        <div className="flex-1 rounded-lg border bg-slate-50 p-2.5 text-slate-700">
                          <span className="inline-flex items-center gap-1 font-semibold">
                            <CalendarClock className="h-3.5 w-3.5" />
                            وضعیت موعد:{" "}
                          </span>
                          <span>{u.deadlineNote}</span>
                        </div>
                      )}
                    </div>
                  )}

                  {history.length > 0 && (
                    <div className="border-t pt-2">
                      <button
                        type="button"
                        onClick={() => setExpandedHistoryId(showHistory ? null : u.id)}
                        className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
                      >
                        <History className="h-3 w-3" />
                        <span>تاریخچهٔ ویرایش‌ها ({faNum(history.length)} نسخه قبلی)</span>
                        <ChevronDown
                          className={cn("h-3 w-3 transition-transform", showHistory && "rotate-180")}
                        />
                      </button>
                      {showHistory && (
                        <div className="mt-2 space-y-1.5 rounded-lg bg-muted/30 p-2.5 text-xs">
                          {history.map((h, idx) => (
                            <div key={idx} className="border-b pb-1.5 last:border-0 last:pb-0">
                              <p className="text-xs text-muted-foreground tabular-nums">
                                نسخه ثبت‌شده در {formatDateTime(h.editedAt)}
                              </p>
                              <p className="mt-0.5 text-foreground">{h.summary}</p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </CardContent>

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader className="pl-8">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <DialogTitle>
                {editing ? "ویرایش گزارش هفتگی" : "ثبت گزارش وضعیت هفتگی"}
              </DialogTitle>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleAiDraft}
                disabled={aiLoading}
              >
                <Sparkles className="ml-1 h-3.5 w-3.5" />
                {aiLoading ? "در حال تولید پیش‌نویس..." : "پیشنهاد پیش‌نویس با AI"}
              </Button>
            </div>
          </DialogHeader>
          <form onSubmit={handleFormSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label>وضعیت سلامت پروژه در این هفته</Label>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {Object.entries(PROJECT_HEALTH).map(([k, item]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setHealthStatus(k)}
                    className={cn(
                      "flex items-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-medium",
                      healthStatus === k
                        ? "border-primary bg-brand-soft/60 text-primary"
                        : "bg-white hover:bg-muted/40"
                    )}
                  >
                    <span className={cn("h-2 w-2 shrink-0 rounded-full", item.dot)} />
                    <span className="truncate">{item.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="wu-summary">خلاصهٔ مدیریتی وضعیت *</Label>
              <Textarea
                id="wu-summary"
                rows={3}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="تصویر کلی پیشرفت این هفته به زبان ساده و شفاف برای اعضای سازمان و ناظران..."
                required
                minLength={5}
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="wu-completed">وظایف تکمیل‌شده</Label>
                <Textarea
                  id="wu-completed"
                  rows={3}
                  value={completedItems}
                  onChange={(e) => setCompletedItems(e.target.value)}
                  placeholder="- تکمیل بخش ..."
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="wu-inprogress">در حال انجام</Label>
                <Textarea
                  id="wu-inprogress"
                  rows={3}
                  value={inProgressItems}
                  onChange={(e) => setInProgressItems(e.target.value)}
                  placeholder="- پیاده‌سازی ..."
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="wu-next">برنامه هفته آینده</Label>
                <Textarea
                  id="wu-next"
                  rows={3}
                  value={nextSteps}
                  onChange={(e) => setNextSteps(e.target.value)}
                  placeholder="- شروع تست ..."
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="wu-needs">چه مواردی از مدیران یا ناظران لازم است؟</Label>
                <Textarea
                  id="wu-needs"
                  rows={3}
                  value={clientNeeds}
                  onChange={(e) => setClientNeeds(e.target.value)}
                  placeholder="مثلاً تأیید رنگ و چیدمان صفحه پرداخت"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="wu-blockers">موانع یا ریسک‌ها (اختیاری)</Label>
                <Textarea
                  id="wu-blockers"
                  rows={2}
                  value={blockers}
                  onChange={(e) => setBlockers(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="wu-deadline">وضعیت موعد تحویل (اختیاری)</Label>
                <Input
                  id="wu-deadline"
                  value={deadlineNote}
                  onChange={(e) => setDeadlineNote(e.target.value)}
                  placeholder="مثلاً طبق زمان‌بندی جلو می‌رویم"
                />
              </div>
            </div>

            <div className="flex items-center justify-between rounded-lg border bg-muted/20 px-3 py-2.5">
              <div>
                <Label htmlFor="wu-publish" className="cursor-pointer text-sm font-medium">
                  انتشار برای تیم و ناظران
                </Label>
                <p className="text-xs text-muted-foreground">
                  {isPublished
                    ? "با ذخیره، گزارش برای تیم و ناظران منتشر می‌شود و وضعیت سلامت پروژه به‌روزرسانی می‌شود."
                    : "فعلاً فقط به‌عنوان پیش‌نویس برای خودتان ذخیره می‌شود."}
                </p>
              </div>
              <Switch
                id="wu-publish"
                dir="ltr"
                checked={isPublished}
                onCheckedChange={setIsPublished}
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>
                انصراف
              </Button>
              <Button type="submit" disabled={pending}>
                {pending
                  ? "در حال ذخیره..."
                  : isPublished
                    ? "تأیید و انتشار گزارش"
                    : "ذخیره پیش‌نویس"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmPublishOpen} onOpenChange={setConfirmPublishOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>تأیید انتشار گزارش هفتگی</AlertDialogTitle>
            <AlertDialogDescription>
              این گزارش وضعیت هفتگی در نمای پروژه برای مدیران و ناظران نمایش داده می‌شود و اعلان داخل برنامه ارسال خواهد شد. آیا مطمئن هستید؟
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>بازگشت</AlertDialogCancel>
            <AlertDialogAction onClick={() => void performSave()} disabled={pending}>
              {pending ? "در حال انتشار..." : "بله، منتشر شود"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
