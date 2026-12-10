"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  requestPasswordReset,
  type ResetRequestState,
} from "@/lib/actions/password-reset-requests";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  firstErrorKey,
  validateResetRequestFields,
  type AuthFieldErrors,
} from "@/lib/auth-validation";
import { networkErrorMessage, withTimeout } from "@/lib/client-network";
import { CopyTextButton } from "@/components/app/copy-text-button";

export function ForgotPasswordForm() {
  const [pending, setPending] = useState(false);
  const [state, setState] = useState<ResetRequestState>({ ok: false });
  const [networkError, setNetworkError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<AuthFieldErrors>({});
  const [email, setEmail] = useState("");

  useEffect(() => {
    const first = firstErrorKey(fieldErrors);
    if (first) document.getElementById(`reset-${first}`)?.focus();
  }, [fieldErrors]);

  function applyServerFieldErrors(result: ResetRequestState) {
    if (!result.fieldErrors) return;
    const mapped: AuthFieldErrors = {};
    for (const [key, messages] of Object.entries(result.fieldErrors)) {
      const first = messages?.[0];
      if (first) mapped[key] = first;
    }
    if (Object.keys(mapped).length > 0) setFieldErrors(mapped);
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    // BDR-169-38 §4: فیلد «توضیح کوتاه» از فرم عمومی حذف شد؛ ستون DB و اکشن سرور
    // دست‌نخورده ماندند (مهاجرت نمی‌خواهیم) و یادداشت در پنل مدیریت نوشته می‌شود.
    const validated = validateResetRequestFields({ email, note: "" });
    setFieldErrors(validated);
    if (Object.keys(validated).length > 0) return;

    setPending(true);
    setNetworkError("");
    try {
      const formData = new FormData();
      formData.set("email", email);
      formData.set("note", "");
      const res = await withTimeout(
        () => requestPasswordReset({ ok: false }, formData),
        15000
      );
      if (res.ok) {
        setState(res);
        return;
      }
      applyServerFieldErrors(res);
      setNetworkError(res.error ?? "");
    } catch (err) {
      // قطع ارتباط: ایمیل و توضیح حفظ می‌شوند و کاربر می‌تواند دوباره تلاش کند.
      setNetworkError(networkErrorMessage(err));
    } finally {
      setPending(false);
    }
  }

  if (state.ok) {
    return (
      <Alert id="reset-request-form" className="scroll-mt-24">
        <AlertDescription className="leading-7">
          {state.success}
          {state.trackingCode ? (
            <span className="mt-2 flex flex-wrap items-center gap-2">
              <span className="font-mono text-sm tracking-wide" dir="ltr">
                {state.trackingCode}
              </span>
              <CopyTextButton text={state.trackingCode} label="کپی کد" iconOnly />
            </span>
          ) : null}
          <span className="mt-2 block">
            کد پیگیری را نزد خود نگه دارید. برای دیدن وضعیت درخواست، از{" "}
            <Link
              href={`/reset-status?code=${encodeURIComponent(state.trackingCode ?? "")}`}
              className="rounded text-primary underline decoration-primary/40 underline-offset-4 hover:decoration-primary"
            >
              صفحهٔ پیگیری درخواست
            </Link>{" "}
            استفاده کنید یا این کد را به مدیر سامانه سازمان خود اعلام کنید.
          </span>
        </AlertDescription>
      </Alert>
    );
  }

  return (
    <form
      id="reset-request-form"
      onSubmit={handleSubmit}
      noValidate
      className="scroll-mt-24 space-y-4"
    >
      {networkError && (
        <Alert variant="destructive">
          <AlertDescription>{networkError}</AlertDescription>
        </Alert>
      )}
      <div className="space-y-2">
        <Label htmlFor="reset-email">ایمیل حساب کاربری</Label>
        <Input
          id="reset-email"
          name="email"
          type="email"
          dir="ltr"
          autoComplete="email"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (fieldErrors.email) setFieldErrors((prev) => ({ ...prev, email: "" }));
          }}
          required
          aria-invalid={Boolean(fieldErrors.email)}
          aria-describedby={fieldErrors.email ? "reset-email-error" : undefined}
        />
        {fieldErrors.email ? (
          <p id="reset-email-error" role="alert" className="text-sm text-destructive">
            {fieldErrors.email}
          </p>
        ) : null}
      </div>
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? "در حال ثبت درخواست..." : "ثبت درخواست بازیابی"}
      </Button>
    </form>
  );
}
