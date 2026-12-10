"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Pencil, Rocket, Send, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { publishRelease, updateRelease, updateReleaseStatus } from "@/lib/actions/releases";
import { generateReleaseNotes } from "@/lib/actions/ai";
import { RELEASE_STATUS, TASK_TYPE } from "@/lib/constants";
import { normalizeTaskStatus } from "@/lib/dashboard-helpers";
import { faNum, formatDate, formatIsoDateInput } from "@/lib/format";
import { computeGroupProgress } from "@/lib/workflow-helpers";
import { JalaliDatePicker } from "@/components/app/jalali-date-picker";
import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export type ReleaseLinkedTask = {
  id: string;
  title: string;
  status: string;
  type?: string;
  parentTaskId?: string | null;
  isPrivate?: boolean;
};

export type ReleaseItem = {
  id: string;
  version: string;
  title?: string;
  notes: string;
  clientSummary?: string;
  knownIssues?: string;
  url: string;
  status: string;
  targetDate?: Date | string | null;
  publishedAt: Date | string | null;
  createdAt: Date | string;
  tasks?: ReleaseLinkedTask[];
};

export function ReleaseList({
  projectId,
  releases,
}: {
  projectId: string;
  releases: ReleaseItem[];
}) {
  const router = useRouter();
  const [edit, setEdit] = useState<ReleaseItem | null>(null);
  const [editNotes, setEditNotes] = useState("");
  const [editClientSummary, setEditClientSummary] = useState("");
  const [editTargetDate, setEditTargetDate] = useState("");
  const [editPublishedAt, setEditPublishedAt] = useState("");
  const [aiForId, setAiForId] = useState<string | null>(null);
  const [aiText, setAiText] = useState("");
  const [aiLoading, setAiLoading] = useState(false);

  if (releases.length === 0) {
    return (
      <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
        هنوز نسخه‌ای ثبت نشده است.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {releases.map((r) => {
        const st = RELEASE_STATUS[r.status as keyof typeof RELEASE_STATUS];
        const linked = r.tasks ?? [];
        const prog = computeGroupProgress(linked);
        const features = linked.filter((t) => t.type === "FEATURE");
        const bugs = linked.filter((t) => t.type === "BUG");
        const others = linked.filter((t) => t.type !== "FEATURE" && t.type !== "BUG");

        return (
          <div key={r.id} className="rounded-xl border bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold" dir="ltr">
                  {r.version}
                </span>
                {r.title && <span className="text-sm font-medium">{r.title}</span>}
                <StatusBadge label={st?.label ?? r.status} color={st?.color ?? ""} />
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground tabular-nums">
                {r.targetDate && <span>تاریخ هدف: {formatDate(r.targetDate)}</span>}
                <span>تاریخ انتشار: {formatDate(r.publishedAt ?? r.createdAt)}</span>
              </div>
            </div>

            {prog.active > 0 && (
              <div className="mt-3 space-y-1">
                <div className="flex items-center justify-between text-xs text-muted-foreground tabular-nums">
                  <span>
                    پیشرفت وظایف متصل: {faNum(prog.done)} از {faNum(prog.active)} وظیفه
                  </span>
                  <span className="font-semibold text-foreground">{faNum(prog.percent ?? 0)}٪</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-primary transition-all"
                    style={{ width: `${prog.percent ?? 0}%` }}
                  />
                </div>
              </div>
            )}

            {r.clientSummary && (
              <div className="mt-2.5 rounded-lg border bg-muted/20 p-2.5 text-xs">
                <span className="font-semibold text-foreground">خلاصهٔ مدیریتی: </span>
                <span className="whitespace-pre-wrap text-muted-foreground">{r.clientSummary}</span>
              </div>
            )}

            {r.notes && (
              <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-muted-foreground">
                {r.notes}
              </p>
            )}

            {linked.length > 0 && (
              <div className="mt-3 space-y-2 rounded-lg border bg-muted/10 p-3 text-xs">
                {[
                  { title: TASK_TYPE.FEATURE.label, list: features },
                  { title: "اصلاح باگ‌ها", list: bugs },
                  { title: "سایر وظایف", list: others },
                ]
                  .filter((g) => g.list.length > 0)
                  .map((group) => (
                    <div key={group.title}>
                      <p className="font-semibold text-foreground">{group.title}</p>
                      <ul className="mt-1 space-y-1">
                        {group.list.map((t) => {
                          const isDone = normalizeTaskStatus(t.status) === "COMPLETED";
                          return (
                            <li key={t.id} className="flex items-center gap-1.5 text-muted-foreground">
                              <CheckCircle2
                                className={`h-3.5 w-3.5 shrink-0 ${
                                  isDone ? "text-status-completed-fg" : "text-muted-foreground/40"
                                }`}
                              />
                              <span className={isDone ? "line-through" : ""}>
                                {t.title}
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  ))}
              </div>
            )}

            {r.knownIssues && (
              <p className="mt-2 rounded bg-status-waitingdata-bg px-3 py-2 text-xs text-status-waitingdata-fg">
                <strong>مشکلات شناخته‌شده: </strong>
                {r.knownIssues}
              </p>
            )}

            <div className="mt-3 flex flex-wrap items-center gap-2">
              {r.url && (
                <Button variant="ghost" size="sm" asChild>
                  <a href={r.url} target="_blank" rel="noreferrer" dir="ltr">
                    لینک نسخه
                  </a>
                </Button>
              )}
              <Button
                variant="ghost"
                size="sm"
                onClick={async () => {
                  setAiLoading(true);
                  setAiForId(r.id);
                  setAiText("");
                  const res = await generateReleaseNotes(projectId, r.id);
                  setAiLoading(false);
                  setAiText(res.ok ? res.text || "" : res.error || "خطا");
                }}
                disabled={aiLoading}
              >
                <Sparkles className="ml-1 h-3.5 w-3.5" />
                {aiLoading && aiForId === r.id ? "..." : "توضیحات با AI"}
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setEdit(r);
                  setEditNotes(r.notes);
                  setEditClientSummary(r.clientSummary ?? "");
                  setEditTargetDate(formatIsoDateInput(r.targetDate));
                  setEditPublishedAt(formatIsoDateInput(r.publishedAt));
                }}
              >
                <Pencil className="ml-1 h-3.5 w-3.5" />
                ویرایش
              </Button>
              {r.status === "DRAFT" && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={async () => {
                    const res = await updateReleaseStatus(projectId, r.id, "READY");
                    if (res.ok) {
                      toast.success(`نسخهٔ ${r.version} به وضعیت «آماده انتشار» تغییر یافت.`);
                      router.refresh();
                    }
                  }}
                >
                  <Rocket className="ml-1 h-3.5 w-3.5" />
                  آماده انتشار
                </Button>
              )}
              {(r.status === "DRAFT" || r.status === "READY") && (
                <Button
                  size="sm"
                  onClick={async () => {
                    await publishRelease(projectId, r.id);
                    toast.success(`نسخهٔ ${r.version} منتشر شد.`);
                    router.refresh();
                  }}
                >
                  <Send className="ml-1 h-3.5 w-3.5" />
                  انتشار برای تیم و ناظران
                </Button>
              )}
            </div>

            {aiForId === r.id && aiText && (
              <div className="mt-3 space-y-2 rounded-lg border border-primary/30 bg-primary/5 p-3">
                <p className="text-xs font-medium text-muted-foreground">
                  پیش‌نویس هوش مصنوعی (قابل ویرایش و اعمال در نسخه):
                </p>
                <Textarea
                  value={aiText}
                  onChange={(e) => setAiText(e.target.value)}
                  rows={4}
                  className="bg-white text-sm"
                />
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      setEdit(r);
                      setEditNotes(aiText);
                      setEditClientSummary(r.clientSummary || aiText);
                      setEditTargetDate(formatIsoDateInput(r.targetDate));
                      setEditPublishedAt(formatIsoDateInput(r.publishedAt));
                      setAiForId(null);
                    }}
                  >
                    جایگزینی در ویرایش
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setEdit(r);
                      setEditNotes(r.notes.trim() ? `${r.notes.trim()}\n\n${aiText}` : aiText);
                      setEditClientSummary(r.clientSummary ?? "");
                      setEditTargetDate(formatIsoDateInput(r.targetDate));
                      setEditPublishedAt(formatIsoDateInput(r.publishedAt));
                      setAiForId(null);
                    }}
                  >
                    افزودن به توضیحات
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setAiForId(null);
                      setAiText("");
                    }}
                  >
                    لغو
                  </Button>
                </div>
              </div>
            )}
          </div>
        );
      })}

      <Dialog open={!!edit} onOpenChange={(o) => !o && setEdit(null)}>
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader className="pl-8">
            <DialogTitle>ویرایش نسخه</DialogTitle>
          </DialogHeader>
          {edit && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const fd = new FormData(e.currentTarget);
                fd.set("notes", editNotes);
                fd.set("clientSummary", editClientSummary);
                fd.set("targetDate", editTargetDate);
                fd.set("publishedAt", editPublishedAt);
                const res = await updateRelease(projectId, edit.id, { ok: false }, fd);
                if (res.ok) {
                  toast.success(res.success || "نسخه ذخیره شد.");
                  setEdit(null);
                  router.refresh();
                } else {
                  toast.error(res.error || "ذخیره ناموفق بود.", { duration: Infinity });
                }
              }}
              className="space-y-4"
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="er-version">شمارهٔ نسخه</Label>
                  <Input id="er-version" name="version" dir="ltr" defaultValue={edit.version} required />
                </div>
                <div className="space-y-2">
                  <Label>تاریخ هدف</Label>
                  <JalaliDatePicker value={editTargetDate} onChange={setEditTargetDate} />
                </div>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>تاریخ انتشار</Label>
                  <JalaliDatePicker value={editPublishedAt} onChange={setEditPublishedAt} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="er-title">عنوان نسخه</Label>
                  <Input id="er-title" name="title" defaultValue={edit.title ?? ""} />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="er-client-summary">خلاصه قابل فهم برای تیم و ناظران</Label>
                <Textarea
                  id="er-client-summary"
                  rows={2}
                  value={editClientSummary}
                  onChange={(e) => setEditClientSummary(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="er-url">لینک نسخه</Label>
                <Input id="er-url" name="url" dir="ltr" defaultValue={edit.url} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="er-notes">توضیحات</Label>
                <Textarea
                  id="er-notes"
                  name="notes"
                  rows={4}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="er-issues">مشکلات شناخته‌شده</Label>
                <Textarea
                  id="er-issues"
                  name="knownIssues"
                  rows={2}
                  defaultValue={edit.knownIssues ?? ""}
                />
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setEdit(null)}>
                  انصراف
                </Button>
                <Button type="submit">ذخیره</Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
