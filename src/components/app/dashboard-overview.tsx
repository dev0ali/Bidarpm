"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Hourglass, ListTodo, Clock3, FolderKanban } from "lucide-react";
import {
  ACTION_CATEGORY_LABEL,
  type DashboardActionCategory,
  type DashboardData,
} from "@/lib/dashboard-data";
import { DASHBOARD_KPI, DASHBOARD_STATUS_MESSAGE, UPCOMING_SECTION } from "@/lib/constants";
import { faNum, formatJalaliLong } from "@/lib/format";
import { PageHeaderBox } from "@/components/app/page-header";
import { KpiCard } from "@/components/app/kpi-card";
import { ProjectCard } from "@/components/app/project-card";
import { UpcomingTimeline } from "@/components/app/upcoming-timeline";
import { OverdueBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { cn } from "@/lib/utils";

/** فیلترهای پایهٔ طرح (همیشه نمایش) — دسته‌های «پیگیری» و «مدیریت» فقط وقتی داده دارند می‌آیند (§3) */
const BASE_CATEGORIES: DashboardActionCategory[] = ["REVIEW", "REPLY", "APPROVE", "FIX"];
const CONDITIONAL_CATEGORIES: DashboardActionCategory[] = ["FOLLOWUP", "ADMIN"];

/** حداکثر ردیف‌های اقدام در داشبورد */
const MAX_ACTION_ROWS = 5;

/**
 * داشبورد (طرح UX-Pilot 12-10-26 با اصلاحات گزارش):
 * سربرگ با «شروع رسیدگی» (بنفش؛ فقط «ایجاد جدید» سایدبار زرد است — §6) ← چهار KPI ←
 * «اقدام‌های من» با فیلترهای دسته (§2/§3) در کنار «برنامهٔ پیش‌رو» (§7) ← پروژه‌های من (§5).
 * عدد اقدام‌ها فقط در KPI، جملهٔ سربرگ و لینک پایین باکس می‌آید — عنوان باکس بدون عدد (§2).
 */
export function DashboardOverview({
  user,
  data,
}: {
  user: { id: string; name: string };
  data: DashboardData;
}) {
  const [category, setCategory] = useState<"ALL" | DashboardActionCategory>("ALL");

  const totalActions = data.actionCenter.length;
  const firstAction = data.actionCenter[0];

  const counts = useMemo(() => {
    const result: Record<"ALL" | DashboardActionCategory, number> = {
      ALL: totalActions,
      REVIEW: 0,
      REPLY: 0,
      APPROVE: 0,
      FIX: 0,
      FOLLOWUP: 0,
      ADMIN: 0,
    };
    for (const item of data.actionCenter) result[item.category] += 1;
    return result;
  }, [data.actionCenter, totalActions]);

  const visibleCategories = useMemo(
    () => [
      ...BASE_CATEGORIES,
      ...CONDITIONAL_CATEGORIES.filter((key) => counts[key] > 0),
    ],
    [counts]
  );

  const filteredActions = useMemo(
    () =>
      category === "ALL"
        ? data.actionCenter
        : data.actionCenter.filter((item) => item.category === category),
    [data.actionCenter, category]
  );

  // «برنامهٔ پیش‌رو»: دیررس + هفت روز آینده (لیست از داده مرتب شده: دیررس اول)
  const upcomingItems = useMemo(
    () => data.upcomingTasks.filter((item) => item.overdue || item.daysLeft <= 7),
    [data.upcomingTasks]
  );

  // §2: جملهٔ سربرگ — «N اقدام در انتظار شماست.» (عدد یک‌بار در جمله)
  let heroMessage: string;
  if (totalActions > 0) {
    heroMessage = DASHBOARD_STATUS_MESSAGE.hasPending(faNum(totalActions));
  } else if (data.kpis.myOverdueTasks > 0) {
    heroMessage = DASHBOARD_STATUS_MESSAGE.onlyOverdue(faNum(data.kpis.myOverdueTasks));
  } else if (data.projects.length === 0) {
    heroMessage = "به فضای کاری بیدار خوش آمدید؛ پس از عضویت در پروژه، نمای یکپارچه شما اینجا نمایش داده می‌شود.";
  } else {
    heroMessage = DASHBOARD_STATUS_MESSAGE.allClear;
  }

  // حداکثر ۳ کارت پروژه، مرتب بر اساس آخرین فعالیت کاربر
  const dashboardProjects = useMemo(
    () =>
      [...data.projects]
        .sort(
          (a, b) =>
            (b.lastActivityAt ? new Date(b.lastActivityAt).getTime() : 0) -
            (a.lastActivityAt ? new Date(a.lastActivityAt).getTime() : 0)
        )
        .slice(0, 3),
    [data.projects]
  );

  return (
    <div className="space-y-6">
      <PageHeaderBox
        group="dashboard"
        scope={formatJalaliLong(data.now)}
        title={`سلام، ${user.name}`}
        description={heroMessage}
        actions={
          <>
            {/* §6: دکمهٔ ثانویهٔ بنفش — اولین اقدام مهم را باز می‌کند */}
            {firstAction && (
              <Button asChild size="sm" className="shrink-0 whitespace-nowrap rounded-xl">
                <Link href={firstAction.href}>شروع رسیدگی</Link>
              </Button>
            )}
            <Button asChild variant="outline" size="sm" className="shrink-0 whitespace-nowrap rounded-xl">
              <Link href="/projects">همهٔ پروژه‌ها</Link>
            </Button>
          </>
        }
      />

      {data.clientProjectCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/25 bg-primary/5 px-4 py-3">
          <p className="text-sm leading-6">
            شما در {faNum(data.clientProjectCount)} پروژه نمای محدود (کارفرما/نظارت) دارید.
            مجوز پروژه‌ای شما در هر پروژه مستقل است و به بقیه سرایت نمی‌کند.
          </p>
          <Button asChild size="sm" variant="outline">
            <Link href="/client">نمای کارفرما</Link>
          </Button>
        </div>
      )}

      {/* چهار KPI در یک ردیف دسکتاپ */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          icon={<Hourglass className="h-5 w-5" />}
          label={DASHBOARD_KPI.pendingActions.label}
          value={faNum(totalActions)}
          meaning={DASHBOARD_KPI.pendingActions.meaning}
          href="#action-center"
          tone="purple"
        />
        <KpiCard
          icon={<ListTodo className="h-5 w-5" />}
          label={DASHBOARD_KPI.myOpenTasks.label}
          value={faNum(data.kpis.myAssignedOpenTasks)}
          meaning={DASHBOARD_KPI.myOpenTasks.meaning}
          href="/tasks?assignee=me"
        />
        <KpiCard
          icon={<Clock3 className="h-5 w-5" />}
          label={DASHBOARD_KPI.overdue.label}
          value={faNum(data.kpis.myOverdueTasks)}
          meaning={
            data.kpis.myOverdueTasks > 0
              ? DASHBOARD_KPI.overdue.hasItems
              : DASHBOARD_KPI.overdue.clear
          }
          href="/tasks?assignee=me&overdue=1"
          tone={data.kpis.myOverdueTasks > 0 ? "warn" : "neutral"}
        />
        <KpiCard
          icon={<FolderKanban className="h-5 w-5" />}
          label={DASHBOARD_KPI.activeProjects.label}
          value={faNum(data.kpis.activeProjects)}
          meaning={DASHBOARD_KPI.activeProjects.meaning}
          href="/projects?status=active"
        />
      </div>

      {/* «اقدام‌های من» در کنار «برنامهٔ پیش‌رو» */}
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
        <section id="action-center" aria-labelledby="action-center-title" className="scroll-mt-24">
          <Card className="gap-0 rounded-2xl border-primary/25 py-0 shadow-sm">
            <CardHeader className="space-y-2 pb-3 pt-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  {/* §2: عنوان باکس بدون عدد */}
                  <h2 id="action-center-title" className="text-h2 font-semibold">
                    اقدام‌های من
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    {DASHBOARD_KPI.pendingActions.meaning}
                  </p>
                </div>
              </div>
              <div
                className="flex flex-wrap gap-1.5"
                role="tablist"
                aria-label="دسته‌بندی اقدام‌های من"
              >
                <FilterChip
                  active={category === "ALL"}
                  onClick={() => setCategory("ALL")}
                  label="همه"
                />
                {visibleCategories.map((key) => (
                  <FilterChip
                    key={key}
                    active={category === key}
                    onClick={() => setCategory(key)}
                    label={ACTION_CATEGORY_LABEL[key]}
                  />
                ))}
              </div>
            </CardHeader>
            <CardContent className="pb-4">
              {totalActions === 0 ? (
                <p
                  className="flex items-center gap-2 px-1 py-2 text-sm text-muted-foreground"
                  role="status"
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-status-completed-fg" aria-hidden="true" />
                  اقدامی منتظر شما نیست — همه‌چیز به‌روز است.
                </p>
              ) : filteredActions.length === 0 ? (
                <p className="px-1 py-2 text-sm text-muted-foreground" role="status">
                  در دستهٔ «{category === "ALL" ? "همه" : ACTION_CATEGORY_LABEL[category]}» موردی باقی نمانده است.
                </p>
              ) : (
                <ul className="divide-y divide-border/70">
                  {filteredActions.slice(0, MAX_ACTION_ROWS).map((item) => (
                    <ActionRow key={item.id} item={item} />
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
          {/* §2: عدد فقط در لینک پایین */}
          {totalActions > 0 && (
            <Link
              href="/tasks?assignee=me"
              className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
            >
              مشاهدهٔ همهٔ {faNum(totalActions)} اقدام
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          )}
        </section>

        <section aria-labelledby="upcoming-heading" className="min-w-0">
          <h2 id="upcoming-heading" className="sr-only">
            {UPCOMING_SECTION.title}
          </h2>
          <UpcomingTimeline items={upcomingItems} />
        </section>
      </div>

      {data.projects.length === 0 ? (
        <section className="space-y-3">
          <h2 className="text-h2 font-semibold">پروژه‌های من</h2>
          <p className="rounded-xl border border-dashed border-border/80 bg-card/60 px-4 py-3 text-sm text-muted-foreground" role="status">
            هنوز در پروژه‌ای عضو نیستید.
            {data.canCreateProject ? " اولین پروژه را بسازید." : ""}
          </p>
          {data.canCreateProject && (
            <Button asChild size="sm">
              <Link href="/projects/new">ایجاد اولین پروژه</Link>
            </Button>
          )}
        </section>
      ) : (
        <section aria-labelledby="my-projects-heading" className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 id="my-projects-heading" className="text-h2 font-semibold">
              پروژه‌های من
            </h2>
            <Link
              href="/projects"
              className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
            >
              مشاهدهٔ همه ({faNum(data.projects.length)})
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {dashboardProjects.map((p) => (
              <ProjectCard
                key={p.id}
                showMembers={false}
                project={{
                  id: p.id,
                  name: p.name,
                  description: p.description,
                  status: p.status,
                  phase: p.phase,
                  myRole: p.myRole,
                  color: p.color,
                  deadline: p.deadline,
                  updatedAt: p.lastActivityAt ?? new Date(),
                  clientName: p.clientName,
                  managerName: p.managerName,
                  lastActivityTitle: p.lastActivityTitle,
                  lastActivityAt: p.lastActivityAt,
                  health: p.health,
                }}
                done={p.done}
                active={p.active}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function FilterChip({
  active,
  onClick,
  label,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={cn(
        "rounded-full px-3 py-1.5 text-xs font-medium transition-colors",
        active
          ? "bg-primary text-primary-foreground"
          : "bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground"
      )}
    >
      {label}
    </button>
  );
}

function ActionRow({ item }: { item: DashboardData["actionCenter"][number] }) {
  return (
    <li className="py-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            {/* برچسب دسته — هم‌نام با فیلتر */}
            <span
              className={cn(
                "rounded-md px-1.5 py-0.5 text-xs font-medium",
                item.tone === "danger"
                  ? "bg-status-changes-bg text-feedback-error"
                  : item.tone === "warn"
                    ? "bg-status-waitingdata-bg text-status-waitingdata-fg"
                    : "bg-status-inprogress-bg text-status-inprogress-fg"
              )}
            >
              {item.categoryLabel}
            </span>
            <Link
              href={item.href}
              className="line-clamp-2 rounded text-sm font-semibold text-foreground hover:text-primary hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              {item.title}
            </Link>
          </div>
          <p className="mt-1 truncate text-xs text-muted-foreground">{item.subtitle}</p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {/* §4: نشان «دیررس» برای وضعیت + برچسب زمان با الگوی ثابت */}
          {item.overdue && <OverdueBadge />}
          <span
            className={cn(
              "tabular-nums text-xs font-medium",
              item.timeTone === "danger" && "text-feedback-error",
              item.timeTone === "warn" && "text-status-waitingdata-fg",
              item.timeTone === "muted" && "text-muted-foreground"
            )}
          >
            {item.timeLabel}
          </span>
          <Button asChild variant="outline" size="sm" className="h-8 whitespace-nowrap rounded-lg px-2.5 text-xs">
            <Link href={item.href}>{item.actionLabel}</Link>
          </Button>
        </div>
      </div>
    </li>
  );
}
