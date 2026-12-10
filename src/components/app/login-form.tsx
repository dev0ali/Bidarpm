"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { loginWithPassword } from "@/lib/client-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/app/password-input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";

export function LoginForm({
  created,
  changed,
  expired,
  callbackUrl,
}: {
  created?: boolean;
  changed?: boolean;
  expired?: boolean;
  callbackUrl?: string;
}) {
  const router = useRouter();
  const errorRef = useRef<HTMLDivElement | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (error) {
      errorRef.current?.focus();
    }
  }, [error]);

  // BDR-169-62 (v1.6.9.8): ورود از طریق loginWithPassword اختصاصی — بدون helper عمومی
  // next-auth؛ خطا و قطع شبکه در همین فرم می‌ماند و کاربر به صفحهٔ خطای NextAuth پرت نمی‌شود.
  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    const target = callbackUrl ?? "/check-role";
    try {
      const res = await loginWithPassword(email, password, target);
      setLoading(false);
      if (!res.ok) {
        setError(res.error ?? "ایمیل یا رمز عبور درست نیست.");
        return;
      }
      toast.success("ورود انجام شد.");
      router.replace(target);
      router.refresh();
    } catch {
      // قطع ارتباط یا خطای شبکه — کاربر روی همین فرم می‌ماند (B163-01).
      setLoading(false);
      setError("اتصال به سرور برقرار نشد؛ شبکه را بررسی کنید و دوباره تلاش کنید.");
    }
  }

  return (
    <Card>
      {/* BDR-169-75: عنوان معنایی صفحه برای صفحه‌خوان‌ها */}
      <h1 className="sr-only">ورود به بیدار</h1>
      <CardHeader className="space-y-1.5">
        <CardTitle className="text-xl leading-snug">ورود به بیدار</CardTitle>
        <p className="text-sm leading-6 text-muted-foreground">
          برای مشاهدهٔ پروژه‌ها و وظایف خود وارد شوید.
        </p>
      </CardHeader>
      <CardContent>
        {created && (
          <Alert className="mb-4">
            <AlertDescription>
              حساب کاربری سازمانی ساخته شد. با ایمیل و رمز عبوری که انتخاب کردید وارد شوید.
            </AlertDescription>
          </Alert>
        )}
        {changed && (
          <Alert className="mb-4">
            <AlertDescription>
              رمز با موفقیت تغییر کرد. با رمز جدید وارد شوید.
            </AlertDescription>
          </Alert>
        )}
        {expired && (
          <Alert className="mb-4" variant="destructive">
            <AlertDescription>
              برای حفظ امنیت، نشست شما پایان یافت. برای ادامه دوباره وارد شوید.
            </AlertDescription>
          </Alert>
        )}
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <Alert
              ref={errorRef}
              tabIndex={-1}
              variant="destructive"
              id="login-error"
              role="alert"
            >
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <div className="space-y-2">
            <Label htmlFor="email">ایمیل سازمانی</Label>
            <Input
              id="email"
              type="email"
              dir="ltr"
              placeholder="name@organization.ir"
              autoFocus
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              aria-invalid={Boolean(error)}
              aria-describedby={error ? "login-error" : undefined}
            />
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="password">رمز عبور</Label>
              <Link
                href="/forgot-password"
                className="text-xs text-primary hover:underline"
              >
                رمز را فراموش کرده‌اید؟
              </Link>
            </div>
            <PasswordInput
              id="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              aria-invalid={Boolean(error)}
              aria-describedby={error ? "login-error" : undefined}
            />
          </div>
          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? "در حال ورود…" : "ورود به بیدار"}
          </Button>
        </form>
        <p className="mt-4 text-center text-xs leading-6 text-muted-foreground">
          اگر حساب ندارید یا دسترسی شما فعال نیست، از مدیر سامانه سازمان خود درخواست دسترسی کنید.
        </p>
      </CardContent>
    </Card>
  );
}
