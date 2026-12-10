"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Sparkles, PencilLine } from "lucide-react";
import { toast } from "sonner";
import { generateCommitSummary } from "@/lib/actions/ai";
import { saveCommitClientUpdate } from "@/lib/actions/github";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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

export function CommitSummaryButton({
  projectId,
  commitId,
  commitMessage,
  initialSummary = "",
  initialPublished = false,
  initialTaskId = null,
  tasks = [],
}: {
  projectId: string;
  commitId: string;
  commitMessage: string;
  initialSummary?: string;
  initialPublished?: boolean;
  initialTaskId?: string | null;
  tasks?: { id: string; title: string }[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [summary, setSummary] = useState(initialSummary);
  const [published, setPublished] = useState(initialPublished);
  const [taskId, setTaskId] = useState(initialTaskId || "NONE");
  const [loadingAi, setLoadingAi] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function handleGenerateAi() {
    setLoadingAi(true);
    setError("");
    const res = await generateCommitSummary(projectId, commitId);
    setLoadingAi(false);
    if (res.ok && res.text) {
      setSummary(res.text);
      toast.info("پیش‌نویس خلاصه تولید شد؛ قبل از انتشار بررسی و ویرایش کنید.");
    } else {
      setError(res.error || "تولید خلاصه با هوش مصنوعی ناموفق بود.");
    }
  }

  async function handleSave() {
    if (saving) return;
    setSaving(true);
    setError("");
    const res = await saveCommitClientUpdate(projectId, commitId, {
      clientSummary: summary,
      summaryPublished: published,
      linkedTaskId: taskId === "NONE" ? null : taskId,
    });
    setSaving(false);
    if (res.ok) {
      toast.success(res.message);
      setOpen(false);
      router.refresh();
    } else {
      setError(res.message);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm">
          <PencilLine className="ml-1 h-3.5 w-3.5" />
          {initialPublished
            ? "خلاصهٔ منتشرشده"
            : initialSummary
              ? "ویرایش خلاصه"
              : "خلاصه و اتصال"}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>خلاصهٔ ساده برای تیم و ناظران و اتصال به وظیفه</DialogTitle>
          <DialogDescription>
            این متن پس از تأیید و انتخاب «انتشار» در نمای عمومی پروژه نمایش داده می‌شود. Diff خام
            در نمای ناظران غیرداخلی نمایش داده نمی‌شود.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <p className="rounded bg-muted px-3 py-2 text-xs text-muted-foreground">
            پیام اصلی Commit: {commitMessage.split("\n")[0]}
          </p>

          {error && <p className="rounded bg-rose-50 p-2 text-xs text-rose-700">{error}</p>}

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor={`cs-${commitId}`}>خلاصهٔ قابل فهم برای ناظران و مدیران</Label>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleGenerateAi}
                disabled={loadingAi}
              >
                <Sparkles className="ml-1 h-3.5 w-3.5" />
                {loadingAi ? "در حال تولید..." : "تولید پیش‌نویس با AI"}
              </Button>
            </div>
            <Textarea
              id={`cs-${commitId}`}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              rows={4}
              placeholder="توضیح ساده بدون اصطلاح فنی پیچیده..."
            />
          </div>

          <div className="space-y-2">
            <Label>اتصال به وظیفه (اختیاری)</Label>
            <Select value={taskId} onValueChange={setTaskId}>
              <SelectTrigger>
                <SelectValue placeholder="انتخاب وظیفه" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="NONE">بدون اتصال به وظیفه</SelectItem>
                {tasks.map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-center gap-2">
            <Checkbox
              id={`pub-${commitId}`}
              checked={published}
              onCheckedChange={(v) => setPublished(Boolean(v))}
            />
            <Label htmlFor={`pub-${commitId}`} className="text-sm font-normal">
              انتشار این خلاصه در نمای نظارت
            </Label>
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => setOpen(false)}>
            لغو
          </Button>
          <Button type="button" size="sm" onClick={handleSave} disabled={saving}>
            {saving ? "در حال ذخیره..." : "ذخیره"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
