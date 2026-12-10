"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { createConversation } from "@/lib/actions/conversations";
import { CONVERSATION_TYPE, FORM_SAVE_STATUS } from "@/lib/constants";
import type { ActionState } from "@/lib/actions/auth";
import { Button } from "@/components/ui/button";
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
import { JalaliDatePicker } from "@/components/app/jalali-date-picker";

export function ConversationCreateDialog({
  projectId,
  canManage = true,
  tasks = [],
}: {
  projectId: string;
  canManage?: boolean;
  tasks?: { id: string; title: string }[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<ActionState>({ ok: false });
  const [pending, setPending] = useState(false);
  const [type, setType] = useState<string>("QUESTION");
  const [taskId, setTaskId] = useState<string>("NONE");

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    setPending(true);
    const fd = new FormData(e.currentTarget);
    fd.set("type", type);
    fd.set("taskId", taskId === "NONE" ? "" : taskId);
    let res: Awaited<ReturnType<typeof createConversation>>;
    try {
      res = await createConversation(projectId, { ok: false }, fd);
    } catch {
      // خطای سرور/ذخیره‌سازی: فرم باز می‌ماند تا متن کاربر حفظ شود.
      setPending(false);
      setState({ ok: false, error: "ثبت موضوع ذخیره نشد؛ ذخیره‌سازی در دسترس نیست. لطفاً دوباره تلاش کنید." });
      return;
    }
    setPending(false);
    setState(res);
    if (res.ok) {
      toast.success(res.success || "موضوع ثبت شد.");
      setOpen(false);
      setType("QUESTION");
      setTaskId("NONE");
      router.refresh();
    }
  }

  const availableTypes = Object.entries(CONVERSATION_TYPE).filter(
    ([key]) => canManage || key !== "NEED_APPROVAL"
  );

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm">
          <Plus className="ml-1 h-4 w-4" />
          موضوع جدید
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <div className="flex items-center justify-between gap-2 pl-6">
            <DialogTitle>
              {canManage ? "موضوع جدید برای تیم و ناظران" : "ارسال سؤال یا نظر جدید"}
            </DialogTitle>
            <span className="text-xs text-muted-foreground">
              {pending
                ? FORM_SAVE_STATUS.SAVING
                : state.error
                  ? FORM_SAVE_STATUS.ERROR
                  : FORM_SAVE_STATUS.IDLE}
            </span>
          </div>
          <DialogDescription>
            {canManage
              ? "سؤال، نیاز به نظر یا درخواست تأیید را ثبت کنید تا نوبت پاسخ مشخص بماند."
              : "سؤال یا نظر خود را ثبت کنید تا توسعه‌دهنده پاسخ دهد."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          {state.error && (
            <Alert variant="destructive">
              <AlertDescription>{state.error}</AlertDescription>
            </Alert>
          )}
          <div className="space-y-2">
            <Label htmlFor="c-title">موضوع *</Label>
            <Input id="c-title" name="title" required minLength={3} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="c-type">نوع موضوع</Label>
              <Select name="type" value={type} onValueChange={setType}>
                <SelectTrigger id="c-type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {availableTypes.map(([key, v]) => (
                    <SelectItem key={key} value={key}>
                      {v.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {tasks.length > 0 && (
              <div className="space-y-2">
                <Label htmlFor="c-task">وظیفهٔ مرتبط (اختیاری)</Label>
                <Select value={taskId} onValueChange={setTaskId}>
                  <SelectTrigger id="c-task">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">هیچ‌کدام</SelectItem>
                    {tasks.map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="c-body">
              {type === "NEED_APPROVAL" ? "چه چیزی نیاز به تأیید دارد؟ *" : "توضیح *"}
            </Label>
            <Textarea id="c-body" name="body" rows={4} required minLength={3} />
          </div>

          {type === "NEED_APPROVAL" && (
            <>
              <div className="space-y-2">
                <Label htmlFor="c-reason">چرا تأیید لازم است؟</Label>
                <Input
                  id="c-reason"
                  name="approvalReason"
                  placeholder="مثلاً تأثیر بر ظاهر صفحه یا تغییر در مسیر کاربر"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="c-decision">ناظران یا مدیران دقیقاً چه تصمیمی باید بگیرند؟</Label>
                <Input
                  id="c-decision"
                  name="approvalDecisionNeeded"
                  placeholder="مثلاً تأیید رنگ و چیدمان نهایی فرم ورود"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="c-due">پاسخ مورد انتظار تا تاریخ (اختیاری)</Label>
                <JalaliDatePicker id="c-due" name="dueDate" />
              </div>
            </>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              انصراف
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "در حال ثبت..." : "ثبت موضوع"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
