"use client";

import { useState } from "react";
import { Archive } from "lucide-react";
import { toast } from "sonner";
import { closeStalePasswordResetRequests } from "@/lib/actions/password-reset-requests";
import { Button } from "@/components/ui/button";
import { faNum } from "@/lib/format";

export function CloseStaleResetsButton({ staleCount }: { staleCount: number }) {
  const [pending, setPending] = useState(false);

  if (staleCount <= 0) return null;

  async function handleClose() {
    setPending(true);
    try {
      const res = await closeStalePasswordResetRequests(14);
      if (!res.ok) {
        toast.error(res.error ?? "بستن درخواست‌های قدیمی ناموفق بود.", { duration: Infinity });
        return;
      }
      toast.success(`${faNum(res.closed ?? 0)} درخواست قدیمی‌تر از ۱۴ روز بسته شد.`);
    } catch {
      toast.error("بستن درخواست‌های قدیمی ناموفق بود.", { duration: Infinity });
    } finally {
      setPending(false);
    }
  }

  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      disabled={pending}
      onClick={handleClose}
      className="h-8 gap-1.5 text-xs"
    >
      <Archive className="h-3.5 w-3.5" aria-hidden="true" />
      {pending
        ? "در حال بستن..."
        : `بستن درخواست‌های قدیمی (${faNum(staleCount)})`}
    </Button>
  );
}
