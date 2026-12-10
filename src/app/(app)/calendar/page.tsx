import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays } from "lucide-react";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { getUserProjectScopes } from "@/lib/access";
import { resolveTeamScopesBatch } from "@/lib/team-scope";
import { can } from "@/lib/project-roles";
import { APP_TIMEZONE, daysUntil } from "@/lib/format";
import { PAGE_SUBTITLES } from "@/lib/constants";
import { PageHeader } from "@/components/app/page-header";
import { CalendarTab, type CalendarEvent } from "@/components/app/project/calendar-tab";
import { EmptyState } from "@/components/app/empty-state";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "تقویم پروژه‌ها" };

/**
 * BDR-169-55: تقویم یکپارچه — باکس سربرگ، سه KPI و گرید ماهانهٔ شمسی شنبه‌شروع.
 * KPIها و «برنامهٔ پیش‌رو» در CalendarTab هستند تا با داشبورد هم‌قالب بمانند.
 */
export default async function GlobalCalendarPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string }>;
}) {
  const user = await requireUser();
  const sp = await searchParams;
  const scopes = await getUserProjectScopes(user.id);
  const scopeByProject = new Map(scopes.map((scope) => [scope.projectId, scope]));

  const teamScopes = new Map(
    (await resolveTeamScopesBatch(user.id, scopes.map((scope) => scope.projectId))).entries()
  );

  const projects = await db.project.findMany({
    where: {
      status: { not: "ARCHIVED" },
      id: { in: scopes.map((scope) => scope.projectId) },
    },
    select: {
      id: true,
      name: true,
      deadline: true,
      tasks: {
        where: {
          dueDate: { not: null },
          type: { not: "EPIC" },
          parentTaskId: null,
        },
        select: {
          id: true,
          title: true,
          status: true,
          dueDate: true,
          isPrivate: true,
          owningTeamId: true,
          // BDR-169-72 §2 (v1.6.9.8): هم‌خوانی شمارندهٔ «موعد عقب‌افتاده» با KPI «دیررس» داشبورد.
          assigneeId: true,
        },
      },
      milestones: {
        where: { dueDate: { not: null } },
        select: { id: true, title: true, status: true, dueDate: true, isPrivate: true },
      },
      releases: {
        select: { id: true, version: true, title: true, status: true, targetDate: true, publishedAt: true },
      },
      events: {
        select: { id: true, title: true, eventDate: true },
      },
    },
  });

  const events: CalendarEvent[] = [];
  for (const p of projects) {
    const scope = scopeByProject.get(p.id);
    if (!scope) continue;
    // محدودهٔ تیمی (v1.6.7): وظایف فقط از تیم‌های مجاز کاربر
    const teamScope = teamScopes.get(p.id);
    if (teamScope && teamScope.mode === "TEAMS") {
      const allowed = new Set(teamScope.teamIds);
      p.tasks = p.tasks.filter(
        (t) => t.owningTeamId && allowed.has(t.owningTeamId)
      );
    }
    const canSeePrivate = can(scope.role, "viewPrivate");
    const projectPath = can(scope.role, "manageContent")
      ? `/projects/${p.id}`
      : `/client/projects/${p.id}`;
    if (p.deadline) {
      events.push({
        id: `dl-${p.id}`,
        title: "موعد تحویل پروژه",
        projectName: p.name,
        date: p.deadline,
        href: `${projectPath}?tab=overview`,
        kind: "deadline",
        isCompleted: false,
      });
    }
    for (const m of p.milestones) {
      if (!m.dueDate || (m.isPrivate && !canSeePrivate)) continue;
      events.push({
        id: m.id,
        title: m.title,
        projectName: p.name,
        date: m.dueDate,
        href: `${projectPath}?tab=roadmap`,
        kind: "milestone",
        isCompleted: m.status === "COMPLETED",
      });
    }
    for (const t of p.tasks) {
      if (!t.dueDate || (t.isPrivate && !canSeePrivate)) continue;
      events.push({
        id: t.id,
        title: t.title,
        projectName: p.name,
        date: t.dueDate,
        href: `${projectPath}?tab=tasks&task=${t.id}`,
        kind: "task",
        isCompleted:
          t.status === "COMPLETED" ||
          t.status === "DONE" ||
          t.status === "CANCELLED" ||
          t.status === "CANCELED",
        // BDR-169-72 §2 (v1.6.9.8): مسئول انجام برای شمارش «موعد عقب‌افتاده».
        assigneeId: t.assigneeId,
      });
    }
    for (const r of p.releases) {
      const dt = r.targetDate ?? r.publishedAt;
      if (!dt) continue;
      if (r.status !== "PUBLISHED" && !can(scope.role, "manageContent")) continue;
      events.push({
        id: r.id,
        title: `${r.version} — ${r.title}`,
        projectName: p.name,
        date: dt,
        href: `${projectPath}?tab=logs`,
        kind: "release",
        isCompleted: r.status === "PUBLISHED",
      });
    }
    for (const ev of p.events) {
      events.push({
        id: ev.id,
        title: ev.title,
        projectName: p.name,
        date: ev.eventDate,
        href: `${projectPath}?tab=roadmap&section=calendar`,
        kind: "event",
      });
    }
  }

  // BDR-169-55 §2 + BDR-169-72 §2 (v1.6.9.8): «موعد عقب‌افتاده» تقویم = همان تعریف KPI
  // «دیررس» داشبورد — فقط وظایف خودِ کاربر (مسئول انجام)، باز و گذشته، در پروژه‌های مجاز.
  const now = new Date();
  const overdueCount = events.filter((e) => {
    const d = daysUntil(e.date, now, APP_TIMEZONE);
    return (
      d !== null &&
      d < 0 &&
      !e.isCompleted &&
      e.kind === "task" &&
      e.assigneeId === user.id
    );
  }).length;

  return (
    <div className="space-y-6">
      <PageHeader
        group="work"
        scope="تقویم یکپارچه · همهٔ پروژه‌ها"
        title="تقویم یکپارچه پروژه‌ها"
        description={PAGE_SUBTITLES.calendar}
        actions={
          <Button asChild size="sm" variant="outline" className="whitespace-nowrap shrink-0 rounded-xl">
            <Link href="/tasks">وظایف همهٔ پروژه‌ها</Link>
          </Button>
        }
      />

      {projects.length === 0 ? (
        <EmptyState
          icon={<CalendarDays className="h-5 w-5" />}
          title="پروژه فعالی برای نمایش در تقویم وجود ندارد"
          description="پس از ایجاد پروژه و ثبت سررسید وظایف یا نقاط عطف، تقویم یکپارچه اینجا پر می‌شود."
          action={
            <Button asChild size="sm">
              <Link href="/projects/new">ساخت پروژه جدید</Link>
            </Button>
          }
        />
      ) : (
        <CalendarTab
          month={sp.month}
          events={events}
          canManage={false}
          monthHrefPrefix="/calendar"
          overdueCount={overdueCount}
        />
      )}
    </div>
  );
}
