"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { changePasswordOnFirstLogin } from "@/lib/actions/account-security";
import type { ActionState } from "@/lib/actions/auth";
import { networkErrorMessage, withTimeout } from "@/lib/client-network";
import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/components/app/password-input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";

export function ChangePasswordForm({ email }: { email: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [state, setState] = useState<ActionState>({ ok: false });
  const [networkError, setNetworkError] = useState("");
  const [fieldError, setFieldError] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!currentPassword) {
      setFieldError("رمز موقت فعلی را وارد کنید.");
      return;
    }
    if (newPassword.length < 8) {
      setFieldError("رمز جدید باید حداقل ۸ کاراکتر باشد.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setFieldError("تکرار رمز جدید با رمز جدید یکسان نیست.");
      return;
    }
    if (newPassword === currentPassword) {
      setFieldError("رمز جدید نباید همان رمز موقت باشد.");
      return;
    }
    setFieldError("");
    setPending(true);
    setNetworkError("");
    try {
      const formData = new FormData();
      formData.set("currentPassword", currentPassword);
      formData.set("newPassword", newPassword);
      formData.set("confirmPassword", confirmPassword);
      const res = await withTimeout(
        () => changePasswordOnFirstLogin({ ok: false }, formData),
        15000
      );
      setState(res);
      if (res.ok) {
        toast.success(res.success ?? "رمز عبور تغییر کرد.");
        router.push("/login?changed=1");
      }
    } catch (err) {
      setNetworkError(networkErrorMessage(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      <p className="text-sm leading-7 text-muted-foreground">
        برای ادامه، رمز موقت را که از مدیر سامانه گرفته‌اید وارد کنید و یک رمز جدید انتخاب
        کنید. پس از تغییر، همهٔ نشست‌های قبلی بی‌اعتبار می‌شوند.
      </p>
      <p className="rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground" dir="ltr">
        {email}
      </p>
      {networkError && (
        <Alert variant="destructive">
          <AlertDescription>{networkError}</AlertDescription>
        </Alert>
      )}
      {state.error && (
        <Alert variant="destructive">
          <AlertDescription>{state.error}</AlertDescription>
        </Alert>
      )}
      <div className="space-y-2">
        <Label htmlFor="current-password">رمز موقت فعلی</Label>
        <PasswordInput
          id="current-password"
          name="currentPassword"
          autoComplete="current-password"
          value={currentPassword}
          onChange={(e) => {
            setCurrentPassword(e.target.value);
            if (fieldError) setFieldError("");
          }}
          required
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="new-password">رمز جدید</Label>
        <PasswordInput
          id="new-password"
          name="newPassword"
          autoComplete="new-password"
          value={newPassword}
          onChange={(e) => {
            setNewPassword(e.target.value);
            if (fieldError) setFieldError("");
          }}
          required
          minLength={8}
          aria-invalid={Boolean(fieldError)}
          aria-describedby="new-password-hint"
        />
        <p id="new-password-hint" className="text-xs text-muted-foreground">
          حداقل ۸ کاراکتر؛ نباید همان رمز موقت باشد.
        </p>
      </div>
      <div className="space-y-2">
        <Label htmlFor="confirm-password">تکرار رمز جدید</Label>
        <PasswordInput
          id="confirm-password"
          name="confirmPassword"
          autoComplete="new-password"
          value={confirmPassword}
          onChange={(e) => {
            setConfirmPassword(e.target.value);
            if (fieldError) setFieldError("");
          }}
          required
          aria-invalid={Boolean(fieldError)}
        />
        {fieldError ? (
          <p role="alert" className="text-sm text-destructive">
            {fieldError}
          </p>
        ) : null}
      </div>
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? "در حال ذخیره..." : "تغییر رمز و ورود مجدد"}
      </Button>
    </form>
  );
}
