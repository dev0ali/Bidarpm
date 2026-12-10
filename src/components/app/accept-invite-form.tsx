"use client";

import { useActionState } from "react";
import { signOut } from "next-auth/react";
import Link from "next/link";
import { acceptInvitation } from "@/lib/actions/invitations";
import type { ActionState } from "@/lib/actions/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/app/password-input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";

const initialState: ActionState = { ok: false };

type Props = {
  token: string;
  mode: "loggedIn" | "register" | "login";
  email: string;
  loginLink: string;
  loggedIn?: boolean;
};

export function AcceptInviteForm({ token, mode, email, loginLink, loggedIn }: Props) {
  const [state, formAction, pending] = useActionState(acceptInvitation, initialState);

  if (mode === "login") {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-xl">ابتدا وارد شوید</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            برای ایمیل <span dir="ltr">{email}</span> حساب وجود دارد. وارد شوید و دعوت
            را بپذیرید.
          </p>
          <Button asChild className="w-full">
            <Link href={loginLink}>ورود و پذیرش دعوت</Link>
          </Button>
          {loggedIn && (
            <button
              type="button"
              onClick={() => signOut({ callbackUrl: `/invite/${token}` })}
              className="w-full text-center text-xs text-muted-foreground hover:underline"
            >
              خروج از حساب فعلی و ورود با ایمیل دعوت
            </button>
          )}
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">پذیرش دعوت به پروژه</CardTitle>
        <p className="text-sm text-muted-foreground">
          با پذیرش دعوت، حساب کاربری سازمانی برای{" "}
          <span dir="ltr" className="font-medium">
            {email}
          </span>{" "}
          ساخته می‌شود.
        </p>
      </CardHeader>
      <CardContent>
        <form action={formAction} className="space-y-4">
          <input type="hidden" name="token" value={token} />
          {state.error && (
            <Alert variant="destructive">
              <AlertDescription>{state.error}</AlertDescription>
            </Alert>
          )}
          {mode === "register" && (
            <>
              <div className="space-y-2">
                <Label htmlFor="name">نام و نام خانوادگی</Label>
                <Input id="name" name="name" required minLength={2} />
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
            </>
          )}
          <Button type="submit" className="w-full" disabled={pending}>
            {pending ? "در حال پردازش..." : mode === "loggedIn" ? "پذیرش دعوت" : "ساخت حساب و پذیرش دعوت"}
          </Button>
          {mode === "loggedIn" && (
            <button
              type="button"
              onClick={() => signOut({ callbackUrl: `/invite/${token}` })}
              className="w-full text-center text-xs text-muted-foreground hover:underline"
            >
              خروج از حساب فعلی
            </button>
          )}
        </form>
      </CardContent>
    </Card>
  );
}
