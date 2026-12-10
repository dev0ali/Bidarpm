"use client";

import { useActionState } from "react";
import { updateProfile, changePassword } from "@/lib/actions/account";
import type { ActionState } from "@/lib/actions/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";

const initial: ActionState = { ok: false };

export function ProfileForm({
  name,
  email,
  roleLabel,
}: {
  name: string;
  email: string;
  roleLabel: string;
}) {
  const [state, action, pending] = useActionState(updateProfile, initial);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">اطلاعات حساب</CardTitle>
      </CardHeader>
      <CardContent>
        <form action={action} className="space-y-4">
          {state.error && (
            <Alert variant="destructive">
              <AlertDescription>{state.error}</AlertDescription>
            </Alert>
          )}
          {state.success && (
            <Alert>
              <AlertDescription>{state.success}</AlertDescription>
            </Alert>
          )}
          <div className="space-y-2">
            <Label htmlFor="profile-name">نام و نام خانوادگی</Label>
            <Input id="profile-name" name="name" defaultValue={name} required minLength={2} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="profile-email">ایمیل</Label>
            <Input id="profile-email" value={email} dir="ltr" disabled />
            <p className="text-xs text-muted-foreground">
              ایمیل قابل تغییر نیست؛ برای تغییر با پشتیبانی تماس بگیرید.
            </p>
          </div>
          <div className="space-y-2">
            <Label>نقش</Label>
            <Input value={roleLabel} disabled />
          </div>
          <Button type="submit" disabled={pending}>
            {pending ? "در حال ذخیره..." : "ذخیرهٔ تغییرات"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

export function PasswordForm() {
  const [state, action, pending] = useActionState(changePassword, initial);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">تغییر رمز عبور</CardTitle>
      </CardHeader>
      <CardContent>
        <form action={action} className="space-y-4">
          {state.error && (
            <Alert variant="destructive">
              <AlertDescription>{state.error}</AlertDescription>
            </Alert>
          )}
          {state.success && (
            <Alert>
              <AlertDescription>{state.success}</AlertDescription>
            </Alert>
          )}
          <div className="space-y-2">
            <Label htmlFor="currentPassword">رمز فعلی</Label>
            <Input
              id="currentPassword"
              name="currentPassword"
              type="password"
              dir="ltr"
              autoComplete="current-password"
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="newPassword">رمز جدید</Label>
            <Input
              id="newPassword"
              name="newPassword"
              type="password"
              dir="ltr"
              autoComplete="new-password"
              required
              minLength={8}
            />
          </div>
          <Button type="submit" disabled={pending}>
            {pending ? "در حال ذخیره..." : "تغییر رمز"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
