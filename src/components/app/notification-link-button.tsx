"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Bell } from "lucide-react";
import { toast } from "sonner";
import { markNotificationRead } from "@/lib/actions/notifications";
import { Button } from "@/components/ui/button";

export function NotificationLinkButton({
  id,
  href,
  isRead,
}: {
  id: string;
  href: string;
  isRead: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function handleClick() {
    startTransition(async () => {
      // علامت‌گذاری به‌عنوان خوانده‌شده هرگز نباید مانع باز شدن مورد شود:
      // حتی اگر ثبت «خوانده‌شده» با خطا مواجه شد، کاربر به مقصد هدایت می‌شود.
      if (!isRead) {
        try {
          await markNotificationRead(id);
        } catch {
          toast.warning("باز می‌شود؛ اما ثبت «خوانده‌شده» فعلاً انجام نشد.");
        }
      }
      router.push(href);
    });
  }

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={pending}
      onClick={handleClick}
    >
      <Bell className="ml-1 h-3.5 w-3.5" />
      {pending ? "در حال باز کردن..." : "مشاهده"}
    </Button>
  );
}
