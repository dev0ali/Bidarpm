import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { RegisterForm } from "@/components/app/register-form";
import { getCurrentUser, getDefaultHomePath } from "@/lib/session";
import { isRegistrationEnabled } from "@/lib/settings";

export const metadata: Metadata = { title: "ساخت حساب کاربری" };

/**
 * ثبت‌نام عمومی در سامانهٔ خصوصی غیرفعال است (B164-08).
 * مسیر برای جلوگیری از لینک‌های قدیمی به ورود هدایت می‌شود؛ فقط اگر تنظیم
 * `REGISTRATION_ENABLED=true` فعال باشد، فرم نمایش داده می‌شود.
 */
export default async function RegisterPage() {
  const user = await getCurrentUser();
  if (user) redirect(await getDefaultHomePath(user));

  if (await isRegistrationEnabled()) {
    return <RegisterForm />;
  }
  redirect("/login");
}
