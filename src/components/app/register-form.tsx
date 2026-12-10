"use client";

import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { registerDeveloper, type ActionState } from "@/lib/actions/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/app/password-input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";

const initialState: ActionState = { ok: false };

export function RegisterForm() {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(registerDeveloper, initialState);

  useEffect(() => {
    if (state.ok) {
      toast.success(state.success);
      router.push("/login");
    }
  }, [state, router]);

  return (
    <Card>
      <CardHeader className="space-y-1.5">
        <CardTitle className="text-xl leading-snug">ساخت حساب عضو سازمان</CardTitle>
        <p className="text-sm leading-6 text-muted-foreground">
          در سامانه مدیریت پروژه بیدار پروژه بسازید و همکاران، مدیران و ناظران را برای همکاری دعوت کنید.
        </p>
      </CardHeader>
      <CardContent>
        <form action={formAction} className="space-y-4">
          {state.error && (
            <Alert variant="destructive">
              <AlertDescription>{state.error}</AlertDescription>
            </Alert>
          )}
          <div className="space-y-2">
            <Label htmlFor="name">نام و نام خانوادگی</Label>
            <Input id="name" name="name" required minLength={2} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="email">ایمیل</Label>
            <Input id="email" name="email" type="email" dir="ltr" required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">رمز عبور</Label>
            <PasswordInput
              id="password"
              name="password"
              autoComplete="new-password"
              required
              minLength={8}
            />
            <p className="text-xs text-muted-foreground">حداقل ۸ کاراکتر.</p>
          </div>
          <Button type="submit" className="w-full" disabled={pending}>
            {pending ? "در حال ساخت حساب..." : "ساخت حساب"}
          </Button>
        </form>
        <p className="mt-4 text-center text-sm text-muted-foreground">
          قبلاً ثبت‌نام کرده‌اید؟{" "}
          <Link href="/login" className="text-primary hover:underline">
            ورود
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}
