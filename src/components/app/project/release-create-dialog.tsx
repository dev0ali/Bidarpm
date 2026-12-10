"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { createRelease } from "@/lib/actions/releases";
import { generateReleaseNotesDraft } from "@/lib/actions/ai";
import type { ActionState } from "@/lib/actions/auth";
import { JalaliDatePicker } from "@/components/app/jalali-date-picker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Alert, AlertDescription } from "@/components/ui/alert";

export function ReleaseCreateDialog({ projectId }: { projectId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<ActionState>({ ok: false });
  const [pending, setPending] = useState(false);
  const [notes, setNotes] = useState("");
  const [clientSummary, setClientSummary] = useState("");
  const [targetDate, setTargetDate] = useState("");
  const [publishedAt, setPublishedAt] = useState("");
  const [status, setStatus] = useState<"DRAFT" | "READY">("DRAFT");
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState("");
  const [aiDraft, setAiDraft] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    setPending(true);
    const fd = new FormData(e.currentTarget);
    fd.set("notes", notes);
    fd.set("clientSummary", clientSummary);
    fd.set("targetDate", targetDate);
    fd.set("publishedAt", publishedAt);
    fd.set("status", status);
    const res = await createRelease(projectId, { ok: false }, fd);
    setPending(false);
    setState(res);
    if (res.ok) {
      toast.success(res.success || "پیش‌نویس نسخه ذخیره شد.");
      setNotes("");
      setClientSummary("");
      setTargetDate("");
      setPublishedAt("");
      setStatus("DRAFT");
      setAiDraft(null);
      setOpen(false);
      router.refresh();
    }
  }

  async function handleAi() {
    setAiLoading(true);
    setAiError("");
    const res = await generateReleaseNotesDraft(projectId);
    setAiLoading(false);
    if (!res.ok) {
      setAiError(res.error || "خطا");
      return;
    }
    setAiDraft(res.text || "");
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm">
          <Plus className="ml-1 h-4 w-4" />
          نسخهٔ جدید
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader className="pl-8">
          <DialogTitle>ثبت Release جدید</DialogTitle>
          <DialogDescription>
            می‌توانید وظایف پروژه را به این نسخه متصل کنید و پیشرفت نسخه را تا زمان انتشار دنبال کنید.
          </DialogDescription>
        </DialogHeader>
        <form id="release-form" onSubmit={handleSubmit} className="space-y-4">
          {state.error && (
            <Alert variant="destructive">
              <AlertDescription>{state.error}</AlertDescription>
            </Alert>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="rel-version">شمارهٔ نسخه / Tag *</Label>
              <Input id="rel-version" name="version" dir="ltr" placeholder="1.0.0" required />
            </div>
            <div className="space-y-2">
              <Label>وضعیت اولیه</Label>
              <Select value={status} onValueChange={(v) => setStatus(v as "DRAFT" | "READY")}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="DRAFT">برنامه‌ریزی‌شده (پیش‌نویس)</SelectItem>
                  <SelectItem value="READY">آماده انتشار</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>تاریخ هدف نسخه (اختیاری)</Label>
              <JalaliDatePicker value={targetDate} onChange={setTargetDate} />
            </div>
            <div className="space-y-2">
              <Label>تاریخ انتشار (اختیاری)</Label>
              <JalaliDatePicker value={publishedAt} onChange={setPublishedAt} />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="rel-title">عنوان نسخه (اختیاری)</Label>
            <Input id="rel-title" name="title" placeholder="مثلاً بهبود داشبورد و تقویم شمسی" />
          </div>

          <div className="space-y-2">
            <Label htmlFor="rel-client-summary">خلاصه قابل فهم برای تیم و ناظران (اختیاری)</Label>
            <Textarea
              id="rel-client-summary"
              rows={2}
              value={clientSummary}
              onChange={(e) => setClientSummary(e.target.value)}
              placeholder="توضیح غیرفنی و کوتاه از دستاوردهای این نسخه..."
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="rel-url">لینک نسخه (اختیاری)</Label>
            <Input id="rel-url" name="url" dir="ltr" placeholder="https://github.com/user/repo/releases/tag/v1.0.0" />
          </div>

          {aiDraft !== null && (
            <div className="space-y-2 rounded-lg border border-primary/30 bg-primary/5 p-3">
              <Label htmlFor="rel-ai-draft" className="text-xs font-medium">
                پیش‌نویس پیشنهادی AI (قابل ویرایش):
              </Label>
              <Textarea
                id="rel-ai-draft"
                value={aiDraft}
                onChange={(e) => setAiDraft(e.target.value)}
                rows={4}
                className="bg-white text-sm"
              />
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    if (!clientSummary.trim()) setClientSummary(aiDraft);
                    setNotes(aiDraft);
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
                    setNotes((prev) => (prev.trim() ? `${prev.trim()}\n\n${aiDraft}` : aiDraft));
                    setAiDraft(null);
                  }}
                >
                  افزودن به متن
                </Button>
                <Button type="button" size="sm" variant="ghost" onClick={() => setAiDraft(null)}>
                  لغو
                </Button>
              </div>
            </div>
          )}

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="rel-notes">یادداشت‌های نسخه و اصلاحات</Label>
              <Button type="button" variant="ghost" size="sm" onClick={handleAi} disabled={aiLoading}>
                <Sparkles className="ml-1 h-3.5 w-3.5" />
                {aiLoading ? "..." : "پیش‌نویس با AI"}
              </Button>
            </div>
            <Textarea
              id="rel-notes"
              name="notes"
              rows={4}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
            {aiError && <p className="text-xs text-rose-600">{aiError}</p>}
          </div>

          <div className="space-y-2">
            <Label htmlFor="rel-issues">مشکلات شناخته‌شده (اختیاری)</Label>
            <Textarea id="rel-issues" name="knownIssues" rows={2} />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              انصراف
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "در حال ذخیره..." : "ذخیره نسخه"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
