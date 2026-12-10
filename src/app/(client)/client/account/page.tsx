// BDR-169-37 (v1.6.9): «حساب من» — صفحهٔ سادهٔ حساب کارفرما
// مشخصات پایه (نام، ایمیل، تصویر) + تغییر رمز عبور با فرم موجود.
// برای ویرایش نام و تصویر، پیوند به صفحهٔ مشخصات تنظیمات وجود دارد.

import type { Metadata } from "next";
import Link from "next/link";
import { KeyRound, Settings, UserCircle } from "lucide-react";
import { requireClientUser } from "@/app/(client)/client-guard";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/app/page-header";
import { UserAvatar } from "@/components/app/user-avatar";
import { PasswordForm } from "@/components/app/settings-forms";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata: Metadata = { title: "حساب من" };

export default async function ClientAccountPage() {
  const { user } = await requireClientUser();
  const userMeta = await db.user.findUnique({
    where: { id: user.id },
    select: {
      jobTitle: true,
      avatarFile: { select: { id: true, deletedAt: true } },
    },
  });

  const avatarUrl =
    userMeta?.avatarFile && !userMeta.avatarFile.deletedAt
      ? `/api/files/${userMeta.avatarFile.id}`
      : null;

  return (
    <div className="space-y-5">
      <PageHeader
        group="client"
        title="حساب من"
        description="مشخصات حساب شما و تغییر رمز عبور در همین صفحه انجام می‌شود."
      />

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <UserCircle className="h-4 w-4 text-primary" aria-hidden="true" />
            مشخصات من
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-4 rounded-[10px] border border-border/70 bg-muted/30 p-4">
            <UserAvatar name={user.name} id={user.id} imageUrl={avatarUrl} size="xl" />
            <div className="min-w-0 space-y-1">
              <p className="text-base font-bold">{user.name}</p>
              <p className="text-sm text-muted-foreground" dir="ltr">
                {user.email}
              </p>
              <p className="text-xs text-muted-foreground">
                {userMeta?.jobTitle?.trim() ? userMeta.jobTitle : "کارفرما"}
              </p>
            </div>
          </div>
          <p className="text-xs leading-6 text-muted-foreground">
            برای تغییر نام یا تصویر حساب، از صفحهٔ مشخصات استفاده کنید.
          </p>
          <Button asChild variant="outline" size="sm">
            <Link href="/settings?tab=profile">
              <Settings className="ml-1.5 h-3.5 w-3.5" aria-hidden="true" />
              ویرایش مشخصات و تصویر
            </Link>
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <KeyRound className="h-4 w-4 text-primary" aria-hidden="true" />
            تغییر رمز عبور
          </CardTitle>
        </CardHeader>
        <CardContent>
          <PasswordForm />
        </CardContent>
      </Card>
    </div>
  );
}
