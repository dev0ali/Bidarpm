import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { PageHeader } from "@/components/app/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { UserAvatar } from "@/components/app/user-avatar";

export const metadata: Metadata = { title: "در انتظار تعیین نقش" };

/**
 * صفحهٔ توضیح عضوِ بدون نقش — BDR-03:
 * عضو پروژه که هنوز نقش ندارد، محتوای پروژه را نمی‌بیند؛ اما دلیل، مسئول رسیدگی و قدم بعدی را می‌فهمد.
 */
export default async function PendingRolePage({
  searchParams,
}: {
  searchParams: Promise<{ project?: string }>;
}) {
  await requireUser();
  const projectId = ((await searchParams).project ?? "").trim();

  // فقط نام پروژه و مدیران آن نمایش داده می‌شود؛ محتوای پروژه افشا نمی‌شود.
  const project = projectId
    ? await db.project.findUnique({
        where: { id: projectId },
        select: {
          name: true,
          members: {
            where: { isActive: true, role: "PROJECT_MANAGER" },
            take: 3,
            select: {
              user: {
                select: { id: true, name: true, displayName: true, jobTitle: true },
              },
            },
          },
        },
      })
    : null;

  return (
    <>
      <PageHeader
        title="در انتظار تعیین نقش"
        description="عضویت شما ثبت شده، اما تا تعیین نقش پروژه‌ای به محتوای پروژه دسترسی ندارید."
      />
      <div className="mx-auto max-w-xl space-y-5">
        <Card>
          <CardContent className="space-y-4 p-6">
            <Alert>
              <AlertDescription className="leading-7">
                {project
                  ? `عضویت شما در پروژهٔ «${project.name}» فعال است، اما نقش پروژه‌ای شما هنوز تعیین نشده است. تا آن زمان محتوای پروژه برای شما نمایش داده نمی‌شود.`
                  : "عضویت شما فعال است، اما نقش پروژه‌ای شما هنوز تعیین نشده است. تا آن زمان محتوای پروژه برای شما نمایش داده نمی‌شود."}
              </AlertDescription>
            </Alert>

            {project && project.members.length > 0 ? (
              <div>
                <p className="text-sm font-medium">مسئول رسیدگی (مدیران پروژه):</p>
                <ul className="mt-2 space-y-2">
                  {project.members.map((m) => (
                    <li
                      key={m.user.id}
                      className="flex items-center gap-2 rounded-lg border bg-muted/30 px-3 py-2 text-sm"
                    >
                      <UserAvatar name={m.user.displayName || m.user.name} size="xs" />
                      <span>{m.user.displayName || m.user.name}</span>
                      {m.user.jobTitle ? (
                        <span className="text-xs text-muted-foreground">
                          ({m.user.jobTitle})
                        </span>
                      ) : null}
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-xs leading-6 text-muted-foreground">
                  قدم بعدی با مسئول بالا است: از او بخواهید از تب «اعضا و نقش‌ها» نقش شما را
                  (مدیر پروژه، مجری یا ناظر) تعیین کند. پس از آن این صفحه به‌روزرسانی می‌شود.
                </p>
              </div>
            ) : (
              <p className="text-sm leading-7 text-muted-foreground">
                قدم بعدی با مدیر پروژه است: از او بخواهید نقش شما را در تب «اعضا و نقش‌ها»
                تعیین کند. پس از آن به صفحهٔ پروژه دسترسی خواهید داشت.
              </p>
            )}

            <div className="flex flex-col gap-2 sm:flex-row">
              <Button asChild className="flex-1">
                <Link href="/dashboard">بازگشت به داشبورد</Link>
              </Button>
              <Button asChild variant="outline" className="flex-1">
                <Link href="/projects">فهرست پروژه‌ها</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
