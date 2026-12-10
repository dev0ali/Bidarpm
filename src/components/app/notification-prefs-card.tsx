"use client";

import { useState } from "react";
import { BellRing } from "lucide-react";
import { toast } from "sonner";
import { updateNotificationPrefs } from "@/lib/actions/account";
import {
  NOTIFICATION_PREF_ITEMS,
  type NotificationPrefs,
} from "@/lib/notification-prefs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";

export function NotificationPrefsCard({
  initialPrefs,
  userRole,
}: {
  initialPrefs: NotificationPrefs;
  userRole: string;
}) {
  const [prefs, setPrefs] = useState<NotificationPrefs>(initialPrefs);
  const [saving, setSaving] = useState(false);

  const visibleItems = NOTIFICATION_PREF_ITEMS.filter((item) =>
    item.roles.includes(userRole === "CLIENT" ? "CLIENT" : "DEVELOPER")
  );

  async function handleToggle(key: keyof NotificationPrefs, next: boolean) {
    const updated = { ...prefs, [key]: next };
    setPrefs(updated);
    setSaving(true);
    const res = await updateNotificationPrefs(updated);
    setSaving(false);
    if (!res.ok) {
      setPrefs(prefs);
      toast.error(res.error || "ذخیره تنظیمات اعلان انجام نشد.", { duration: Infinity });
      return;
    }
    toast.success("تنظیمات اعلان‌ها ذخیره شد.");
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <BellRing className="h-4 w-4 text-primary" />
            تنظیمات اعلان‌ها
          </CardTitle>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={saving}
            onClick={async () => {
              const allOn = Object.fromEntries(
                Object.keys(prefs).map((k) => [k, true])
              ) as NotificationPrefs;
              setPrefs(allOn);
              setSaving(true);
              const res = await updateNotificationPrefs(allOn);
              setSaving(false);
              if (res.ok) toast.success("همهٔ اعلان‌ها فعال شدند.");
            }}
          >
            فعال کردن همه
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          مشخص کنید برای کدام رویدادها اعلان داخل سامانه ثبت شود.
        </p>
      </CardHeader>
      <CardContent className="space-y-3">
        {/* BDR-169-23 §5: سه کلید دسته‌ای — «مربوط به من» قابل خاموش‌کردن نیست */}
        <div className="flex items-start justify-between gap-3 rounded-lg border bg-white p-3">
          <div className="min-w-0">
            <p className="text-sm font-medium text-foreground">مربوط به من</p>
            <p className="mt-0.5 text-xs leading-5 text-muted-foreground">
              منشن‌ها و کارهای واگذارشده همیشه اعلان می‌شوند.
            </p>
          </div>
          <Switch dir="ltr" checked disabled aria-label="مربوط به من (همیشه فعال)" className="mt-0.5 shrink-0" />
        </div>
        <div className="flex items-start justify-between gap-3 rounded-lg border bg-white p-3">
          <div className="min-w-0">
            <p className="text-sm font-medium text-foreground">پروژه‌های من</p>
            <p className="mt-0.5 text-xs leading-5 text-muted-foreground">
              تغییر وضعیت، انتشار سند، نقطهٔ عطف و گزارش در پروژه‌هایی که عضو آن‌ها هستید.
            </p>
          </div>
          <Switch
            dir="ltr"
            checked={prefs.projectEvents}
            disabled={saving}
            onCheckedChange={(v) => void handleToggle("projectEvents", v)}
            aria-label="اعلان‌های دستهٔ پروژه‌های من"
            className="mt-0.5 shrink-0"
          />
        </div>
        <div className="flex items-start justify-between gap-3 rounded-lg border bg-white p-3">
          <div className="min-w-0">
            <p className="text-sm font-medium text-foreground">سامانه</p>
            <p className="mt-0.5 text-xs leading-5 text-muted-foreground">
              تغییر نقش، عضویت و امنیت حساب شما.
            </p>
          </div>
          <Switch
            dir="ltr"
            checked={prefs.systemEvents}
            disabled={saving}
            onCheckedChange={(v) => void handleToggle("systemEvents", v)}
            aria-label="اعلان‌های دستهٔ سامانه"
            className="mt-0.5 shrink-0"
          />
        </div>
        {visibleItems.map((item) => (
          <div
            key={item.key}
            className="flex items-start justify-between gap-3 rounded-lg border bg-white p-3"
          >
            <div className="min-w-0">
              <p className="text-sm font-medium text-foreground">{item.label}</p>
              <p className="mt-0.5 text-xs leading-5 text-muted-foreground">
                {item.description}
              </p>
            </div>
            <Switch
              dir="ltr"
              checked={prefs[item.key]}
              disabled={saving}
              onCheckedChange={(v) => void handleToggle(item.key, v)}
              aria-label={item.label}
              className="mt-0.5 shrink-0"
            />
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
