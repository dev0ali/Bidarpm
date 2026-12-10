"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { resumeProject, suspendProject } from "@/lib/actions/reviews";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

export function ResumeProjectButton({ projectId }: { projectId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [pending, setPending] = useState(false);

  async function handleResume() {
    setPending(true);
    const result = await resumeProject(projectId, note);
    setPending(false);
    if (!result.ok) {
      toast.error(result.error ?? "ازسرگیری ناموفق بود.", { duration: Infinity });
      return;
    }
    toast.success("پروژه از تعلیق خارج شد.");
    setOpen(false);
    setNote("");
    router.refresh();
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" className="mt-2">
          ازسرگیری پروژه
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>ازسرگیری پروژه</DialogTitle>
        </DialogHeader>
        <Textarea
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder="توضیح ازسرگیری را ثبت کنید..."
          rows={3}
        />
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            انصراف
          </Button>
          <Button onClick={handleResume} disabled={pending || note.trim().length < 3}>
            {pending ? "در حال ثبت..." : "ازسرگیری"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function SuspendProjectButton({ projectId }: { projectId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState(false);

  async function handleSuspend() {
    setPending(true);
    const result = await suspendProject(projectId, reason);
    setPending(false);
    if (!result.ok) {
      toast.error(result.error ?? "تعلیق ناموفق بود.", { duration: Infinity });
      return;
    }
    toast.success("پروژه تعلیق شد.");
    setOpen(false);
    setReason("");
    router.refresh();
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          تعلیق پروژه
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>تعلیق پروژه</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 text-xs leading-6">
          <div className="rounded-lg border border-rose-200 bg-rose-50/60 p-3">
            <p className="font-semibold text-rose-700">با تعلیق قفل می‌شود:</p>
            <ul className="mt-1 list-inside list-disc space-y-0.5 text-rose-800/90">
              <li>ساخت و ویرایش وظیفه و تغییر وضعیت آن‌ها</li>
              <li>ارسال برای بازبینی و ثبت تصمیم ناظر</li>
              <li>ویرایش اسناد و ساخت یا ویرایش نقطهٔ عطف</li>
            </ul>
          </div>
          <div className="rounded-lg border bg-muted/40 p-3">
            <p className="font-semibold text-foreground">ادامه دارد:</p>
            <ul className="mt-1 list-inside list-disc space-y-0.5 text-muted-foreground">
              <li>مشاهدهٔ پروژه و تمام داده‌ها برای اعضای مجاز</li>
              <li>گفت‌وگوها، درخواست‌ها، فایل‌ها و اعلان‌های موجود</li>
              <li>یادآورهای قبلی و گزارش‌ها (بدون تغییر جدید اجرایی)</li>
            </ul>
          </div>
          <p className="text-muted-foreground">
            بازگردانی در هر زمان با دکمهٔ «ازسرگیری پروژه» و ثبت دلیل ممکن است؛ دلیل تعلیق اجباری
            است و در تاریخچه ثبت می‌شود.
          </p>
        </div>
        <Textarea
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          placeholder="دلیل تعلیق..."
          rows={3}
        />
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            انصراف
          </Button>
          <Button onClick={handleSuspend} disabled={pending || reason.trim().length < 5}>
            {pending ? "در حال ثبت..." : "تعلیق"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
