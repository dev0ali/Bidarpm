import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser, getDefaultHomePath } from "@/lib/session";
import { ChangePasswordForm } from "@/components/app/change-password-form";
import { Card, CardContent, CardHeader } from "@/components/ui/card";

export const metadata: Metadata = { title: "تغییر رمز موقت" };

export default async function ChangePasswordPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!user.mustChangePassword) redirect(await getDefaultHomePath(user));

  return (
    <Card>
      <CardHeader className="space-y-1.5">
        <h1 className="text-xl font-semibold leading-snug">تغییر رمز موقت</h1>
        <p className="text-sm leading-6 text-muted-foreground">
          این نخستین ورود شما است. برای امنیت حساب، رمز موقت را به یک رمز شخصی تغییر دهید.
        </p>
      </CardHeader>
      <CardContent>
        <ChangePasswordForm email={user.email} />
      </CardContent>
    </Card>
  );
}
