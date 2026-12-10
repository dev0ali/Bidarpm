"use client";

// BDR-169-37 (v1.6.9): «پیام به مسئول پروژه» — شروع گفت‌وگوی رسمی با مدیر پروژه.
// از اکشن موجود createConversation استفاده می‌کند (بدون تغییر مجوزها).

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createConversation } from "@/lib/actions/conversations";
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

export function ClientNewMessageForm({
  projects,
  defaultProjectId,
}: {
  projects: { id: string; name: string }[];
  defaultProjectId?: string;
}) {
  const router = useRouter();
  const [projectId, setProjectId] = useState(
    defaultProjectId && projects.some((p) => p.id === defaultProjectId)
      ? defaultProjectId
      : (projects[0]?.id ?? "")
  );
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  if (projects.length === 0) {
    return (
      <p className="rounded-md border border-dashed border-border p-4 text-sm text-muted-foreground">
        برای ارسال پیام باید ابتدا عضو یک پروژه باشید.
      </p>
    );
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    setError("");
    setSuccess("");
    if (title.trim().length < 3) {
      setError("موضوع پیام را وارد کنید (حداقل ۳ نویسه).");
      return;
    }
    if (body.trim().length < 3) {
      setError("متن پیام را بنویسید (حداقل ۳ نویسه).");
      return;
    }
    setPending(true);
    const formData = new FormData();
    formData.set("title", title.trim());
    formData.set("body", body.trim());
    formData.set("type", "QUESTION");
    const result = await createConversation(projectId, { ok: false }, formData);
    setPending(false);
    if (!result.ok) {
      setError(result.error ?? "ارسال پیام انجام نشد؛ دوباره تلاش کنید.");
      return;
    }
    setSuccess("پیام شما ارسال شد و مدیر پروژه آن را بررسی می‌کند.");
    setTitle("");
    setBody("");
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      {projects.length > 1 && (
        <div className="space-y-1.5">
          <Label htmlFor="client-msg-project">پروژه</Label>
          <Select value={projectId} onValueChange={setProjectId}>
            <SelectTrigger id="client-msg-project">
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
      )}
      <div className="space-y-1.5">
        <Label htmlFor="client-msg-title">موضوع پیام</Label>
        <Input
          id="client-msg-title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
          minLength={3}
          placeholder="مثلاً سؤال دربارهٔ زمان تحویل"
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="client-msg-body">متن پیام</Label>
        <Textarea
          id="client-msg-body"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={3}
          placeholder="پیام خود را برای مدیر پروژه بنویسید."
        />
      </div>
      {error ? <p className="text-sm text-rose-600">{error}</p> : null}
      {success ? <p className="text-sm text-emerald-600">{success}</p> : null}
      <Button type="submit" size="sm" disabled={pending || !projectId}>
        {/* BDR-169-33: محافظت ارسال دوباره */}
        {pending ? "در حال ارسال…" : "ارسال پیام"}
      </Button>
    </form>
  );
}
