import type { Metadata } from "next";
import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";

export const metadata: Metadata = { title: "خطا در احراز هویت" };

const ERROR_MESSAGES: Record<string, { title: string; body: string }> = {
  CredentialsSignin: {
    title: "ایمیل یا رمز عبور نادرست است",
    body: "ورود با این مشخصات انجام نشد. ایمیل و رمز عبور را بررسی کنید یا در صورت نیاز درخواست بازیابی رمز ثبت کنید.",
  },
  AccessDenied: {
    title: "دسترسی به سامانه مجاز نیست",
    body: "حساب شما در حال حاضر اجازهٔ ورود ندارد یا تعلیق شده است. برای پیگیری با مدیر سامانه تماس بگیرید.",
  },
  Verification: {
    title: "نشانهٔ ورود معتبر نیست یا منقضی شده",
    body: "لینک یا نشست ورود منقضی شده است. دوباره وارد شوید یا در صورت فراموشی رمز، درخواست بازیابی ثبت کنید.",
  },
  Configuration: {
    title: "تنظیمات ورود با خطا مواجه شد",
    body: "مشکلی در پیکربندی سامانه رخ داده است. کمی بعد دوباره تلاش کنید یا به مدیر سامانه اطلاع دهید.",
  },
  SessionRequired: {
    title: "برای ادامه باید وارد شوید",
    body: "نشست شما فعال نیست یا به‌دلیل تغییر تنظیمات امنیتی بسته شده است.",
  },
  Default: {
    title: "ورود انجام نشد",
    body: "هنگام بررسی اطلاعات ورود خطایی رخ داد. دوباره تلاش کنید یا در صورت نیاز رمز عبور خود را بازیابی کنید.",
  },
};

export default async function AuthErrorPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const sp = await searchParams;
  const code = sp.error && ERROR_MESSAGES[sp.error] ? sp.error : "Default";
  const info = ERROR_MESSAGES[code];

  return (
    <Card>
      <CardHeader className="space-y-1.5">
        <div className="flex items-center gap-2 text-destructive">
          <ShieldAlert className="h-5 w-5 shrink-0" aria-hidden="true" />
          <h1 className="text-xl font-semibold leading-snug text-foreground">{info.title}</h1>
        </div>
        <p className="text-sm leading-6 text-muted-foreground">
          بررسی امنیتی ورود به سامانه مدیریت پروژه بیدار
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        <Alert variant="destructive">
          <AlertDescription className="leading-7">{info.body}</AlertDescription>
        </Alert>

        <div className="flex flex-col gap-2 sm:flex-row">
          <Button asChild className="flex-1">
            <Link href="/login">بازگشت به ورود</Link>
          </Button>
          <Button asChild variant="outline" className="flex-1">
            <Link href="/forgot-password">بازیابی رمز عبور</Link>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
