import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2, Clock } from "lucide-react";
import { db } from "@/lib/db";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { formatRetryAfterFa, rateLimit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/request";
import { CopyTextButton } from "@/components/app/copy-text-button";
import { ResetStatusForm } from "@/components/app/reset-status-form";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "پیگیری درخواست بازیابی" };

const STATUS_COPY: Record<string, { label: string; body: string; tone: "ok" | "warn" | "muted" }> = {
  PENDING: {
    label: "در انتظار بررسی",
    body: "درخواست شما ثبت شده و مدیر سامانه آن را بررسی می‌کند (معمولاً ظرف یک روز کاری).",
    tone: "warn",
  },
  PROCESSED: {
    label: "لینک تعیین رمز صادر شده",
    body: "لینک یک‌بارمصرف صادر شده است. اگر آن را دریافت نکرده‌اید، کد پیگیری را به مدیر سامانه اعلام کنید.",
    tone: "ok",
  },
  CLOSED: {
    label: "بسته‌شده",
    body: "این درخواست بسته شده است. برای پیگیری یا ثبت دوباره، کد را به مدیر سامانه اعلام کنید.",
    tone: "muted",
  },
};

export default async function ResetStatusPage({
  searchParams,
}: {
  searchParams: Promise<{ code?: string }>;
}) {
  const sp = await searchParams;
  const code = (sp.code ?? "").trim().toUpperCase();
  const validFormat = /^PR-(?:\d{6}|\d{8})$/.test(code);
  const hasLookup = code.length > 0;
  const ip = hasLookup ? await getClientIp() : "unknown";
  const lookupLimit = hasLookup
    ? await rateLimit(`reset-status:${ip}`, 12, 15 * 60 * 1000)
    : { ok: true, retryAfterSec: 0 };
  const isRateLimited = !lookupLimit.ok;

  const request =
    validFormat && !isRateLimited
      ? await db.passwordResetRequest.findUnique({
          where: { trackingCode: code },
          select: { status: true, createdAt: true, processedAt: true },
        })
      : null;

  const isInvalidAttempt = hasLookup && !isRateLimited && (!validFormat || !request);
  const invalidLimit = isInvalidAttempt
    ? await rateLimit(`reset-status-invalid:${ip}`, 5, 15 * 60 * 1000)
    : { ok: true, retryAfterSec: 0 };
  const tooManyInvalidAttempts = !invalidLimit.ok;

  const copy = request ? STATUS_COPY[request.status] : null;
  const isDone = request && (request.status === "PROCESSED" || request.status === "CLOSED");

  return (
    <Card>
      <CardHeader className="space-y-1.5">
        <h1 className="text-xl font-semibold leading-snug">پیگیری درخواست بازیابی</h1>
        <p className="text-sm leading-6 text-muted-foreground">
          کد پیگیری خود را وارد کنید تا وضعیت مرحله‌به‌مرحلهٔ درخواست را ببینید.
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        <ResetStatusForm initialCode={code} />

        {isRateLimited ? (
          <Alert variant="destructive">
            <AlertDescription>
              تعداد تلاش‌های پیگیری از این نشانی زیاد بوده؛ حدود{" "}
              {formatRetryAfterFa(lookupLimit.retryAfterSec)} بعد دوباره تلاش کنید.
            </AlertDescription>
          </Alert>
        ) : null}

        {tooManyInvalidAttempts ? (
          <Alert variant="destructive">
            <AlertDescription>
              تعداد تلاش‌های نامعتبر زیاد است؛ حدود{" "}
              {formatRetryAfterFa(invalidLimit.retryAfterSec)} دیگر دوباره تلاش کنید.
            </AlertDescription>
          </Alert>
        ) : null}

        {code && !validFormat && !tooManyInvalidAttempts ? (
          <Alert variant="destructive">
            <AlertDescription>
              کد پیگیری معتبر نیست؛ کدهای جدید ۸ رقمی هستند (مانند PR-12345678).
            </AlertDescription>
          </Alert>
        ) : null}

        {validFormat && !isRateLimited && !request && !tooManyInvalidAttempts ? (
          <Alert variant="destructive">
            <AlertDescription>کد پیگیری معتبر نیست یا منقضی شده است.</AlertDescription>
          </Alert>
        ) : null}

        {request && copy ? (
          <div className="space-y-4 rounded-xl border border-border/80 bg-muted/30 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span
                className={
                  copy.tone === "ok"
                    ? "rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-800"
                    : copy.tone === "warn"
                      ? "rounded-md border border-amber-200 bg-amber-50 px-2 py-1 text-xs font-medium text-amber-800"
                      : "rounded-md border border-border bg-card px-2 py-1 text-xs font-medium text-muted-foreground"
                }
              >
                {copy.label}
              </span>
              <span className="flex items-center gap-1">
                <span className="font-mono text-xs text-muted-foreground" dir="ltr">
                  {code}
                </span>
                <CopyTextButton text={code} label="کپی کد" iconOnly variant="ghost" />
              </span>
            </div>

            {/* نمودار مرحله‌ای وضعیت بدون افشای داده‌های حساس */}
            <ol className="grid grid-cols-3 gap-2 text-center text-xs" aria-label="مراحل بررسی درخواست">
              <li className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-2 font-medium text-emerald-900">
                <CheckCircle2 className="mx-auto mb-1 h-4 w-4 text-emerald-600" aria-hidden="true" />
                ثبت درخواست
              </li>
              <li
                className={cn(
                  "rounded-lg border p-2 font-medium",
                  isDone
                    ? "border-emerald-200 bg-emerald-50/70 text-emerald-900"
                    : "border-amber-200 bg-amber-50 text-amber-900"
                )}
              >
                {isDone ? (
                  <CheckCircle2 className="mx-auto mb-1 h-4 w-4 text-emerald-600" aria-hidden="true" />
                ) : (
                  <Clock className="mx-auto mb-1 h-4 w-4 text-amber-600" aria-hidden="true" />
                )}
                بررسی مدیر
              </li>
              <li
                className={cn(
                  "rounded-lg border p-2 font-medium",
                  isDone
                    ? request.status === "PROCESSED"
                      ? "border-emerald-200 bg-emerald-50/70 text-emerald-900"
                      : "border-border bg-card text-foreground"
                    : "border-border/60 bg-card/60 text-muted-foreground"
                )}
              >
                نتیجه نهایی
              </li>
            </ol>

            <p className="text-sm leading-7 text-muted-foreground">{copy.body}</p>
            <p className="text-xs text-muted-foreground">
              زمان ثبت: {new Date(request.createdAt).toLocaleString("fa-IR")}
              {request.processedAt
                ? ` · آخرین تغییر: ${new Date(request.processedAt).toLocaleString("fa-IR")}`
                : ""}
            </p>
          </div>
        ) : null}

        <div className="flex flex-wrap justify-center gap-4 text-sm">
          <Link
            href="/forgot-password"
            className="rounded text-primary underline decoration-primary/40 underline-offset-4 hover:decoration-primary"
          >
            ثبت درخواست جدید
          </Link>
          <Link
            href="/login"
            className="rounded text-primary underline decoration-primary/40 underline-offset-4 hover:decoration-primary"
          >
            بازگشت به صفحهٔ ورود
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}
