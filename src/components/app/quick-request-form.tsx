"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createIdea } from "@/lib/actions/ideas";
import { createConversation } from "@/lib/actions/conversations";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

/**
 * «درخواست جدید» — مسیر واحد ثبت درخواست کارفرما (BDR-13).
 * BDR-169-37 (v1.6.9): واژگان سادهٔ کارفرما؛ محافظت ارسال دوباره و پیام تأیید یکدست.
 * سه گزینهٔ ساده: مشکل، تغییر، سؤال؛ به‌علاوهٔ «پیشنهاد آینده» با توضیح چرخهٔ جدا.
 * سؤال به گفت‌وگوی رسمی می‌رود (بدون نیاز به دانستن مدل داخلی) و پاسخ را در «پیام‌ها» می‌بینید.
 */
const REQUEST_KINDS = [
  {
    value: "BUG",
    label: "مشکلی دارم",
    hint: "چیزی درست کار نمی‌کند یا خروجی مورد انتظار نیست.",
  },
  {
    value: "CHANGE",
    label: "تغییری می‌خواهم",
    hint: "رفتار یا خروجی فعلی باید تغییر یا بهبود یابد.",
  },
  {
    value: "QUESTION",
    label: "سؤالی دارم",
    hint: "پاسخ یا توضیح می‌خواهم؛ پاسخ مدیر پروژه در بخش «پیام‌ها» نمایش داده می‌شود.",
  },
  {
    value: "FEATURE",
    label: "پیشنهاد برای آینده",
    hint: "ایدهٔ بلندمدت است، نه درخواست تغییر همین پروژه؛ در صف بررسی پیشنهادها می‌رود.",
  },
] as const;

export function QuickRequestForm({
  projects,
}: {
  projects: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [projectId, setProjectId] = useState(projects[0]?.id ?? "");
  const [kind, setKind] = useState<(typeof REQUEST_KINDS)[number]["value"]>("BUG");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  if (projects.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">
        برای ثبت درخواست باید ابتدا عضو یک پروژه باشید.
      </p>
    );
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setSuccess("");
    if (!projectId) {
      setError("ابتدا پروژه را انتخاب کنید.");
      return;
    }
    if (title.trim().length < 3) {
      setError("عنوان درخواست را وارد کنید (حداقل ۳ نویسه).");
      return;
    }
    if (body.trim().length < 3) {
      setError("توضیح درخواست را بنویسید (حداقل ۳ نویسه).");
      return;
    }
    setPending(true);
    const formData = new FormData();
    formData.set("title", title.trim());
    formData.set("body", body.trim());
    let result: { ok: boolean; error?: string; success?: string };
    if (kind === "QUESTION") {
      formData.set("type", "QUESTION");
      result = await createConversation(projectId, { ok: false }, formData);
    } else {
      formData.set("requestType", kind);
      result = await createIdea(projectId, { ok: false }, formData);
    }
    setPending(false);
    if (!result.ok) {
      setError(result.error ?? "ثبت درخواست انجام نشد؛ دوباره تلاش کنید.");
      return;
    }
    setSuccess(
      // BDR-169-37: پیام تأیید یکدست و بدون کد/شناسهٔ داخلی
      "درخواست شما ثبت شد. مدیر پروژه آن را بررسی می‌کند و نتیجه را همین‌جا می‌بینید."
    );
    setTitle("");
    setBody("");
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3 rounded-2xl border border-border/70 bg-card p-4">
      <div className="grid gap-3 md:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="quick-project">پروژه</Label>
          <Select value={projectId} onValueChange={setProjectId}>
            <SelectTrigger id="quick-project">
              <SelectValue placeholder="پروژه را انتخاب کنید" />
            </SelectTrigger>
            <SelectContent>
              {projects.map((project) => (
                <SelectItem key={project.id} value={project.id}>
                  {project.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label>موضوع درخواست</Label>
          <input type="hidden" name="requestType" value={kind} />
          <div className="grid grid-cols-2 gap-1.5">
            {REQUEST_KINDS.map((k) => (
              <button
                key={k.value}
                type="button"
                aria-pressed={kind === k.value}
                onClick={() => setKind(k.value)}
                className={cn(
                  "rounded-lg border px-2.5 py-2 text-right text-xs font-medium transition-colors",
                  kind === k.value
                    ? "border-primary bg-brand-soft text-primary"
                    : "hover:bg-muted/60"
                )}
              >
                {k.label}
              </button>
            ))}
          </div>
          <p className="text-xs leading-5 text-muted-foreground">
            {REQUEST_KINDS.find((k) => k.value === kind)?.hint}
          </p>
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="quick-title">عنوان درخواست</Label>
        <Input
          id="quick-title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
          minLength={3}
          placeholder="مثلاً افزودن گزارش ماهانه فروش"
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="quick-body">توضیح</Label>
        <Textarea
          id="quick-body"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={3}
          placeholder="چه چیزی نیاز است و چرا؟"
        />
      </div>
      {error ? <p className="text-sm text-rose-600">{error}</p> : null}
      {success ? <p className="text-sm text-emerald-600">{success}</p> : null}
      <div className="flex items-center gap-2">
        <Button type="submit" size="sm" disabled={pending || !projectId}>
          {/* BDR-169-37/BDR-169-33: محافظت ارسال دوباره */}
          {pending ? "در حال ارسال…" : "ثبت درخواست"}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => router.refresh()}
        >
          به‌روزرسانی فهرست
        </Button>
      </div>
    </form>
  );
}
