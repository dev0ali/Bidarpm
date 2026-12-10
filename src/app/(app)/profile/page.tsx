import { redirect } from "next/navigation";

/**
 * BDR-169-09: پروفایل و تنظیمات در یک صفحه ادغام شدند؛
 * مشخصات، امنیت و اعلان‌ها سه زیربخش همان صفحه‌اند.
 */
export default function ProfileRedirectPage() {
  redirect("/settings?tab=profile");
}
