// BDR-169-22 (v1.6.9) — تنظیمات عمومی + کارت «وضعیت سامانه»: نسخهٔ برنامه،
// نوع ذخیره‌سازی پایگاه داده (پایدار/موقت)، آخرین پشتیبان و وضعیت مهاجرت‌ها.

import { requireUser } from "@/lib/session";
import { requireSiteAdmin } from "@/lib/admin";
import { getGeneralSettings } from "@/lib/actions/admin-settings";
import { getEnvironmentNoticeLabel, isNonProductionDeployment } from "@/lib/env";
import { APP_VERSION_LABEL } from "@/lib/constants";
import { PageHeader } from "@/components/app/page-header";
import { GeneralSettingsForm } from "@/components/app/admin/general-settings-form";
import { SystemStatusCard } from "@/components/app/admin/system-status";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const dynamic = "force-dynamic";

export default async function AdminSettingsPage() {
  const user = await requireUser();
  await requireSiteAdmin(user);
  const [settings] = await Promise.all([getGeneralSettings()]);
  const isNonProd = isNonProductionDeployment();
  const envNotice = getEnvironmentNoticeLabel();

  return (
    <>
      <PageHeader
        group="admin"
        title="تنظیمات عمومی"
        description="تنظیمات سراسری سامانه — مجوز ساخت پروژه و محدودیت‌های فایل."
      />
      <div className="mx-auto max-w-xl space-y-6">
        {isNonProd && envNotice && (
          <Card className="border-amber-200 bg-amber-50/50">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-bold text-amber-900">
                وضعیت محیط اجرا ({APP_VERSION_LABEL})
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs leading-6 text-amber-800">
              {envNotice} — این پیام فقط در پنل مدیر سامانه نمایش داده می‌شود و در فضای کاری کاربران عادی پنهان است.
            </CardContent>
          </Card>
        )}
        <GeneralSettingsForm initial={settings} />
        <SystemStatusCard />
      </div>
    </>
  );
}
