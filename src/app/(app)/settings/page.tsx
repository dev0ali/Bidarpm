import type { Metadata } from "next";
import Link from "next/link";
import { Sparkles, KeyRound, Clock, ShieldCheck, Database } from "lucide-react";
import { requireUser } from "@/lib/session";
import { getUserProjectScopes } from "@/lib/access";
import { can } from "@/lib/project-roles";
import { PageHeader } from "@/components/app/page-header";
import { PasswordForm } from "@/components/app/settings-forms";
import { ProfileForm } from "@/components/app/profile-form";
import { CompactModeToggle } from "@/components/app/compact-mode-toggle";
import { UserAvatar } from "@/components/app/user-avatar";
import { AvatarUpload } from "@/components/app/avatar-upload";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { APP_TIMEZONE } from "@/lib/format";
import { getStorageStatus } from "@/lib/db-writable";
import { db } from "@/lib/db";
import { parseNotificationPrefs } from "@/lib/notification-prefs";
import { NotificationPrefsCard } from "@/components/app/notification-prefs-card";
import { AiToggle } from "@/components/app/ai-toggle";
import { GeminiCheckButton } from "@/components/app/gemini-check-button";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "تنظیمات" };

/** BDR-169-09: تنظیمات و پروفایل در یک صفحه با سه زیربخش (مشخصات / امنیت / اعلان‌ها). */
type SettingsTab = "profile" | "security" | "notifications";

const SETTINGS_TABS: { key: SettingsTab; label: string }[] = [
  { key: "profile", label: "مشخصات" },
  { key: "security", label: "امنیت" },
  { key: "notifications", label: "اعلان‌ها" },
];

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const user = await requireUser();
  const requested = (await searchParams).tab;
  const tab: SettingsTab = SETTINGS_TABS.some((t) => t.key === requested)
    ? (requested as SettingsTab)
    : "profile";

  const projectScopes = await getUserProjectScopes(user.id);
  const isDeveloper =
    user.globalRole === "SITE_ADMIN" ||
    projectScopes.some((scope) => can(scope.role, "manageContent"));
  const geminiConnected = Boolean(process.env.GEMINI_API_KEY);
  const githubToken = Boolean(process.env.GITHUB_TOKEN);
  const prefsRole =
    (projectScopes.length > 0 &&
      !projectScopes.some((scope) => can(scope.role, "manageContent"))) ||
    (projectScopes.length === 0 && user.role === "CLIENT")
      ? "CLIENT"
      : "DEVELOPER";
  // وضعیت واقعی ذخیره‌سازی از بررسی زندهٔ زمان اجرا — نه مقدار ثابت.
  const storageStatus = getStorageStatus();
  const me = await db.user.findUnique({
    where: { id: user.id },
    select: {
      name: true,
      email: true,
      username: true,
      displayName: true,
      jobTitle: true,
      bio: true,
      departmentId: true,
      notificationPrefsJson: true,
      avatarFile: { where: { deletedAt: null }, select: { id: true } },
    },
  });
  const notificationPrefs = parseNotificationPrefs(me?.notificationPrefsJson);
  const teams = await db.team.findMany({
    where: { isActive: true },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        title="تنظیمات"
        description="مشخصات حساب، امنیت و ترجیحات اعلان‌های شما در همین صفحه مدیریت می‌شود."
      />

      <nav aria-label="بخش‌های تنظیمات" className="mb-6 flex flex-wrap gap-2">
        {SETTINGS_TABS.map((t) => (
          <Link
            key={t.key}
            href={`/settings?tab=${t.key}`}
            aria-current={t.key === tab ? "page" : undefined}
            className={cn(
              "min-h-[40px] rounded-xl border px-4 py-2 text-sm font-medium transition-colors",
              t.key === tab
                ? "border-primary/30 bg-primary/10 text-primary"
                : "border-border text-muted-foreground hover:bg-muted hover:text-foreground"
            )}
          >
            {t.label}
          </Link>
        ))}
      </nav>

      {tab === "profile" && (
        <div className="grid gap-4 lg:grid-cols-3">
          <Card className="lg:col-span-1">
            <CardContent className="flex flex-col items-center gap-3 p-6 text-center">
              <UserAvatar
                name={me?.displayName || me?.name || user.name}
                imageUrl={me?.avatarFile ? `/api/files/${me.avatarFile.id}` : undefined}
                size="lg"
              />
              <AvatarUpload />
              <div>
                <p className="text-base font-semibold">{me?.displayName || me?.name}</p>
                {me?.jobTitle && (
                  <p className="mt-1 text-xs text-muted-foreground">{me.jobTitle}</p>
                )}
                {me?.username && (
                  <p className="mt-1 text-xs text-muted-foreground" dir="ltr">
                    @{me.username}
                  </p>
                )}
                <p className="mt-2 text-xs text-muted-foreground" dir="ltr">
                  {user.email}
                </p>
              </div>
              {me?.bio && (
                <p className="border-t pt-3 text-xs leading-6 text-muted-foreground">
                  {me.bio}
                </p>
              )}
            </CardContent>
          </Card>
          <Card className="lg:col-span-2">
            <CardContent className="space-y-6 p-6">
              <CompactModeToggle />
              <ProfileForm
                initial={{
                  displayName: me?.displayName ?? "",
                  username: me?.username ?? "",
                  jobTitle: me?.jobTitle ?? "",
                  bio: me?.bio ?? "",
                  departmentId: me?.departmentId ?? "",
                }}
                teams={teams}
              />
            </CardContent>
          </Card>
        </div>
      )}

      {tab === "security" && (
        <div className="max-w-xl">
          <PasswordForm />
        </div>
      )}

      {tab === "notifications" && (
        <NotificationPrefsCard
          initialPrefs={notificationPrefs}
          userRole={prefsRole}
        />
      )}

      {isDeveloper && (
        <section className="mt-8 space-y-4">
          <h2 className="text-sm font-semibold text-muted-foreground">
            ابزار و اتصال‌های توسعه‌دهنده
          </h2>
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Sparkles className="h-4 w-4 text-primary" />
                  دستیار هوشمند (Gemini)
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium">امکان ساخت پیش‌نویس با هوش مصنوعی</p>
                    <p className="text-xs text-muted-foreground">
                      خروجی همیشه قابل ویرایش است و بدون تأیید شما منتشر نمی‌شود.
                    </p>
                  </div>
                  <AiToggle defaultEnabled={user.aiEnabled} />
                </div>
                <div className="flex items-center gap-2 text-sm">
                  <Badge variant={geminiConnected ? "default" : "outline"}>
                    {geminiConnected ? "کلید تنظیم شده" : "کلید تنظیم نشده"}
                  </Badge>
                  <span className="text-xs text-muted-foreground">
                    وضعیت سمت سرور: {geminiConnected ? "اتصال آماده" : "متصل نیست"}
                  </span>
                </div>
                <GeminiCheckButton />
                <p className="rounded-lg bg-muted p-3 text-xs leading-6 text-muted-foreground">
                  هنگام استفاده از دستیار هوشمند، فقط خلاصهٔ متنی محدود و لازمِ همان بخش ارسال می‌شود؛ کلید{" "}
                  <code dir="ltr">GEMINI_API_KEY</code> در سرور نگهداری می‌شود و هرگز به مرورگر فرستاده نمی‌شود.
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <KeyRound className="h-4 w-4" />
                  اتصال‌های سرور
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span>توکن GitHub (برای Sync)</span>
                  <Badge variant={githubToken ? "default" : "outline"}>
                    {githubToken ? "تنظیم شده" : "تنظیم نشده"}
                  </Badge>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1">
                    <Clock className="h-4 w-4 text-muted-foreground" />
                    منطقهٔ زمانی
                  </span>
                  <Badge variant="outline">{APP_TIMEZONE}</Badge>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1">
                    <ShieldCheck className="h-4 w-4 text-muted-foreground" />
                    رمز عبور
                  </span>
                  <Badge variant="outline">رمزنگاری‌شده در سرور</Badge>
                </div>
                <p className="rounded-lg bg-muted p-3 text-xs leading-6 text-muted-foreground">
                  توکن GitHub فقط برای همگام‌سازی مخازن در سرور استفاده می‌شود و هرگز در رابط کاربری نمایش داده نمی‌شود.
                </p>
              </CardContent>
            </Card>

            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Database className="h-4 w-4 text-primary" />
                  سلامت ذخیره‌سازی اطلاعات
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span>وضعیت ذخیره‌سازی دیتابیس</span>
                  <Badge
                    variant={
                      storageStatus.level === "persistent"
                        ? "default"
                        : storageStatus.level === "temporary"
                          ? "outline"
                          : "destructive"
                    }
                  >
                    {storageStatus.label}
                  </Badge>
                </div>
                <p className="text-xs leading-6 text-muted-foreground">
                  {storageStatus.detail}
                </p>
                <p className="rounded-lg bg-muted p-3 text-xs leading-6 text-muted-foreground">
                  در حال حاضر پایگاه داده به‌صورت پایدار ذخیره و آمادهٔ پشتیبان‌گیری منظم است. در صورت بروز هرگونه خطا در ثبت تغییرات، هشدار شفاف نمایش داده می‌شود.
                </p>
              </CardContent>
            </Card>
          </div>
        </section>
      )}
    </div>
  );
}
