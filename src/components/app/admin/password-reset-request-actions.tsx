"use client";

// BDR-169-22 (v1.6.9) — اقدام‌های هر درخواست بازیابی رمز: «صدور لینک» که لینک
// یک‌بارمصرف را فقط یک‌بار همراه انقضای ۶۰ دقیقه‌ای نشان می‌دهد و «رد درخواست»
// که بدون دلیل الزامی قابل ثبت نیست (علاوه بر کلاینت، در سرور هم بررسی می‌شود).

import { useState } from "react";
import { CheckCircle2, Copy, KeyRound, XCircle } from "lucide-react";
import { toast } from "sonner";
import {
  closePasswordResetRequest,
  issueResetLinkForRequest,
} from "@/lib/actions/password-reset-requests";
import { ADMIN_MESSAGES } from "@/lib/constants";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export function PasswordResetRequestActions({
  requestId,
  status,
}: {
  requestId: string;
  status: string;
}) {
  const [pending, setPending] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const [rejectError, setRejectError] = useState("");
  const [result, setResult] = useState<{
    link: string;
    expiresAt: string;
    email: string;
  } | null>(null);
  // پس از نمایش و پنهان‌شدن، لینک دیگر نمایش داده نمی‌شود.
  const [hasIssued, setHasIssued] = useState(false);

  async function handleIssue() {
    setPending(true);
    try {
      const res = await issueResetLinkForRequest(requestId);
      if (!res.ok || !res.link) {
        toast.error(res.error ?? "صدور لینک ناموفق بود.", { duration: Infinity });
        return;
      }
      setResult({
        link: res.link,
        expiresAt: res.expiresAt ?? "",
        email: res.email ?? "",
      });
      setHasIssued(true);
      toast.success("لینک یک‌بارمصرف صادر شد.");
    } catch {
      toast.error("صدور لینک ناموفق بود.", { duration: Infinity });
    } finally {
      setPending(false);
    }
  }

  async function handleReject(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const reason = rejectReason.trim();
    if (!reason) {
      setRejectError(ADMIN_MESSAGES.rejectReasonRequired);
      return;
    }
    setPending(true);
    setRejectError("");
    try {
      const res = await closePasswordResetRequest(requestId, reason);
      if (!res.ok) {
        setRejectError(res.error ?? "رد درخواست ناموفق بود.");
        return;
      }
      toast.success("درخواست رد شد.");
      setRejectOpen(false);
      setRejectReason("");
    } catch {
      setRejectError("رد درخواست ناموفق بود.");
    } finally {
      setPending(false);
    }
  }

  async function handleCopy() {
    if (!result?.link) return;
    try {
      await navigator.clipboard.writeText(result.link);
      toast.success("لینک کپی شد.");
    } catch {
      toast.error("کپی خودکار ممکن نبود؛ لینک را دستی انتخاب و کپی کنید.", { duration: Infinity });
    }
  }

  // نمایش تک‌بارهٔ لینک صادرشده — دقیقاً کنار زمان انقضای ۶۰ دقیقه‌ای.
  if (result) {
    return (
      <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3">
        <p className="text-xs font-semibold text-emerald-800">
          لینک یک‌بارمصرف برای {result.email} صادر شد.
        </p>
        <p className="break-all rounded-lg bg-white p-2 text-xs" dir="ltr">
          {result.link}
        </p>
        <p className="text-xs leading-6 text-emerald-800">
          اعتبار ۶۰ دقیقه — تا{" "}
          {result.expiresAt
            ? new Date(result.expiresAt).toLocaleString("fa-IR")
            : "—"}
          . این لینک فقط یک‌بار و همین‌جا نشان داده می‌شود؛ آن را از مسیری امن به
          کاربر برسانید.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={handleCopy}>
            <Copy className="ml-1 h-3.5 w-3.5" />
            کپی لینک
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setResult(null)}>
            پنهان‌کردن لینک
          </Button>
        </div>
      </div>
    );
  }

  if (status !== "PENDING") return null;

  // لینک قبلاً صادر و پنهان شده است؛ نمایش دوباره ممکن نیست.
  if (hasIssued) {
    return (
      <p className="text-xs leading-6 text-muted-foreground">
        لینک یک‌بارمصرف صادر شد و دیگر نمایش داده نمی‌شود.
      </p>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={handleIssue} disabled={pending}>
          <KeyRound className="ml-1 h-3.5 w-3.5" />
          صدور لینک
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            setRejectError("");
            setRejectOpen(true);
          }}
          disabled={pending}
        >
          <XCircle className="ml-1 h-3.5 w-3.5" />
          رد درخواست
        </Button>
      </div>

      <Dialog open={rejectOpen} onOpenChange={setRejectOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>رد درخواست بازیابی رمز</DialogTitle>
            <DialogDescription className="text-sm leading-6">
              دلیل رد برای این درخواست ثبت می‌شود و الزامی است.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleReject} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor={`reject-reason-${requestId}`}>دلیل رد</Label>
              <Textarea
                id={`reject-reason-${requestId}`}
                value={rejectReason}
                onChange={(e) => {
                  setRejectReason(e.target.value);
                  if (e.target.value.trim()) setRejectError("");
                }}
                placeholder="مثلاً: هویت درخواست‌کننده تأیید نشد؛ از راه پشتیبانی تماس بگیرید."
                maxLength={500}
                aria-invalid={!!rejectError}
              />
              {rejectError ? (
                <p role="alert" className="text-xs text-destructive">
                  {rejectError}
                </p>
              ) : null}
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="ghost"
                onClick={() => setRejectOpen(false)}
                disabled={pending}
              >
                انصراف
              </Button>
              <Button
                type="submit"
                variant="destructive"
                disabled={pending || !rejectReason.trim()}
              >
                {pending ? "در حال ثبت…" : "ثبت رد درخواست"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function PasswordResetStatusBadge({ status }: { status: string }) {
  const map: Record<string, { label: string; className: string; Icon: typeof CheckCircle2 }> = {
    PENDING: {
      label: "در انتظار بررسی",
      className: "border-amber-200 bg-amber-50 text-amber-800",
      Icon: KeyRound,
    },
    PROCESSED: {
      label: "لینک صادر شده",
      className: "border-emerald-200 bg-emerald-50 text-emerald-800",
      Icon: CheckCircle2,
    },
    CLOSED: {
      label: "بسته‌شده",
      className: "border-border bg-muted text-muted-foreground",
      Icon: XCircle,
    },
  };
  const item = map[status] ?? {
    label: status,
    className: "border-border bg-muted text-muted-foreground",
    Icon: XCircle,
  };
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium ${item.className}`}
    >
      <item.Icon className="h-3 w-3" />
      {item.label}
    </span>
  );
}
