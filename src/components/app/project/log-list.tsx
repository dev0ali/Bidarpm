"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2, Eye, EyeOff, Pencil } from "lucide-react";
import { toast } from "sonner";
import { toggleLogPublished, deleteDailyLog, updateDailyLog } from "@/lib/actions/logs";
import { FORM_SAVE_STATUS } from "@/lib/constants";
import { formatDate, formatDateTime, formatIsoDateInput, faNum } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { JalaliDatePicker } from "@/components/app/jalali-date-picker";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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

export type DailyLogItem = {
  id: string;
  doneText: string;
  nextText: string;
  blockerText: string;
  isPublished: boolean;
  logDate?: Date | string;
  createdAt: Date | string;
  updatedAt?: Date | string;
  createdBy: { name: string } | null;
};

export function LogList({
  projectId,
  logs,
  selectedLogId,
  readOnly = false,
}: {
  projectId: string;
  logs: DailyLogItem[];
  selectedLogId?: string;
  readOnly?: boolean;
}) {
  const router = useRouter();
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [editing, setEditing] = useState<DailyLogItem | null>(null);
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState("");

  async function handleToggle(id: string) {
    setPendingId(id);
    await toggleLogPublished(projectId, id);
    setPendingId(null);
    toast.success("وضعیت انتشار گزارش تغییر کرد.");
    router.refresh();
  }

  async function handleDelete(id: string) {
    setPendingId(id);
    await deleteDailyLog(projectId, id);
    setPendingId(null);
    toast.success("گزارش حذف شد.");
    router.refresh();
  }

  async function handleEditSave(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editing) return;
    setEditSaving(true);
    setEditError("");
    const res = await updateDailyLog(
      projectId,
      editing.id,
      { ok: false },
      new FormData(e.currentTarget)
    );
    setEditSaving(false);
    if (res.ok) {
      toast.success(res.success || "گزارش اصلاح شد.");
      setEditing(null);
      router.refresh();
    } else {
      setEditError(res.error || "خطا در ویرایش گزارش");
      toast.error(res.error || "خطا در ویرایش گزارش", { duration: Infinity });
    }
  }

  if (logs.length === 0) {
    return (
      <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
        هنوز گزارشی ثبت نشده است.
      </p>
    );
  }

  return (
    <div className="space-y-3.5">
      {logs.map((log) => {
        const wasEdited =
          log.updatedAt &&
          new Date(log.updatedAt).getTime() - new Date(log.createdAt).getTime() > 5000;
        const highlighted = selectedLogId === log.id;

        return (
          <div
            key={log.id}
            className={`rounded-2xl border border-border/90 bg-card p-4 shadow-[0_1px_2px_rgba(48,20,56,0.04)] ${
              highlighted ? "ring-2 ring-primary/40" : ""
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span
                  className={`rounded-full border px-2.5 py-0.5 font-medium ${
                    log.isPublished
                      ? "border-status-completed-border bg-status-completed-bg text-status-completed-fg"
                      : "border-border bg-muted text-muted-foreground"
                  }`}
                >
                  {log.isPublished ? "منتشرشده برای تیم و ناظران" : "فقط برای خودم"}
                </span>
                <span className="font-semibold text-foreground tabular-nums">
                  تاریخ گزارش: {formatDate(log.logDate ?? log.createdAt)}
                </span>
                <span className="text-muted-foreground tabular-nums">
                  ثبت: {formatDateTime(log.createdAt)}
                  {log.createdBy ? ` · ${log.createdBy.name}` : ""}
                  {wasEdited ? ` · آخرین ویرایش: ${formatDateTime(log.updatedAt)}` : ""}
                </span>
              </div>
              {!readOnly && (
                <div className="flex items-center gap-1">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setEditError("");
                      setEditing(log);
                    }}
                    aria-label="ویرایش گزارش"
                  >
                    <Pencil className="ml-1 h-3.5 w-3.5" />
                    ویرایش
                  </Button>
                  {log.isPublished ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={pendingId === log.id}
                      onClick={() => handleToggle(log.id)}
                    >
                      <EyeOff className="ml-1 h-4 w-4" />
                      لغو انتشار
                    </Button>
                  ) : (
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button variant="ghost" size="sm" disabled={pendingId === log.id}>
                          <Eye className="ml-1 h-4 w-4" />
                          انتشار
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>انتشار گزارش برای تیم و ناظران</AlertDialogTitle>
                          <AlertDialogDescription>
                            با تأیید، این گزارش برای مدیران و ناظران نمایش داده می‌شود و اعلان
                            برای اعضای پروژه ارسال خواهد شد.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <div className="rounded-xl border bg-muted/20 p-3 text-sm">
                          <p className="text-xs font-medium text-muted-foreground">انجام‌شده:</p>
                          <p className="mt-1 whitespace-pre-wrap">{log.doneText}</p>
                        </div>
                        <AlertDialogFooter>
                          <AlertDialogCancel>انصراف</AlertDialogCancel>
                          <AlertDialogAction onClick={() => handleToggle(log.id)}>
                            تأیید و انتشار
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  )}
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button variant="ghost" size="icon" aria-label="حذف گزارش">
                        <Trash2 className="h-4 w-4 text-feedback-error" />
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>حذف گزارش روزانه</AlertDialogTitle>
                        <AlertDialogDescription>
                          این گزارش برای همیشه حذف می‌شود. ادامه می‌دهید؟
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>انصراف</AlertDialogCancel>
                        <AlertDialogAction
                          onClick={() => handleDelete(log.id)}
                          className="bg-feedback-error hover:bg-feedback-error/90"
                        >
                          حذف
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
              )}
            </div>
            <div className="mt-3 space-y-2.5 text-sm">
              <div className="rounded-xl border border-status-completed-border/70 bg-status-completed-bg/50 p-3">
                <p className="text-xs font-semibold text-status-completed-fg">چه وظایفی انجام شد؟</p>
                <p className="mt-1 whitespace-pre-wrap leading-6 text-foreground">{log.doneText}</p>
              </div>
              {log.nextText && (
                <div className="rounded-xl border border-primary/15 bg-brand-soft/55 p-3">
                  <p className="text-xs font-semibold text-primary">قدم بعدی</p>
                  <p className="mt-1 whitespace-pre-wrap leading-6 text-foreground">{log.nextText}</p>
                </div>
              )}
              {log.blockerText && (
                <div className="rounded-xl border border-status-waitingdata-border/80 bg-status-waitingdata-bg/65 p-3">
                  <p className="text-xs font-semibold text-status-waitingdata-fg">مانع</p>
                  <p className="mt-1 whitespace-pre-wrap leading-6 text-status-waitingdata-fg">{log.blockerText}</p>
                </div>
              )}
            </div>
            <p className="mt-2.5 text-xs text-muted-foreground tabular-nums">
              {faNum(log.doneText.length)} نویسه
            </p>
          </div>
        );
      })}

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <div className="flex items-center justify-between gap-2 pl-8">
              <DialogTitle>ویرایش گزارش روزانه</DialogTitle>
              <span className="text-xs text-muted-foreground">
                {editSaving
                  ? FORM_SAVE_STATUS.SAVING
                  : editError
                    ? FORM_SAVE_STATUS.ERROR
                    : FORM_SAVE_STATUS.IDLE}
              </span>
            </div>
          </DialogHeader>
          {editing && (
            <form onSubmit={handleEditSave} className="space-y-4">
              <p className="text-xs text-muted-foreground">
                وضعیت فعلی انتشار:{" "}
                <strong className="text-foreground">
                  {editing.isPublished ? "منتشرشده برای تیم و ناظران" : "فقط برای خودم"}
                </strong>
              </p>
              {editError && (
                <p className="rounded bg-status-changes-bg p-2 text-xs text-feedback-error">{editError}</p>
              )}
              <div className="space-y-2">
                <Label htmlFor="edit-log-date">تاریخ گزارش</Label>
                <JalaliDatePicker
                  key={editing.id}
                  id="edit-log-date"
                  name="logDate"
                  defaultValue={formatIsoDateInput(editing.logDate ?? editing.createdAt)}
                  allowClear={false}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-log-done">انجام‌شده *</Label>
                <Textarea
                  id="edit-log-done"
                  name="doneText"
                  rows={3}
                  required
                  minLength={3}
                  defaultValue={editing.doneText}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-log-next">قدم بعدی</Label>
                <Textarea
                  id="edit-log-next"
                  name="nextText"
                  rows={2}
                  defaultValue={editing.nextText}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-log-blocker">مانع یا مشکل</Label>
                <Textarea
                  id="edit-log-blocker"
                  name="blockerText"
                  rows={2}
                  defaultValue={editing.blockerText}
                />
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setEditing(null)}>
                  انصراف
                </Button>
                <Button type="submit" disabled={editSaving}>
                  {editSaving ? "در حال ذخیره..." : "ذخیرهٔ اصلاحات"}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
