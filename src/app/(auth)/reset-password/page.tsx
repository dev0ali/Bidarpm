import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { sha256 } from "@/lib/crypto";
import { getCurrentUser, getDefaultHomePath } from "@/lib/session";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ResetPasswordForm } from "@/components/app/reset-password-form";

export const metadata: Metadata = { title: "تعیین رمز جدید" };

/** حالت‌های لینک بازیابی — BDR-02: فرم فقط برای لینک معتبر نمایش داده می‌شود. */
type LinkState = "VALID" | "MISSING" | "INVALID" | "EXPIRED" | "USED";

const LINK_STATE_COPY: Record<Exclude<LinkState, "VALID">, { title: string; body: string }> = {
  MISSING: {
    title: "لینک بازیابی همراه صفحه نیامده است",
    body: "این صفحه بدون لینک بازیابی باز شده است. برای دریافت لینک جدید، درخواست بازیابی ثبت کنید.",
  },
  INVALID: {
    title: "لینک بازیابی ناقص یا نامعتبر است",
    body: "لینک را کامل و بدون تغییر کپی کنید یا درخواست تازه ثبت کنید. اگر مشکل ادامه داشت، کد پیگیری را به پشتیبانی اعلام کنید.",
  },
  EXPIRED: {
    title: "اعتبار این لینک پایان یافته است",
    body: "لینک تعیین رمز فقط ۶۰ دقیقه اعتبار دارد. برای ادامه درخواست بازیابی جدید ثبت کنید.",
  },
  USED: {
    title: "این لینک قبلاً استفاده شده است",
    body: "هر لینک فقط یک‌بار قابل استفاده است. اگر رمز را تغییر داده‌اید وارد شوید؛ در غیر این صورت درخواست بازیابی جدید ثبت کنید.",
  },
};

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const user = await getCurrentUser();
  if (user) redirect(await getDefaultHomePath(user));

  const token = ((await searchParams).token ?? "").trim();
  let linkState: LinkState = "MISSING";
  if (token.length >= 10) {
    const record = await db.passwordReset.findUnique({
      where: { tokenHash: sha256(token) },
      select: { usedAt: true, expiresAt: true },
    });
    if (!record) linkState = "INVALID";
    else if (record.usedAt) linkState = "USED";
    else if (record.expiresAt < new Date()) linkState = "EXPIRED";
    else linkState = "VALID";
  }

  if (linkState === "VALID") {
    return <ResetPasswordForm token={token} />;
  }

  const copy = LINK_STATE_COPY[linkState];
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">{copy.title}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <Alert variant="destructive">
          <AlertDescription className="leading-7">{copy.body}</AlertDescription>
        </Alert>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button asChild className="flex-1">
            <Link href="/forgot-password">ثبت درخواست بازیابی</Link>
          </Button>
          <Button asChild variant="outline" className="flex-1">
            <Link href="/login">بازگشت به ورود</Link>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
