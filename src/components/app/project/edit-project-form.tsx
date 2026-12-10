"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { updateProject } from "@/lib/actions/projects";
import {
  CANONICAL_PROJECT_STATUS_KEYS,
  PROJECT_COLORS,
  PROJECT_PHASE,
  PROJECT_PHASE_KEYS,
  PROJECT_STATUS,
} from "@/lib/constants";
import { formatDate, formatIsoDateInput } from "@/lib/format";
import type { ActionState } from "@/lib/actions/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { JalaliDatePicker } from "@/components/app/jalali-date-picker";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

export function EditProjectForm({
  project,
}: {
  project: {
    id: string;
    name: string;
    description: string;
    goal: string;
    clientName: string | null;
    clientEmail: string | null;
    startDate: Date | null;
    deadline: Date | null;
    status: string;
    phase?: string;
    color: string;
    repoUrl: string;
    riskNote: string;
  };
}) {
  const router = useRouter();
  const [state, setState] = useState<ActionState>({ ok: false });
  const [pending, setPending] = useState(false);
  const [color, setColor] = useState(project.color);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPending(true);
    const fd = new FormData(e.currentTarget);
    fd.set("color", color);
    const res = await updateProject(project.id, { ok: false }, fd);
    setPending(false);
    setState(res);
    if (res.ok) router.refresh();
  }

  const iso = (d: Date | null) => formatIsoDateInput(d);
  const initialStatus = project.status === "PLANNING" ? "ACTIVE" : project.status;
  const initialPhase = project.phase || "PLANNING";

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">اطلاعات پروژه</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          {state.error && (
            <Alert variant="destructive">
              <AlertDescription>{state.error}</AlertDescription>
            </Alert>
          )}
          {state.success && (
            <Alert>
              <AlertDescription>{state.success}</AlertDescription>
            </Alert>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="ep-name">نام پروژه *</Label>
              <Input id="ep-name" name="name" defaultValue={project.name} required minLength={2} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="ep-client-name">مسئول / هماهنگ‌کننده</Label>
              <Input id="ep-client-name" name="clientName" defaultValue={project.clientName ?? ""} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="ep-client-email">ایمیل هماهنگ‌کننده</Label>
              <Input
                id="ep-client-email"
                name="clientEmail"
                type="email"
                dir="ltr"
                defaultValue={project.clientEmail ?? ""}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="ep-start">تاریخ شروع</Label>
              <JalaliDatePicker id="ep-start" name="startDate" defaultValue={iso(project.startDate)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="ep-deadline">تاریخ تحویل</Label>
              <JalaliDatePicker id="ep-deadline" name="deadline" defaultValue={iso(project.deadline)} />
            </div>
            <div className="space-y-2">
              <Label>وضعیت پروژه</Label>
              <Select name="status" defaultValue={initialStatus}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CANONICAL_PROJECT_STATUS_KEYS.map((key) => (
                    <SelectItem key={key} value={key}>
                      {PROJECT_STATUS[key].label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>فاز پروژه</Label>
              <Select name="phase" defaultValue={initialPhase}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PROJECT_PHASE_KEYS.map((key) => (
                    <SelectItem key={key} value={key}>
                      {PROJECT_PHASE[key].label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label>رنگ شناسایی</Label>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {PROJECT_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColor(c)}
                    className={cn(
                      "h-7 w-7 rounded-full border-2 transition",
                      color === c ? "border-foreground" : "border-transparent"
                    )}
                    style={{ backgroundColor: c }}
                    aria-label={`رنگ ${c}`}
                  />
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="ep-desc">توضیح کوتاه</Label>
            <Textarea id="ep-desc" name="description" rows={2} defaultValue={project.description} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="ep-goal">هدف پروژه</Label>
            <Textarea id="ep-goal" name="goal" rows={3} defaultValue={project.goal} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="ep-risk">ریسک تأخیر یا مانع (اختیاری)</Label>
            <Textarea
              id="ep-risk"
              name="riskNote"
              rows={2}
              defaultValue={project.riskNote}
              placeholder="مثلاً: منتظر تأیید ناظر برای ادامهٔ بخش پرداخت"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="ep-repo">آدرس Repository</Label>
            <Input id="ep-repo" name="repoUrl" dir="ltr" defaultValue={project.repoUrl} />
          </div>

          <Button type="submit" disabled={pending}>
            {pending ? "در حال ذخیره..." : "ذخیرهٔ تغییرات"}
          </Button>
          <p className="text-xs text-muted-foreground">
            آخرین به‌روزرسانی: {formatDate(new Date())}
          </p>
        </form>
      </CardContent>
    </Card>
  );
}
