"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { markNotificationRead } from "@/lib/actions/notifications";

export function MarkReadButton({ id }: { id: string }) {
  const [pending, setPending] = useState(false);

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      disabled={pending}
      onClick={async () => {
        setPending(true);
        try {
          await markNotificationRead(id);
          toast.success("اعلان خوانده‌شده علامت خورد.");
        } catch {
          toast.error("ثبت «خوانده‌شده» انجام نشد؛ چند لحظه بعد دوباره تلاش کنید.", {
            duration: Infinity,
          });
        } finally {
          setPending(false);
        }
      }}
    >
      <Check className="ml-1 h-3.5 w-3.5" />
      {pending ? "در حال ثبت..." : "خواندم"}
    </Button>
  );
}
