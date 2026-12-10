"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { addEvent } from "@/lib/actions/events";
import type { ActionState } from "@/lib/actions/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { todayIsoDate } from "@/lib/format";
import { JalaliDatePicker } from "@/components/app/jalali-date-picker";

export function AddEventDialog({ projectId }: { projectId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<ActionState>({ ok: false });
  const [pending, setPending] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPending(true);
    const res = await addEvent(projectId, { ok: false }, new FormData(e.currentTarget));
    setPending(false);
    setState(res);
    if (res.ok) {
      setOpen(false);
      router.refresh();
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm">
          <Plus className="ml-1 h-4 w-4" />
          رویداد جدید
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>ثبت رویداد مهم</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          {state.error && (
            <Alert variant="destructive">
              <AlertDescription>{state.error}</AlertDescription>
            </Alert>
          )}
          <div className="space-y-2">
            <Label htmlFor="event-title">عنوان *</Label>
            <Input id="event-title" name="title" required minLength={2} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="event-date">تاریخ *</Label>
            <JalaliDatePicker
              id="event-date"
              name="eventDate"
              defaultValue={todayIsoDate()}
              allowClear={false}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="event-time">ساعت (اختیاری)</Label>
            <Input
              id="event-time"
              name="eventTime"
              type="time"
              dir="ltr"
              placeholder="10:30"
            />
            <p className="text-xs leading-5 text-muted-foreground">
              فقط برای جلسه‌ها و رویدادهای زمان‌دار پر کنید؛ خالی بگذارید تا رویداد تمام‌روز
              ثبت شود. زمان‌ها بر اساس منطقهٔ زمانی تهران هستند.
            </p>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              انصراف
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "در حال ثبت..." : "ثبت رویداد"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
