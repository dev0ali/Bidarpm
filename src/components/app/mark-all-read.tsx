"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { CheckCheck } from "lucide-react";
import {
  markAllNotificationsRead,
  undoMarkAllNotificationsRead,
} from "@/lib/actions/notifications";
import { faNum } from "@/lib/format";

/** BDR-169-33: «خواندن همه» با دکمهٔ «بازگردانی» — وضعیت خوانده‌نشدهٔ موارد قبلی برمی‌گردد. */
export function MarkAllReadButton({ disabled }: { disabled?: boolean }) {
  const [pending, setPending] = useState(false);

  return (
    <Button
      variant="outline"
      size="sm"
      disabled={disabled || pending}
      onClick={async () => {
        setPending(true);
        try {
          const ids = await markAllNotificationsRead();
          toast.success(`همهٔ اعلان‌ها خوانده‌شده علامت خوردند (${faNum(ids.length)} مورد).`, {
            action: {
              label: "بازگردانی",
              onClick: async () => {
                try {
                  await undoMarkAllNotificationsRead(ids);
                  toast.success("وضعیت خوانده‌نشدهٔ اعلان‌ها برگشت.");
                } catch {
                  // خطای بازگردانی
                }
              },
            },
          });
        } catch {
          toast.error("علامت‌گذاری اعلان‌ها انجام نشد؛ چند لحظه بعد دوباره تلاش کنید.", {
            duration: Infinity,
          });
        } finally {
          setPending(false);
        }
      }}
    >
      <CheckCheck className="ml-1 h-4 w-4" />
      {pending ? "در حال ثبت..." : "خواندن همه"}
    </Button>
  );
}
