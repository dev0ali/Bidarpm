"use client";

// BDR-169-22 (v1.6.9) — تنظیمات عمومی سامانه. فیلد «کانال پشتیبانی برای بازیابی
// رمز» پیش‌نمایش زنده دارد: نوع کانال تشخیص داده می‌شود و همان دکمه‌ای که
// کاربر در صفحهٔ /forgot-password می‌بیند (mailto/tel/لینک) کنار فیلد رندر
// می‌شود — منطق تشخیص همان است که در آن صفحه استفاده می‌شود.

import { useActionState, useState } from "react";
import { ExternalLink, Mail, MessageCircle, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent } from "@/components/ui/card";
import { saveGeneralSettings } from "@/lib/actions/admin-settings";
import type { ActionState } from "@/lib/actions/auth";

const initial: ActionState = { ok: false };

type SupportChannelPreview =
  | { kind: "none" }
  | { kind: "email" | "phone" | "url"; value: string; href: string }
  | { kind: "text"; value: string };

/**
 * تشخیص نوع کانال پشتیبانی — همان منطق صفحهٔ بازیابی رمز (BDR-01):
 * ایمیل، شمارهٔ تماس (با ارقام فارسی)، لینک پیام‌رسان یا متن آزاد.
 */
function resolveSupportChannelPreview(raw: string): SupportChannelPreview {
  const value = raw.trim();
  if (!value) return { kind: "none" };
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
    return {
      kind: "email",
      value,
      href: `mailto:${value}?subject=${encodeURIComponent("درخواست بازیابی رمز عبور")}`,
    };
  }
  if (/^[+\d[\]()\s\u06F0-\u06F9-]{6,20}$/.test(value)) {
    const digits = value.replace(/[^\d+]/g, "");
    return { kind: "phone", value, href: `tel:${digits}` };
  }
  if (/^https?:\/\/\S+$/i.test(value)) {
    return { kind: "url", value, href: value };
  }
  return { kind: "text", value };
}

const CHANNEL_KIND_LABEL: Record<SupportChannelPreview["kind"], string> = {
  none: "بدون کانال",
  email: "ایمیل",
  phone: "شمارهٔ تماس",
  url: "پیام‌رسان (لینک)",
  text: "متن آزاد",
};

const CHANNEL_ACTION_LABEL: Record<
  "email" | "phone" | "url",
  string
> = {
  email: "ایمیل به پشتیبانی",
  phone: "تماس با پشتیبانی",
  url: "گفت‌وگو با پشتیبانی",
};

export function GeneralSettingsForm({
  initial: init,
}: {
  initial: {
    allowMemberProjectCreation: boolean;
    maxFileMb: number;
    maxArchiveMb: number;
    maxFilesPerMessage: number;
    supportContact: string;
  };
}) {
  const [state, action, pending] = useActionState(saveGeneralSettings, initial);
  const [supportContact, setSupportContact] = useState(init.supportContact);

  const channel = resolveSupportChannelPreview(supportContact);
  const hasAction = channel.kind === "email" || channel.kind === "phone" || channel.kind === "url";

  return (
    <Card>
      <CardContent className="p-6">
        <form action={action} className="space-y-5">
          <div className="flex items-center justify-between gap-3 rounded-xl border p-3">
            <div>
              <Label htmlFor="allow-create">ساخت پروژه توسط اعضای عادی</Label>
              <p className="mt-1 text-xs text-muted-foreground">
                اگر خاموش باشد، فقط مدیر سامانه می‌تواند پروژه بسازد.
              </p>
            </div>
            <Switch
              id="allow-create"
              name="allowMemberProjectCreation"
              defaultChecked={init.allowMemberProjectCreation}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="max-file">حداکثر حجم فایل (MB)</Label>
              <Input id="max-file" name="maxFileMb" type="number" min={1} max={200} defaultValue={init.maxFileMb} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="max-arch">حداکثر حجم ZIP/RAR (MB)</Label>
              <Input id="max-arch" name="maxArchiveMb" type="number" min={1} max={500} defaultValue={init.maxArchiveMb} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="max-count">حداکثر فایل در هر پیام</Label>
              <Input id="max-count" name="maxFilesPerMessage" type="number" min={1} max={50} defaultValue={init.maxFilesPerMessage} />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="support-contact">کانال پشتیبانی برای بازیابی رمز (BDR-01)</Label>
            <Input
              id="support-contact"
              name="supportContact"
              value={supportContact}
              onChange={(e) => setSupportContact(e.target.value)}
              maxLength={200}
              placeholder="مثلاً support@example.ir یا ۰۲۱-۱۲۳۴۵۶۷۸"
            />
            <p className="text-xs text-muted-foreground">
              ایمیل، شمارهٔ تماس یا نشانی پیام‌رسانی که در صفحهٔ «بازیابی رمز عبور» به کاربران
              (از جمله کارفرمایان بیرونی) نشان داده می‌شود. خالی بگذارید تا فقط فرم ثبت
              درخواست در سامانه نمایش داده شود.
            </p>

            {/* پیش‌نمایش زندهٔ کانال پشتیبانی — BDR-169-22 §7 */}
            <div className="rounded-xl border-2 border-primary/30 bg-primary/5 p-4">
              <p className="text-xs font-semibold">
                پیش‌نمایش زنده — نوع تشخیص‌داده‌شده: {CHANNEL_KIND_LABEL[channel.kind]}
              </p>
              {channel.kind === "none" ? (
                <p className="mt-1.5 text-xs leading-6 text-muted-foreground">
                  مقدار خالی است؛ کاربر فقط فرم ثبت درخواست را در صفحهٔ بازیابی رمز می‌بیند.
                </p>
              ) : (
                <>
                  <p className="mt-1.5 break-words text-sm text-muted-foreground" dir="auto">
                    {channel.value}
                  </p>
                  {hasAction ? (
                    <Button asChild className="mt-3" size="sm">
                      <a href={channel.href} dir="auto">
                        {channel.kind === "email" ? (
                          <Mail className="ml-1 h-3.5 w-3.5" />
                        ) : channel.kind === "phone" ? (
                          <Phone className="ml-1 h-3.5 w-3.5" />
                        ) : (
                          <MessageCircle className="ml-1 h-3.5 w-3.5" />
                        )}
                        {CHANNEL_ACTION_LABEL[channel.kind]}
                        {channel.kind === "url" ? (
                          <ExternalLink className="mr-1 h-3 w-3" />
                        ) : null}
                      </a>
                    </Button>
                  ) : (
                    <p className="mt-2 text-xs leading-6 text-muted-foreground">
                      این مقدار به‌صورت متن نمایش داده می‌شود و دکمهٔ تماس نمی‌سازد؛ برای
                      دکمهٔ قابل کلیک، ایمیل، شمارهٔ تماس یا نشانی http وارد کنید.
                    </p>
                  )}
                </>
              )}
            </div>
          </div>

          {state.error && <p className="text-sm text-destructive">{state.error}</p>}
          {state.success && <p className="text-sm text-emerald-600">{state.success}</p>}

          <Button type="submit" disabled={pending}>
            {pending ? "در حال ذخیره…" : "ذخیرهٔ تنظیمات"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
