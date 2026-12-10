"use client";

import { useState } from "react";
import { Copy, Send } from "lucide-react";
import { inviteClient } from "@/lib/actions/projects";
import type { ActionState } from "@/lib/actions/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";

/**
 * دعوت کارفرما — تصمیمی جدا از «افزودن همکار سازمان» (BDR-03).
 * کارفرما ذی‌نفع بیرونی است؛ پس از پذیرش دعوت، نمای محدود (فقط‌خواندنی) او فعال می‌شود.
 */
export function InviteClientForm({ projectId }: { projectId: string }) {
  const [state, setState] = useState<ActionState & { resetLink?: string }>({ ok: false });
  const [pending, setPending] = useState(false);
  const [copied, setCopied] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPending(true);
    setCopied(false);
    const res = await inviteClient(projectId, { ok: false }, new FormData(e.currentTarget));
    setPending(false);
    setState(res);
    if (res.ok) (e.target as HTMLFormElement).reset();
  }

  const link = state.resetLink || "";

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">دعوت کارفرما (ذی‌نفع بیرونی)</CardTitle>
        <p className="text-xs leading-6 text-muted-foreground">
          کارفرما بعد از پذیرش دعوت، نمای محدود و فقط‌خواندنی پروژه را می‌بیند و می‌تواند
          درخواست ثبت کند؛ محتوای داخلی تیم‌ها برای او پنهان است. صدور دعوت فقط توسط
          مدیر پروژه انجام می‌شود. لینک ۷ روز اعتبار دارد، فقط برای ایمیل واردشده
          کار می‌کند و ساخت دعوت تازه، لینک قبلی همان ایمیل را باطل می‌کند.
        </p>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-3">
          {state.error && (
            <Alert variant="destructive">
              <AlertDescription>{state.error}</AlertDescription>
            </Alert>
          )}
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="flex-1 space-y-2">
              <Label htmlFor="invite-email" className="sr-only">
                ایمیل کارفرما
              </Label>
              <Input
                id="invite-email"
                name="email"
                type="email"
                dir="ltr"
                placeholder="client@example.com"
                required
              />
            </div>
            <Button type="submit" disabled={pending} className="sm:self-end">
              <Send className="ml-1 h-4 w-4" />
              {pending ? "در حال ساخت..." : "صدور دعوت کارفرما"}
            </Button>
          </div>

          {state.ok && link && (
            <Alert>
              <AlertDescription>
                <p>{state.success}</p>
                <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center">
                  <code
                    dir="ltr"
                    className="block flex-1 overflow-x-auto rounded bg-muted p-2 text-xs"
                  >
                    {`${process.env.NEXT_PUBLIC_APP_URL ?? ""}${link}`}
                  </code>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={async () => {
                      await navigator.clipboard.writeText(
                        `${process.env.NEXT_PUBLIC_APP_URL ?? ""}${link}`
                      );
                      setCopied(true);
                      setTimeout(() => setCopied(false), 2000);
                    }}
                  >
                    <Copy className="ml-1 h-4 w-4" />
                    {copied ? "کپی شد" : "کپی لینک"}
                  </Button>
                </div>
                <p className="mt-2 text-xs leading-6">
                  قدم بعدی با شماست: لینک را از راه امن (پیام‌رسان سازمانی یا ایمیل) برای
                  کارفرما بفرستید و در کانال عمومی قرار ندهید. وضعیت دعوت در فهرست
                  «دعوت‌های کارفرما» زیر همین کارت دیده می‌شود.
                </p>
              </AlertDescription>
            </Alert>
          )}
        </form>
      </CardContent>
    </Card>
  );
}
