"use client";

import { useActionState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useEffect } from "react";
import { resetPassword, type ActionState } from "@/lib/actions/auth";
import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/components/app/password-input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";

const initialState: ActionState = { ok: false };

/** فرم تعیین رمز جدید — فقط با توکن معتبرِ تأییدشده سمت سرور نمایش داده می‌شود (BDR-02). */
export function ResetPasswordForm({ token }: { token: string }) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(resetPassword, initialState);

  // پس از تغییر موفق رمز، فرم از صفحه حذف می‌شود تا لینک مصرف‌شده دوباره ارسال نشود.
  useEffect(() => {
    if (state.ok) router.refresh();
  }, [state.ok, router]);

  if (state.ok) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-xl">رمز عبور تغییر کرد</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <Alert>
            <AlertDescription className="leading-7">
              {state.success} قدم بعدی: با رمز جدید{" "}
              <Link href="/login" className="rounded font-medium text-primary underline decoration-primary/40 underline-offset-4 hover:decoration-primary">
                وارد شوید
              </Link>
              .
            </AlertDescription>
          </Alert>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">تعیین رمز عبور جدید</CardTitle>
      </CardHeader>
      <CardContent>
        <form action={formAction} className="space-y-4">
          <input type="hidden" name="token" value={token} />
          {state.error && (
            <Alert variant="destructive">
              <AlertDescription>{state.error}</AlertDescription>
            </Alert>
          )}
          <div className="space-y-2">
            <Label htmlFor="password">رمز عبور جدید (حداقل ۸ کاراکتر)</Label>
            <PasswordInput
              id="password"
              name="password"
              autoComplete="new-password"
              required
              minLength={8}
              autoFocus
            />
          </div>
          <Button type="submit" className="w-full" disabled={pending}>
            {pending ? "در حال ذخیره..." : "تغییر رمز عبور"}
          </Button>
          <p className="text-xs leading-6 text-muted-foreground">
            پس از تغییر رمز، همهٔ نشست‌های قبلی شما بی‌اعتبار می‌شوند و باید دوباره وارد شوید.
          </p>
        </form>
      </CardContent>
    </Card>
  );
}
