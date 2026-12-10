"use client";

import { useState } from "react";
import Link from "next/link";
import { CalendarDays, ChevronRight, ChevronLeft, LayoutGrid, List } from "lucide-react";
import { toGregorian } from "jalaali-js";
import { toJalali, monthLength, JALALI_MONTHS, WEEK_DAYS, shiftMonth } from "@/lib/jalali";
import { APP_TIMEZONE, daysUntil, faNum, formatDate } from "@/lib/format";
import { CALENDAR_KPI } from "@/lib/constants";
import { KpiCard } from "@/components/app/kpi-card";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { AddEventDialog } from "@/components/app/project/add-event-dialog";
import { DeleteEventButton } from "@/components/app/project/delete-event-button";
import { UpcomingList, UpcomingSectionHeader } from "@/components/app/upcoming-list";

export type CalendarEvent = {
  id: string;
  title: string;
  date: Date | string;
  href: string;
  kind: "deadline" | "task" | "release" | "event" | "log" | "milestone";
  isCompleted?: boolean;
  projectName?: string;
  /** BDR-18: ساعت رویداد زمان‌دار (جلسه) — موعدها و گزارش‌ها بدون ساعت‌اند. */
  time?: string;
  /** BDR-169-72 §2 (v1.6.9.8): مسئول انجام وظیفه — برای هم‌خوانی شمارندهٔ دیررس داشبورد. */
  assigneeId?: string | null;
};

const KIND_STYLE: Record<CalendarEvent["kind"], string> = {
  deadline: "bg-rose-100 text-rose-700 border-rose-200",
  milestone: "bg-violet-50 text-violet-700 border-violet-200",
  task: "bg-brand-soft text-brand-primary border-brand-primary/20",
  release: "bg-emerald-50 text-emerald-700 border-emerald-200",
  log: "bg-sky-50 text-sky-700 border-sky-200",
  event: "bg-amber-50 text-amber-700 border-amber-200",
};

const KIND_LABEL: Record<CalendarEvent["kind"], string> = {
  deadline: "ددلاین",
  milestone: "نقطه عطف",
  task: "وظیفه",
  release: "نسخه",
  log: "گزارش",
  event: "رویداد",
};

export function CalendarTab({
  projectId,
  month,
  events,
  canManage,
  monthHrefPrefix = "?tab=calendar",
  overdueCount,
}: {
  projectId?: string;
  month?: string;
  events: CalendarEvent[];
  canManage: boolean;
  monthHrefPrefix?: string;
  /** BDR-169-55: «موعد عقب‌افتاده» از همان تابع «دیررس» داشبورد می‌آید */
  overdueCount?: number;
}) {
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  // BDR-18: فیلتر «فقط موعدها» — موعدها را از رویدادها و گزارش‌ها جدا می‌کند.
  const [deadlinesOnly, setDeadlinesOnly] = useState(false);
  const { jy, jm } = parseMonthSafe(month);
  const length = monthLength(jy, jm);
  const first = toGregorian(jy, jm, 1);
  const firstUtcDay = new Date(Date.UTC(first.gy, first.gm - 1, first.gd)).getUTCDay();
  const offset = (firstUtcDay + 1) % 7; // شنبه = ستون اول
  const daysInMonth = Array.from({ length }, (_, i) => i + 1);

  const normalized = events.map((e) => ({
    ...e,
    dateObj: typeof e.date === "string" ? new Date(e.date) : e.date,
  }));

  const visibleEvents = deadlinesOnly
    ? normalized.filter(
        (e) => e.kind === "deadline" || e.kind === "task" || e.kind === "milestone"
      )
    : normalized;

  const byKey = new Map<string, typeof visibleEvents>();
  const monthEvents: { day: number; items: typeof visibleEvents }[] = [];

  for (const e of visibleEvents) {
    const j = toJalali(e.dateObj, APP_TIMEZONE);
    if (j.jy === jy && j.jm === jm) {
      const key = `${j.jd}`;
      byKey.set(key, [...(byKey.get(key) ?? []), e]);
    }
  }
  for (const day of daysInMonth) {
    const dayItems = byKey.get(String(day)) ?? [];
    if (dayItems.length > 0) monthEvents.push({ day, items: dayItems });
  }

  const now = new Date();
  const today = toJalali(now, APP_TIMEZONE);
  const prev = shiftMonth(jy, jm, -1);
  const next = shiftMonth(jy, jm, 1);

  // BDR-169-44 §2: سه KPI تقویم — شمارش همهٔ انواع در ماه نمای‌شده، موعد ۷ روز آینده و موعد عقب‌افتاده.
  const kpiMonthCount = normalized.filter((e) => {
    const j = toJalali(e.dateObj, APP_TIMEZONE);
    return j.jy === jy && j.jm === jm;
  }).length;
  const deadlineKinds = ["task", "deadline", "milestone"];
  const kpiNext7 = normalized.filter((e) => {
    if (!deadlineKinds.includes(e.kind)) return false;
    const d = daysUntil(e.dateObj, now, APP_TIMEZONE);
    return d !== null && d >= 0 && d <= 7;
  }).length;
  const kpiOverdue =
    overdueCount ??
    normalized.filter((e) => {
      if (!deadlineKinds.includes(e.kind) || e.isCompleted) return false;
      const d = daysUntil(e.dateObj, now, APP_TIMEZONE);
      return d !== null && d < 0;
    }).length;

  const monthSep = monthHrefPrefix.includes("?") ? "&" : "?";

  const upcomingAndOverdue = [...visibleEvents]
    .filter((e) => {
      const d = daysUntil(e.dateObj, now, APP_TIMEZONE);
      if (d === null) return false;
      if (d >= 0) return true;
      // رویدادهای عقب‌افتادهٔ انجام‌نشده را هم نشان بده
      return (e.kind === "task" || e.kind === "deadline" || e.kind === "milestone") && !e.isCompleted;
    })
    .sort((a, b) => a.dateObj.getTime() - b.dateObj.getTime())
    .slice(0, 20);

  return (
    <div className="space-y-5">
      {/* BDR-169-44 §2: سه KPI بالای تقویم — کلیک روی هر کارت فیلتر «فقط موعدها» را تنظیم می‌کند */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        <button type="button" onClick={() => setDeadlinesOnly(false)} className="text-right">
          <KpiCard
            label={CALENDAR_KPI.thisMonth.label}
            value={faNum(kpiMonthCount)}
            meaning={CALENDAR_KPI.thisMonth.meaning}
            tone={!deadlinesOnly ? "purple" : "neutral"}
            className="h-full"
          />
        </button>
        <button type="button" onClick={() => setDeadlinesOnly(true)} className="text-right">
          <KpiCard
            label={CALENDAR_KPI.next7Days.label}
            value={faNum(kpiNext7)}
            meaning={CALENDAR_KPI.next7Days.meaning}
            tone={deadlinesOnly ? "info" : "neutral"}
            className="h-full"
          />
        </button>
        <button type="button" onClick={() => setDeadlinesOnly(true)} className="col-span-2 text-right md:col-span-1">
          <KpiCard
            label={CALENDAR_KPI.overdue.label}
            value={faNum(kpiOverdue)}
            meaning={CALENDAR_KPI.overdue.meaning}
            tone={kpiOverdue > 0 ? "warn" : "neutral"}
            className="h-full"
          />
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/90 bg-card p-3 shadow-[0_1px_2px_rgba(48,20,56,0.04)]">
        <div className="flex items-center gap-2">
          <Button variant="outline" size="icon" asChild>
            <Link href={`${monthHrefPrefix}${monthSep}month=${prev.jy}-${prev.jm}`} aria-label="ماه قبل">
              <ChevronRight className="h-4 w-4" />
            </Link>
          </Button>
          <h2 className="min-w-[140px] text-center text-base font-extrabold tabular-nums">
            {JALALI_MONTHS[jm - 1]} {faNum(jy)}
          </h2>
          <Button variant="outline" size="icon" asChild>
            <Link href={`${monthHrefPrefix}${monthSep}month=${next.jy}-${next.jm}`} aria-label="ماه بعد">
              <ChevronLeft className="h-4 w-4" />
            </Link>
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* BDR-18: فیلتر «فقط موعدها» + یادآور منطقهٔ زمانی */}
          <button
            type="button"
            aria-pressed={deadlinesOnly}
            onClick={() => setDeadlinesOnly((v) => !v)}
            className={
              "rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors " +
              (deadlinesOnly
                ? "border-primary bg-brand-soft text-primary"
                : "bg-card text-muted-foreground hover:text-foreground")
            }
          >
            فقط موعدها
          </button>
          <div className="hidden items-center gap-1 rounded-xl border border-border/60 bg-muted/75 p-1 md:flex">
            <Button
              type="button"
              size="sm"
              variant={viewMode === "grid" ? "default" : "ghost"}
              onClick={() => setViewMode("grid")}
              className="h-7 rounded-lg text-xs"
            >
              <LayoutGrid className="ml-1 h-3.5 w-3.5" />
              نمای ماهانه
            </Button>
            <Button
              type="button"
              size="sm"
              variant={viewMode === "list" ? "default" : "ghost"}
              onClick={() => setViewMode("list")}
              className="h-7 rounded-lg text-xs"
            >
              <List className="ml-1 h-3.5 w-3.5" />
              نمای فهرستی
            </Button>
          </div>
          {canManage && projectId && <AddEventDialog projectId={projectId} />}
        </div>
      </div>

      <p className="text-xs leading-5 text-muted-foreground">
        موعدها بدون ساعت‌اند و در همهٔ منطقه‌های زمانی در همان روز نمایش داده می‌شوند؛ رویدادهای
        زمان‌دار (جلسه‌ها) ساعت دارند و بر اساس منطقهٔ زمانی تهران محاسبه می‌شوند.
        {deadlinesOnly
          ? " فیلتر «فقط موعدها» روشن است: رویدادها، نسخه‌ها و گزارش‌ها پنهان شده‌اند."
          : ""}
      </p>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="min-w-0 lg:col-span-2 space-y-6">
          {/* نمای ماهانه در دسکتاپ */}
          {viewMode === "grid" && (
            <Card className="hidden md:block">
              <CardHeader className="flex flex-row items-center justify-between border-b space-y-0 pb-3">
                <CardTitle className="flex items-center gap-2 text-base">
                  <CalendarDays className="h-4 w-4 text-primary" />
                  تقویم {JALALI_MONTHS[jm - 1]} {faNum(jy)}
                </CardTitle>
                <span className="rounded-full bg-brand-soft px-2.5 py-0.5 text-xs font-semibold text-primary tabular-nums">
                  {faNum(monthEvents.reduce((acc, m) => acc + m.items.length, 0))} رویداد در این ماه
                </span>
              </CardHeader>
              <CardContent className="p-4">
                <div className="grid grid-cols-7 gap-1.5 text-center">
                  {WEEK_DAYS.map((d) => (
                    <div key={d} className="rounded-lg bg-muted/55 py-2 text-xs font-semibold text-muted-foreground">
                      {d}
                    </div>
                  ))}
                  {Array.from({ length: offset }).map((_, i) => (
                    <div key={`blank-${i}`} />
                  ))}
                  {daysInMonth.map((day) => {
                    const isToday = today.jy === jy && today.jm === jm && today.jd === day;
                    const dayEvents = byKey.get(String(day)) ?? [];
                    return (
                      <div
                        key={day}
                        className={`min-h-[88px] rounded-xl border p-1.5 text-right transition-colors ${
                          isToday
                            ? "border-primary bg-brand-soft/45"
                            : dayEvents.length > 0
                              ? "border-border/75 bg-card"
                              : "border-transparent bg-muted/20"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <p
                            className={`text-xs font-bold tabular-nums ${
                              isToday ? "text-primary" : "text-muted-foreground"
                            }`}
                          >
                            {faNum(day)}
                          </p>
                          {isToday && (
                            <span className="rounded-full bg-primary px-1.5 py-0.5 text-xs font-semibold text-white">
                              امروز
                            </span>
                          )}
                        </div>
                        <div className="mt-1 space-y-1">
                          {dayEvents.slice(0, 2).map((e) => (
                            <Link
                              key={`${e.kind}-${e.id}`}
                              href={e.href}
                              className={`block truncate rounded-md border px-1.5 py-0.5 text-xs font-medium ${KIND_STYLE[e.kind]}`}
                              title={
                                (e.projectName ? `${e.projectName}: ` : "") +
                                (e.time ? `ساعت ${e.time} — ` : "") +
                                e.title
                              }
                            >
                              {e.time ? <span dir="ltr">{e.time} </span> : ""}
                              {e.projectName ? `${e.projectName} · ${e.title}` : e.title}
                            </Link>
                          ))}
                          {dayEvents.length > 2 && (
                            <p className="text-xs font-medium text-primary tabular-nums">
                              +{faNum(dayEvents.length - 2)} مورد دیگر
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          )}

          {/* نمای فهرستی برای موبایل (یا حالت فهرستی دسکتاپ) */}
          <Card className={viewMode === "list" ? "block" : "block md:hidden"}>
            <CardHeader className="border-b pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <CalendarDays className="h-4 w-4 text-primary" />
                رویدادهای {JALALI_MONTHS[jm - 1]} {faNum(jy)}
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-4">
              {monthEvents.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  در این ماه رویداد یا سررسیدی ثبت نشده است.
                </p>
              ) : (
                <div className="space-y-3">
                  {monthEvents.map(({ day, items }) => {
                    const isToday = today.jy === jy && today.jm === jm && today.jd === day;
                    return (
                      <div
                        key={day}
                        className={`rounded-xl border p-3.5 ${
                          isToday ? "border-primary bg-brand-soft/45" : "bg-card"
                        }`}
                      >
                        <div className="mb-2 flex items-center gap-2 text-xs font-bold tabular-nums">
                          <span>
                            {faNum(day)} {JALALI_MONTHS[jm - 1]}
                          </span>
                          {isToday && <Badge className="text-xs">امروز</Badge>}
                        </div>
                        <div className="space-y-1.5">
                          {items.map((e) => (
                            <div
                              key={`${e.kind}-${e.id}`}
                              className="flex items-center justify-between gap-2 text-sm"
                            >
                              <div className="flex min-w-0 items-center gap-2">
                                <Badge variant="outline" className={KIND_STYLE[e.kind]}>
                                  {KIND_LABEL[e.kind]}
                                </Badge>
                                <Link href={e.href} className="truncate font-medium hover:text-primary hover:underline">
                                  {e.time ? (
                                    <span dir="ltr" className="ml-1 font-bold text-amber-800">{e.time}</span>
                                  ) : null}
                                  {e.projectName ? `${e.projectName} · ${e.title}` : e.title}
                                </Link>
                              </div>
                              {e.kind === "event" && canManage && projectId && (
                                <DeleteEventButton projectId={projectId} eventId={e.id} />
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* ستون کنار: «برنامهٔ پیش‌رو» با همان قالب داشبورد (BDR-169-55 §5) */}
        <aside className="min-w-0 lg:col-span-1">
          <Card className="gap-0 rounded-2xl py-0">
            <CardHeader className="border-b pb-3 pt-4">
              <UpcomingSectionHeader title="برنامهٔ پیش‌رو" calendarHref="/calendar" />
            </CardHeader>
            <CardContent className="pt-4">
              <UpcomingList
                items={upcomingAndOverdue.slice(0, 5).map((e) => ({
                  id: `${e.kind}-${e.id}`,
                  title: e.projectName ? `${e.projectName} · ${e.title}` : e.title,
                  projectName: e.projectName ?? "پروژه",
                  date: e.dateObj,
                  status: null,
                  overdue: (daysUntil(e.dateObj, now, APP_TIMEZONE) ?? 0) < 0,
                  href: e.href,
                }))}
                empty="رویداد پیش رو ندارید."
                className="rounded-xl border-0 px-2"
              />
              {upcomingAndOverdue.length > 5 && (
                <p className="mt-2 px-2 text-xs text-muted-foreground">
                  {faNum(upcomingAndOverdue.length - 5)} مورد دیگر در نمای فهرستی ماه.
                </p>
              )}
            </CardContent>
          </Card>
        </aside>

      </div>
    </div>
  );
}

function parseMonthSafe(value?: string) {
  if (value) {
    const m = value.match(/^(\d{4})-(\d{1,2})$/);
    if (m) {
      const jy = Number(m[1]);
      const jm = Number(m[2]);
      if (jm >= 1 && jm <= 12) return { jy, jm };
    }
  }
  const now = toJalali(new Date(), APP_TIMEZONE);
  return { jy: now.jy, jm: now.jm };
}
