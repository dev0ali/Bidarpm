"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { createDailyLog } from "@/lib/actions/logs";
import { generateDailyReport } from "@/lib/actions/ai";
import { FORM_SAVE_STATUS } from "@/lib/constants";
import { formatDate, todayIsoDate } from "@/lib/format";
import type { ActionState } from "@/lib/actions/auth";
import { Button } from "@/components/ui/button";
import { JalaliDatePicker } from "@/components/app/jalali-date-picker";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

function parseAiDailySections(text: string) {
  const parts = text.split(/\n+/);
  const section = (name: string) => {
    const idx = parts.findIndex((p) => p.includes(name));
    if (idx === -1) return "";
    const value: string[] = [];
    for (let i = idx + 1; i < parts.length; i++) {
      if (/^(امروز|قدم|چه مانع)/.test(parts[i])) break;
      value.push(parts[i]);
    }
    return value.join("\n").trim();
  };
  return {
    done: section("امروز") || text.trim(),
    next: section("قدم"),
    blocker: section("چه مانع"),
  };
}

export function LogForm({ projectId }: { projectId: string }) {
  const router = useRouter();
  const [state, setState] = useState<ActionState>({ ok: false });
  const [pending, setPending] = useState(false);

  const [logDate, setLogDate] = useState(() => todayIsoDate());
  const [doneText, setDoneText] = useState("");
  const [nextText, setNextText] = useState("");
  const [blockerText, setBlockerText] = useState("");
  const [publish, setPublish] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState("");
  const [aiDraft, setAiDraft] = useState<string | null>(null);

  const isDirty = Boolean(doneText.trim() || nextText.trim() || blockerText.trim());
  const formStatus = pending
    ? FORM_SAVE_STATUS.SAVING
    : state.error
      ? FORM_SAVE_STATUS.ERROR
      : state.ok && !isDirty
        ? FORM_SAVE_STATUS.SAVED
        : isDirty
          ? FORM_SAVE_STATUS.DIRTY
          : FORM_SAVE_STATUS.IDLE;

  async function submitLog() {
    if (pending) return;
    setPending(true);
    setState({ ok: false });
    const fd = new FormData();
    fd.set("logDate", logDate);
    fd.set("doneText", doneText);
    fd.set("nextText", nextText);
    fd.set("blockerText", blockerText);
    if (publish) fd.set("publish", "on");

    let res: Awaited<ReturnType<typeof createDailyLog>>;
    try {
      res = await createDailyLog(projectId, { ok: false }, fd);
    } catch {
      // خطای سرور/ذخیره‌سازی: متن گزارش در فرم حفظ می‌شود و پیام روشن نمایش داده می‌شود.
      setPending(false);
      setConfirmOpen(false);
      setState({
        ok: false,
        error: "ذخیرهٔ گزارش انجام نشد؛ ذخیره‌سازی در دسترس نیست. لطفاً دوباره تلاش کنید.",
      });
      return;
    }
    setPending(false);
    setState(res);
    if (res.ok) {
      toast.success(res.success || "گزارش ذخیره شد.");
      setDoneText("");
      setNextText("");
      setBlockerText("");
      setPublish(false);
      setShowPreview(false);
      setConfirmOpen(false);
      setAiDraft(null);
      router.refresh();
    } else {
      setConfirmOpen(false);
      toast.error(res.error || "ذخیرهٔ گزارش ناموفق بود.", { duration: Infinity });
    }
  }

  async function handleFormSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (doneText.trim().length < 3) {
      setState({ ok: false, error: "وظایف انجام‌شدهٔ امروز را بنویسید (حداقل ۳ نویسه)." });
      return;
    }
    if (publish) {
      setConfirmOpen(true);
      return;
    }
    await submitLog();
  }

  async function handleAi(e: React.MouseEvent) {
    e.preventDefault();
    setAiLoading(true);
    setAiError("");
    const res = await generateDailyReport(projectId);
    setAiLoading(false);
    if (!res.ok) {
      setAiError(res.error || "سرویس هوش مصنوعی در دسترس نیست.");
      return;
    }
    setAiDraft(res.text || "");
  }

  function applyAiReplace() {
    if (!aiDraft) return;
    const parsed = parseAiDailySections(aiDraft);
    setDoneText(parsed.done);
    setNextText(parsed.next);
    setBlockerText(parsed.blocker);
    setAiDraft(null);
    toast.info("پیش‌نویس در فرم جایگزین شد؛ پیش از ذخیره می‌توانید ویرایش کنید.");
  }

  function applyAiAppend() {
    if (!aiDraft) return;
    const parsed = parseAiDailySections(aiDraft);
    setDoneText((prev) => (prev.trim() ? `${prev.trim()}\n${parsed.done}` : parsed.done));
    if (parsed.next) {
      setNextText((prev) => (prev.trim() ? `${prev.trim()}\n${parsed.next}` : parsed.next));
    }
    if (parsed.blocker) {
      setBlockerText((prev) =>
        prev.trim() ? `${prev.trim()}\n${parsed.blocker}` : parsed.blocker
      );
    }
    setAiDraft(null);
    toast.info("پیش‌نویس به فرم اضافه شد.");
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-base">ثبت گزارش روزانه</CardTitle>
          <span className="text-xs text-muted-foreground">{formStatus}</span>
        </div>
        <p className="text-xs text-muted-foreground">
          به‌طور پیش‌فرض «فقط برای خودم» ذخیره می‌شود؛ فقط در صورت تأیید انتشار، برای تیم و
          ناظران نمایش داده می‌شود.
        </p>
      </CardHeader>
      <CardContent>
        <form id="daily-log-form" onSubmit={handleFormSubmit} className="space-y-4">
          {state.error && (
            <Alert variant="destructive">
              <AlertDescription>{state.error}</AlertDescription>
            </Alert>
          )}
          {state.success && !isDirty && (
            <Alert>
              <AlertDescription>{state.success}</AlertDescription>
            </Alert>
          )}
          {aiError && (
            <Alert variant="destructive">
              <AlertDescription>{aiError}</AlertDescription>
            </Alert>
          )}

          {aiDraft !== null && (
            <div className="space-y-2 rounded-lg border border-primary/30 bg-primary/5 p-3">
              <Label htmlFor="ai-log-preview" className="text-xs font-medium">
                پیش‌نویس پیشنهادی (قابل ویرایش پیش از اعمال)
              </Label>
              <Textarea
                id="ai-log-preview"
                value={aiDraft}
                onChange={(e) => setAiDraft(e.target.value)}
                rows={5}
                className="bg-white text-sm"
              />
              <div className="flex flex-wrap gap-2">
                <Button type="button" size="sm" onClick={applyAiReplace}>
                  جایگزینی متن
                </Button>
                <Button type="button" size="sm" variant="outline" onClick={applyAiAppend}>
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

          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="space-y-2 min-w-[210px]">
              <Label htmlFor="logDate">تاریخ گزارش</Label>
              <JalaliDatePicker
                id="logDate"
                name="logDate"
                value={logDate}
                onChange={setLogDate}
                allowClear={false}
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowPreview((v) => !v)}
              >
                {showPreview ? (
                  <EyeOff className="ml-1 h-4 w-4" />
                ) : (
                  <Eye className="ml-1 h-4 w-4" />
                )}
                {showPreview ? "بازگشت به ویرایش" : "پیش‌نمایش"}
              </Button>
              <Button type="button" variant="ghost" size="sm" onClick={handleAi} disabled={aiLoading}>
                <Sparkles className="ml-1 h-4 w-4" />
                {aiLoading ? "در حال پیشنهاد..." : "پیشنهاد متن گزارش"}
              </Button>
            </div>
          </div>

          {showPreview ? (
            <div className="space-y-3 rounded-lg border bg-muted/20 p-4 text-sm">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>
                  نمای قابل مشاهده در حالت:{" "}
                  <strong className="text-foreground">
                    {publish ? "منتشرشده برای تیم و ناظران" : "فقط برای خودم"}
                  </strong>
                </span>
                <span>تاریخ: {formatDate(logDate)}</span>
              </div>
              <div>
                <p className="text-xs font-medium text-muted-foreground">چه وظایفی انجام شد؟</p>
                <p className="mt-1 whitespace-pre-wrap leading-6">{doneText || "—"}</p>
              </div>
              {nextText && (
                <div>
                  <p className="text-xs font-medium text-muted-foreground">قدم بعدی چیست؟</p>
                  <p className="mt-1 whitespace-pre-wrap leading-6">{nextText}</p>
                </div>
              )}
              {blockerText && (
                <div className="rounded-lg bg-amber-50 p-3 text-amber-800">
                  <span className="font-medium">مانع: </span>
                  {blockerText}
                </div>
              )}
            </div>
          ) : (
            <>
              <div className="space-y-2">
                <Label htmlFor="doneText">امروز چه وظیفه‌ای انجام شد؟ *</Label>
                <Textarea
                  id="doneText"
                  name="doneText"
                  rows={3}
                  required
                  minLength={3}
                  value={doneText}
                  onChange={(e) => setDoneText(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="nextText">قدم بعدی چیست؟</Label>
                <Textarea
                  id="nextText"
                  name="nextText"
                  rows={2}
                  value={nextText}
                  onChange={(e) => setNextText(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="blockerText">آیا مانعی وجود دارد؟ (اختیاری)</Label>
                <Textarea
                  id="blockerText"
                  name="blockerText"
                  rows={2}
                  value={blockerText}
                  onChange={(e) => setBlockerText(e.target.value)}
                />
              </div>
            </>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-3">
            <div className="flex items-center gap-2">
              <Checkbox
                id="publish-log"
                checked={publish}
                onCheckedChange={(v) => setPublish(Boolean(v))}
              />
              <Label htmlFor="publish-log" className="cursor-pointer text-sm font-normal">
                انتشار برای تیم و ناظران
              </Label>
            </div>
            <Button type="submit" disabled={pending}>
              {pending
                ? "در حال ذخیره..."
                : publish
                  ? "پیش‌نمایش و انتشار گزارش"
                  : "ذخیرهٔ پیش‌نویس (فقط برای خودم)"}
            </Button>
          </div>
        </form>

        <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>تأیید انتشار گزارش برای تیم و ناظران</AlertDialogTitle>
              <AlertDialogDescription>
                با تأیید، این گزارش در نمای پروژه برای مدیران و ناظران نمایش داده می‌شود و اعلان
                داخل برنامه برای اعضای پروژه ارسال خواهد شد.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <div className="space-y-2 rounded-lg border bg-muted/20 p-3 text-sm">
              <p className="text-xs text-muted-foreground">تاریخ گزارش: {formatDate(logDate)}</p>
              <div>
                <p className="text-xs font-medium text-muted-foreground">انجام‌شده:</p>
                <p className="whitespace-pre-wrap text-sm">{doneText}</p>
              </div>
              {nextText && (
                <div>
                  <p className="text-xs font-medium text-muted-foreground">قدم بعدی:</p>
                  <p className="whitespace-pre-wrap text-sm">{nextText}</p>
                </div>
              )}
              {blockerText && (
                <div>
                  <p className="text-xs font-medium text-amber-700">مانع:</p>
                  <p className="whitespace-pre-wrap text-sm text-amber-800">{blockerText}</p>
                </div>
              )}
            </div>
            <AlertDialogFooter>
              <AlertDialogCancel>بازگشت</AlertDialogCancel>
              <AlertDialogAction onClick={submitLog} disabled={pending}>
                {pending ? "در حال انتشار..." : "تأیید و انتشار"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </CardContent>
    </Card>
  );
}
