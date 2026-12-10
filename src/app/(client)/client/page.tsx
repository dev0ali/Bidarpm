// BDR-169-37 (v1.6.9): خانهٔ پنل کارفرما «پروژه‌های من»
// هر پروژه = یک کارت با دقیقاً ۵ مورد: نام، وضعیت به زبان ساده، درصد پیشرفت،
// نقطهٔ عطف بعدی با تاریخ شمسی و «آخرین به‌روزرسانی».
// درصد پیشرفت همان تعریف تب «خلاصه» پروژه است: calcProgress روی همان شمارش موارد
// (بدون موارد لغوشده/برنامه‌نشده/بخش بزرگ/موارد خرد و موارد خصوصی) — BDR-17.

import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Flag, Hourglass, Send } from "lucide-react";
import { requireClientUser } from "@/app/(client)/client-guard";
import { db } from "@/lib/db";
import { calcProgress, CLIENT_PROJECT_STATUS_VIEW } from "@/lib/constants";
import { computeProjectTaskProgress, pickNextUpcomingMilestone } from "@/lib/dashboard-helpers";
import { EmptyState } from "@/components/app/empty-state";
import { KpiCard } from "@/components/app/kpi-card";
import { PageHeader } from "@/components/app/page-header";
import { ProjectCard } from "@/components/app/project-card";
import { QuickRequestForm } from "@/components/app/quick-request-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { APP_TIMEZONE, faNum, formatDate, formatRelative } from "@/lib/format";

const faHeroDate = new Intl.DateTimeFormat("fa-IR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: APP_TIMEZONE,
});

export const metadata: Metadata = { title: "پروژه‌های من" };

export default async function ClientHomePage() {
  const { user, clientScopes } = await requireClientUser();
  const projectIds = clientScopes.map((scope) => scope.projectId);

  const projects = projectIds.length
    ? await db.project.findMany({
        where: { id: { in: projectIds }, status: { not: "ARCHIVED" } },
        orderBy: { updatedAt: "desc" },
        select: {
          id: true,
          name: true,
          status: true,
          phase: true,
          color: true,
          deadline: true,
          updatedAt: true,
          tasks: {
            where: { isPrivate: false },
            select: {
              id: true,
              title: true,
              status: true,
              type: true,
              parentTaskId: true,
              isPrivate: true,
              dueDate: true,
            },
          },
          milestones: {
            where: { isPrivate: false, status: { not: "COMPLETED" } },
            select: { id: true, title: true, dueDate: true },
          },
          conversations: {
            where: { status: "WAITING_CLIENT" },
            select: { id: true },
          },
          documents: {
            where: { isPublished: true, updatedAt: { gte: new Date(Date.now() - 7 * 86_400_000) } },
            select: { id: true },
          },
        },
      })
    : [];

  // BDR-169-47 §2: سه KPI خانهٔ کارفرما — منتظر پاسخ شما، درخواست‌های در حال بررسی، اسناد منتشرشدهٔ جدید.
  const ideasInReview = projectIds.length
    ? await db.idea.count({
        where: {
          projectId: { in: projectIds },
          createdById: user.id,
          isChangeRequest: true,
          status: { in: ["NEW", "REVIEWING", "NEEDS_INFO"] },
        },
      })
    : 0;
  const waitingTotal = projects.reduce((sum, p) => sum + p.conversations.length, 0);
  const newDocumentsTotal = projects.reduce((sum, p) => sum + p.documents.length, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        group="client"
        title={`سلام، ${user.name}`}
        description={`${faHeroDate.format(new Date())} — وضعیت پروژه‌های خود را اینجا ببینید.`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {waitingTotal > 0 && (
              <Button asChild variant="outline" size="sm">
                <Link href="/client/messages">
                  <Hourglass className="ml-1 h-3.5 w-3.5" />
                  {faNum(waitingTotal)} پیام منتظر پاسخ شما
                </Link>
              </Button>
            )}
            {/* BDR-169-37 §4: دکمهٔ اصلی صفحه «ثبت درخواست» است */}
            <Button asChild size="sm">
              <Link href="#new-request">
                <Send className="ml-1 h-3.5 w-3.5" />
                ثبت درخواست
              </Link>
            </Button>
          </div>
        }
      />

      {/* توضیح محدوده دید کارفرما به زبان ساده */}
      <p className="rounded-xl border border-border/80 bg-muted/30 px-4 py-2.5 text-xs leading-6 text-muted-foreground">
        اینجا فقط وضعیت پیشرفت، تحویل‌های مهم و مواردی را می‌بینید که نیاز به تأیید یا پاسخ شما دارد؛ کارهای داخلی تیم فنی نمایش داده نمی‌شوند.
      </p>

      {/* BDR-169-47 §2: سه KPI خانهٔ کارفرما با KpiCard — به زبان کارفرما */}
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-3">
        <KpiCard
          icon={<Hourglass className="h-5 w-5" />}
          label="منتظر پاسخ شما"
          value={faNum(waitingTotal)}
          meaning="پیام‌هایی که پاسخ شما را می‌خواهند"
          href="/client/messages"
        />
        <KpiCard
          icon={<Send className="h-5 w-5" />}
          label="درخواست‌های در حال بررسی"
          value={faNum(ideasInReview)}
          meaning="درخواست‌هایی که ثبت کرده‌اید و هنوز نتیجه نگرفته‌اند"
          href="#new-request"
        />
        <KpiCard
          icon={<Flag className="h-5 w-5" />}
          label="اسناد منتشرشدهٔ جدید"
          value={faNum(newDocumentsTotal)}
          meaning="اسناد تازه‌منتشرشدهٔ پروژه‌های شما در هفتهٔ گذشته"
        />
      </div>

      {projects.length === 0 ? (
        <EmptyState
          title="هنوز به پروژه‌ای دعوت نشده‌اید"
          description="وقتی مدیر پروژه شما را به پروژه‌ای اضافه کند، وضعیت و اطلاعات منتشرشدهٔ آن اینجا نمایش داده می‌شود."
        />
      ) : (
        <ul className="grid gap-4 xl:grid-cols-2">
          {projects.map((project) => {
            // همان شمارش تب «خلاصه» پروژه برای کارفرما (BDR-17):
            // موارد لغوشده، برنامه‌نشده، بخش بزرگ، موارد خرد و خصوصی شمرده نمی‌شوند.
            const progressCounts = computeProjectTaskProgress(project.tasks, {
              forClient: true,
            });
            return (
              <li key={project.id} className="h-full">
                {/* BDR-169-47 §1: همان کامپوننت کارت پروژه با مخاطب کارفرما */}
                <ProjectCard
                  audience="client"
                  hrefBase="/client/projects"
                  className="h-full"
                  project={{
                    id: project.id,
                    name: project.name,
                    description: null,
                    status: project.status,
                    phase: project.phase,
                    color: project.color,
                    deadline: project.deadline,
                    updatedAt: project.updatedAt,
                    clientName: null,
                  }}
                  done={progressCounts.done}
                  active={progressCounts.active}
                />
              </li>
            );
          })}
        </ul>
      )}

      {/* BDR-169-37 §4: فرم واحد ثبت درخواست با دکمهٔ اصلی «ثبت درخواست» */}
      <Card id="new-request" className="scroll-mt-24">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Send className="h-4 w-4 text-primary" />
            ثبت درخواست
          </CardTitle>
          <p className="text-sm text-muted-foreground">
            مشکل، تغییر یا سؤال خود را بنویسید؛ مدیر پروژه آن را بررسی می‌کند و نتیجه را همین‌جا
            می‌بینید.
          </p>
        </CardHeader>
        <CardContent>
          <QuickRequestForm
            projects={projects.map((p) => ({ id: p.id, name: p.name }))}
          />
        </CardContent>
      </Card>
    </div>
  );
}
