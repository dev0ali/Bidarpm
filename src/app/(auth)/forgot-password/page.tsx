import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { HelpCircle, ShieldQuestion } from "lucide-react";
import { getCurrentUser, getDefaultHomePath } from "@/lib/session";
import { getSupportContact } from "@/lib/settings";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { ForgotPasswordForm } from "@/components/app/forgot-password-form";
import { SupportContactButton } from "@/components/app/support-contact-button";

export const metadata: Metadata = { title: "بازیابی رمز عبور" };

type SupportChannel =
  | { kind: "none" }
  | { kind: "email" | "phone" | "url" }
  | { kind: "text" };

/**
 * تشخیص نوع کانال پشتیبانی — مقدار خام کانال در متن چاپ نمی‌شود؛
 * فقط برای انتخاب برچسب و لینک دکمه در پشتیبانی استفاده می‌شود.
 */
function resolveSupportKind(raw: string): SupportChannel {
  const value = raw.trim();
  if (!value) return { kind: "none" };
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return { kind: "email" };
  if (/^[+\d[\]()\s\u06F0-\u06F9-]{6,20}$/.test(value)) return { kind: "phone" };
  if (/^https?:\/\/\S+$/i.test(value)) return { kind: "url" };
  return { kind: "text" };
}

export default async function ForgotPasswordPage() {
  const user = await getCurrentUser();
  if (user) redirect(await getDefaultHomePath(user));

  const channel = resolveSupportKind(await getSupportContact());

  return (
    <div className="space-y-4">
      {/* BDR-169-75: عنوان معنایی صفحه برای صفحه‌خوان‌ها */}
      <h1 className="sr-only">بازیابی رمز عبور</h1>
      <Card id="request-form">
        <CardHeader className="space-y-1.5">
          <CardTitle className="text-xl leading-snug">بازیابی رمز عبور</CardTitle>
          <p className="text-sm leading-6 text-muted-foreground">
            ایمیل خود را ثبت کنید تا کد پیگیری بگیرید؛ مدیر سامانه درخواست را بررسی و لینک
            یک‌بارمصرف ۶۰ دقیقه‌ای را برای شما صادر می‌کند.
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          <ForgotPasswordForm />

          <div className="grid grid-cols-2 gap-2">
            <Button asChild variant="outline">
              <Link href="/reset-status">پیگیری درخواست قبلی</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/login">بازگشت به ورود</Link>
            </Button>
          </div>
        </CardContent>
      </Card>

      <Accordion type="single" collapsible className="rounded-2xl border border-border/80 bg-card px-4">
        <AccordionItem value="no-access">
          <AccordionTrigger className="py-3 text-sm font-semibold">
            <span className="flex items-center gap-2">
              <HelpCircle className="h-4 w-4 text-primary" aria-hidden="true" />
              به ایمیل یا حساب خود دسترسی ندارم
            </span>
          </AccordionTrigger>
          <AccordionContent className="space-y-3 pb-4 text-sm leading-7 text-muted-foreground">
            <p>
              ابتدا ایمیل سازمانی خود را در فرم بالا وارد کنید و کد پیگیری را یادداشت کنید
              (معمولاً ظرف یک روز کاری بررسی می‌شود).
            </p>
            {channel.kind !== "none" ? (
              <div className="rounded-xl border border-primary/25 bg-primary/5 p-3">
                <p className="text-xs font-semibold text-foreground">کانال پشتیبانی سازمان</p>
                <p className="mt-1 text-xs leading-6 text-muted-foreground">
                  اگر به ایمیل دسترسی ندارید، کد پیگیری یا مشخصات خود را از راه پشتیبانی زیر اعلام کنید.
                </p>
                {channel.kind !== "text" ? (
                  <SupportContactButton className="mt-2.5" />
                ) : (
                  <p className="mt-1.5 text-xs text-muted-foreground">
                    راه ارتباطی را از مدیر سامانهٔ سازمان خود بپرسید.
                  </p>
                )}
              </div>
            ) : (
              <p className="text-xs">
                پس از ثبت درخواست، کد پیگیری را به مدیر سامانه سازمان خود اعلام کنید.
              </p>
            )}
          </AccordionContent>
        </AccordionItem>

        <AccordionItem value="security-notes" className="border-b-0">
          <AccordionTrigger className="py-3 text-sm font-semibold">
            <span className="flex items-center gap-2">
              <ShieldQuestion className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              مراحل پیگیری و نکات امنیتی
            </span>
          </AccordionTrigger>
          <AccordionContent className="space-y-2 pb-4 text-sm leading-7 text-muted-foreground">
            <p>۱. ثبت درخواست و دریافت کد پیگیری اختصاصی.</p>
            <p>۲. بررسی هویت توسط مدیر سامانه (معمولاً ظرف یک روز کاری).</p>
            <p>
              ۳. دریافت لینک یک‌بارمصرف با اعتبار ۶۰ دقیقه؛ پس از تغییر رمز همهٔ نشست‌های قبلی بسته می‌شوند.
            </p>
            <p className="text-xs">
              پیام سامانه تأیید نمی‌کند که آیا ایمیل در سامانه ثبت شده است یا نه؛ از شما هرگز
              رمز فعلی خواسته نمی‌شود.
            </p>
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </div>
  );
}
