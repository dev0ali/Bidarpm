// BDR-169-37 (v1.6.9): صفحهٔ دعوت به پروژه
// نام پروژه و نام دعوت‌کننده نمایش داده می‌شود؛ چهار وضعیت توکن
// (معتبر / نامعتبر / منقضی / استفاده‌شده — به‌علاوهٔ لغوشده) هرکدام پیام و اقدام متمایز دارند.

import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/app/auth-shell";
import { AcceptInviteForm } from "@/components/app/accept-invite-form";
import { getInvitation } from "@/lib/actions/invitations";
import { getCurrentUser } from "@/lib/session";
import { db } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "پذیرش دعوت" };

export default async function InvitePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const [{ record, status }, currentUser] = await Promise.all([
    getInvitation(token),
    getCurrentUser(),
  ]);

  // نام دعوت‌کننده از رکورد دعوت خوانده می‌شود (جایگزین نام صاحب پروژه)
  let inviterName: string | null = null;
  if (record) {
    const inviter = await db.user.findUnique({
      where: { id: record.inviterId },
      select: { name: true, displayName: true },
    });
    inviterName = inviter?.displayName?.trim() || inviter?.name?.trim() || null;
  }

  if (!record || status !== "valid") {
    // BDR-169-37 §8: پیام و اقدام متمایز برای هر وضعیت توکن
    const states: Record<
      string,
      { title: string; body: string; actionLabel: string; actionHref: string }
    > = {
      invalid: {
        title: "دعوت‌نامه یافت نشد",
        body: "این لینک معتبر نیست یا آدرس ناقص است؛ از مدیر پروژه بخواهید لینک جدیدی برایتان بفرستد.",
        actionLabel: "صفحهٔ ورود",
        actionHref: "/login",
      },
      cancelled: {
        title: "دعوت لغو شده است",
        body: "این دعوت‌نامه توسط مدیر پروژه لغو شده است؛ در صورت نیاز، درخواست دعوت جدید بدهید.",
        actionLabel: "ورود به حساب",
        actionHref: "/login",
      },
      expired: {
        title: "مهلت دعوت به پایان رسیده است",
        body: "اعتبار این لینک تمام شده است؛ از مدیر پروژه بخواهید دعوت جدیدی برایتان ارسال کند.",
        actionLabel: "ورود به حساب کاربری",
        actionHref: "/login",
      },
      accepted: {
        title: "این دعوت قبلاً استفاده شده است",
        body: "این دعوت‌نامه پیش‌تر پذیرفته شده است؛ برای دیدن پروژه‌های خود وارد حسابتان شوید.",
        actionLabel: currentUser ? "مشاهدهٔ پروژه‌های من" : "ورود و مشاهدهٔ پروژه‌ها",
        actionHref: currentUser
          ? "/client"
          : `/login?callbackUrl=${encodeURIComponent("/client")}`,
      },
    };
    const state = states[status] ?? states.invalid;

    return (
      <AuthShell>
        <div className="space-y-4">
          {record && (record.project.name || inviterName) && (
            <Card>
              <CardContent className="p-4 text-sm">
                {record.project.name && (
                  <p className="font-semibold">{record.project.name}</p>
                )}
                {inviterName && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    دعوت‌کننده: {inviterName}
                  </p>
                )}
              </CardContent>
            </Card>
          )}
          <Card>
            <CardHeader>
              <CardTitle className="text-xl">{state.title}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <Alert variant="destructive">
                <AlertDescription>{state.body}</AlertDescription>
              </Alert>
              <Button asChild variant="outline" className="w-full">
                <Link href={state.actionHref}>{state.actionLabel}</Link>
              </Button>
            </CardContent>
          </Card>
        </div>
      </AuthShell>
    );
  }

  let mode: "loggedIn" | "register" | "login" = "register";
  if (currentUser) {
    mode =
      currentUser.email.toLowerCase() === record.email.toLowerCase()
        ? "loggedIn"
        : "login";
  } else {
    const existing = await db.user.findUnique({
      where: { email: record.email },
      select: { id: true },
    });
    if (existing) mode = "login";
  }

  const loginLink = `/login?callbackUrl=${encodeURIComponent(`/invite/${token}`)}`;

  return (
    <AuthShell>
      <div className="space-y-4">
        <Card>
          <CardContent className="p-4 text-sm">
            <p className="font-semibold">{record.project.name}</p>
            {record.project.description && (
              <p className="mt-1 text-xs leading-6 text-muted-foreground">
                {record.project.description}
              </p>
            )}
            {/* BDR-169-37: نام دعوت‌کننده روی صفحهٔ دعوت نمایش داده می‌شود */}
            <p className="mt-2 text-xs text-muted-foreground">
              دعوت‌کننده: {inviterName ?? record.project.owner.name} · اعتبار تا{" "}
              {formatDate(record.expiresAt)}
            </p>
          </CardContent>
        </Card>

        <AcceptInviteForm
          token={token}
          mode={mode}
          email={record.email}
          loginLink={loginLink}
          loggedIn={Boolean(currentUser)}
        />
      </div>
    </AuthShell>
  );
}
