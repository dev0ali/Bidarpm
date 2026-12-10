import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  CircleAlert,
  FileText,
  GitBranch,
  Hourglass,
  ListTodo,
  NotebookPen,
  Target,
  Users,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/app/status-badge";
import { ProjectTimelineCard } from "@/components/app/project/project-timeline-card";
import { TASK_STATUS, type ProjectHealthKey, PROJECT_HEALTH, PROJECT_STATUS } from "@/lib/constants";
import { isTaskOverdue, normalizeTaskStatus, type UpcomingMilestone } from "@/lib/dashboard-helpers";
import { formatDate, formatRelative, faNum, deadlineLabel } from "@/lib/format";
import { cn } from "@/lib/utils";

type OverviewProject = {
  id: string;
  status: string;
  healthStatus?: string;
  healthNote?: string;
  deadline: Date | null;
  doneCount: number;
  activeCount: number;
  /** BDR-169-42 §5: توضیح بلند و هدف در تب خلاصه (max-w-[72ch]) */
  description?: string | null;
  goal?: string | null;
  nextMilestone: UpcomingMilestone | null;
  latestLog: {
    id: string;
    doneText: string;
    nextText: string;
    blockerText: string;
    logDate?: Date;
    createdAt: Date;
    isPublished: boolean;
  } | null;
  activities: { id: string; type: string; title: string; createdAt: Date; isPrivate: boolean }[];
  tasks: { id: string; title: string; status: string; dueDate: Date | null; isPrivate: boolean }[];
  conversations: {
    id: string;
    title: string;
    status: string;
    type: string;
    updatedAt: Date;
    _count: { messages: number };
  }[];
  documents: {
    id: string;
    type: string;
    category?: string;
    currentVersionNumber?: string;
    title: string;
    isPublished: boolean;
    updatedAt: Date;
  }[];
  gitStatus: string;
  hasClientMember: boolean;
  created?: boolean;
};

const CONVERSATION_PREFIX: Record<string, string> = {
  NEED_APPROVAL: "تصمیم",
  NEED_OPINION: "نظر",
  QUESTION: "پرسش",
};

export function OverviewTab({ project }: { project: OverviewProject }) {
  const status = PROJECT_STATUS[project.status as keyof typeof PROJECT_STATUS];
  const healthMeta =
    PROJECT_HEALTH[(project.healthStatus as ProjectHealthKey) || "ON_TRACK"] ??
    PROJECT_HEALTH.ON_TRACK;
  const dl = deadlineLabel(project.deadline);
  const overdueTasks = project.tasks.filter((t) => isTaskOverdue(t.dueDate, t.status));
  const followUpCount = project.conversations.length;

  return (
    <div className="space-y-6">
      {/* BDR-169-42 §4: تب خلاصه سه شاخص سربرگ (پیشرفت/مدیر/وضعیت) را تکرار نمی‌کند؛
          به‌جای آن دربارهٔ پروژه + اقدام‌های منتظر + وضعیت موعد. */}
      {(project.description || project.goal) && (
        <section aria-label="دربارهٔ پروژه">
          <h2 className="text-base font-bold">دربارهٔ پروژه</h2>
          {project.goal && (
            <p className="mt-1.5 text-sm font-medium text-foreground">هدف: {project.goal}</p>
          )}
          {project.description && (
            <p className="mt-2 max-w-[72ch] whitespace-pre-line text-sm leading-7 text-muted-foreground">
              {project.description}
            </p>
          )}
        </section>
      )}

      <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-2">
        <Card
          className={cn(
            "py-0",
            followUpCount > 0 && "border-amber-200 bg-amber-50/40"
          )}
        >
          <CardContent className="flex items-center gap-3 p-4">
            <span
              className={cn(
                "flex h-10 w-10 shrink-0 items-center justify-center rounded-full",
                followUpCount > 0
                  ? "bg-amber-100 text-amber-700"
                  : "bg-muted text-muted-foreground"
              )}
            >
              <Hourglass className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">منتظر پاسخ تیم و ناظران</p>
              <p className="mt-0.5 text-xl font-extrabold tabular-nums">
                {faNum(followUpCount)}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className="py-0">
          <CardContent className="flex items-center gap-3 p-4">
            <span
              className={cn(
                "flex h-10 w-10 shrink-0 items-center justify-center rounded-full",
                overdueTasks.length > 0
                  ? "bg-rose-50 text-rose-600"
                  : "bg-sky-50 text-sky-600"
              )}
            >
              <CalendarClock className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">
                {overdueTasks.length > 0 ? "وظایف عقب‌افتاده" : "وضعیت موعد"}
              </p>
              <p
                className={cn(
                  "mt-0.5 truncate text-sm font-extrabold tabular-nums",
                  overdueTasks.length > 0 ? "text-rose-600" : "text-foreground"
                )}
              >
                {overdueTasks.length > 0
                  ? `${faNum(overdueTasks.length)} مورد فوری`
                  : dl.text || "تنظیم‌نشده"}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* هشدار وظایف عقب‌افتاده */}
      {overdueTasks.length > 0 && (
        <div className="flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50/70 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-amber-100">
              <CircleAlert className="h-4 w-4 text-amber-700" />
            </span>
            <div>
              <p className="text-sm font-bold text-amber-900 tabular-nums">
                {faNum(overdueTasks.length)} وظیفه نیازمند پیگیری فوری است
              </p>
              <p className="mt-1 text-xs leading-5 text-amber-800">
                سررسید «{overdueTasks[0].title}» گذشته است؛ برای حفظ سلامت پروژه آن را در اولویت
                قرار دهید.
              </p>
            </div>
          </div>
          <Button
            asChild
            size="sm"
            variant="outline"
            className="shrink-0 border-amber-300 bg-card text-amber-900 hover:bg-amber-50 hover:text-amber-900"
          >
            <Link href={`?tab=tasks&task=${overdueTasks[0].id}`}>
              مشاهده وظیفه
              <ArrowLeft className="mr-1 h-3.5 w-3.5" />
            </Link>
          </Button>
        </div>
      )}

      {/* بنر راهنمای پس از ساخت پروژه */}
      {project.created && (
        <Card className="border-primary/30 bg-brand-soft/40 shadow-xs">
          <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <ListTodo className="h-4 w-4 text-primary" />
                پروژه ساخته شد — قدم‌های پیشنهادی شروع
              </p>
              <p className="text-xs text-muted-foreground">
                می‌توانید مخزن کد GitHub را وصل کنید، همکاران و ناظران را دعوت کنید یا وظایف اولیه را
                بررسی کنید.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {project.gitStatus === "NOT_CONNECTED" && (
                <Button asChild size="sm" variant="outline">
                  <Link href={`?tab=github`}>
                    <GitBranch className="ml-1 h-3.5 w-3.5" />
                    اتصال GitHub (اختیاری)
                  </Link>
                </Button>
              )}
              {!project.hasClientMember && (
                <Button asChild size="sm" variant="outline">
                  <Link href={`?tab=settings`}>
                    <Users className="ml-1 h-3.5 w-3.5" />
                    دعوت همکار / ناظر
                  </Link>
                </Button>
              )}
              <Button asChild size="sm">
                <Link href={`?tab=tasks`}>
                  <ListTodo className="ml-1 h-3.5 w-3.5" />
                  مشاهدهٔ وظایف
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-6 xl:grid-cols-3">
        {/* ستون اصلی */}
        <div className="min-w-0 space-y-6 xl:col-span-2">
          {/* آخرین گزارش روزانه */}
          <Card className="rounded-2xl shadow-xs">
            <CardHeader className="flex flex-row items-center justify-between border-b space-y-0 pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <NotebookPen className="h-4 w-4 text-primary" />
                آخرین گزارش روزانه
              </CardTitle>
              <Button asChild variant="ghost" size="sm" className="text-primary hover:text-primary">
                <Link href="?tab=logs">همهٔ گزارش‌ها</Link>
              </Button>
            </CardHeader>
            <CardContent className="pt-4">
              {project.latestLog ? (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span
                      className={cn(
                        "rounded-full border px-2.5 py-0.5 font-medium",
                        project.latestLog.isPublished
                          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                          : "border-border bg-muted text-muted-foreground"
                      )}
                    >
                      {project.latestLog.isPublished
                        ? "منتشرشده برای تیم و ناظران"
                        : "فقط برای خودم (پیش‌نویس)"}
                    </span>
                    <span className="text-muted-foreground tabular-nums">
                      {formatDate(project.latestLog.logDate ?? project.latestLog.createdAt)} ·{" "}
                      {formatRelative(project.latestLog.createdAt)}
                    </span>
                  </div>
                  <div className="rounded-xl border border-emerald-200/70 bg-emerald-50/55 p-3.5">
                    <p className="text-xs font-semibold text-emerald-800">
                      امروز چه وظیفه‌ای انجام شد؟
                    </p>
                    <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-foreground">
                      {project.latestLog.doneText}
                    </p>
                  </div>
                  {project.latestLog.nextText && (
                    <div className="rounded-xl border border-primary/15 bg-brand-soft/60 p-3.5">
                      <p className="text-xs font-semibold text-primary">قدم بعدی</p>
                      <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-foreground">
                        {project.latestLog.nextText}
                      </p>
                    </div>
                  )}
                  {project.latestLog.blockerText && (
                    <div className="flex items-start gap-2 rounded-xl border border-amber-200/80 bg-amber-50/70 p-3.5 text-sm text-amber-900">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                      <span>
                        <span className="font-semibold">مانع: </span>
                        {project.latestLog.blockerText}
                      </span>
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
                  <span>هنوز گزارشی ثبت نشده است.</span>
                  <Button asChild size="sm" variant="outline">
                    <Link href="?tab=logs">ثبت اولین گزارش</Link>
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          {/* وظایف باقی‌مانده */}
          <Card className="rounded-2xl shadow-xs">
            <CardHeader className="flex flex-row items-center justify-between border-b space-y-0 pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <ListTodo className="h-4 w-4 text-primary" />
                وظایف باقی‌مانده ({faNum(project.tasks.length)})
              </CardTitle>
              <Button asChild variant="ghost" size="sm" className="text-primary hover:text-primary">
                <Link href="?tab=tasks">مدیریت وظایف</Link>
              </Button>
            </CardHeader>
            <CardContent className="pt-2">
              {project.tasks.length === 0 ? (
                <p className="pt-2 text-sm text-muted-foreground">وظیفهٔ فعالی باقی نمانده است.</p>
              ) : (
                <div>
                  {project.tasks.slice(0, 6).map((t) => {
                    const normalized = normalizeTaskStatus(t.status);
                    const st = TASK_STATUS[normalized as keyof typeof TASK_STATUS];
                    const overdue = isTaskOverdue(t.dueDate, normalized);
                    return (
                      <Link
                        key={t.id}
                        href={`?tab=tasks&task=${t.id}`}
                        className="group flex items-center justify-between gap-2 border-b py-2.5 transition-colors last:border-0 last:pb-1 hover:text-primary"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          {overdue ? (
                            <CircleAlert className="h-4 w-4 shrink-0 text-rose-600" />
                          ) : (
                            <StatusBadge label={st?.label ?? t.status} color={st?.color ?? ""} />
                          )}
                          <span className="truncate text-sm font-medium group-hover:text-primary">
                            {t.title}
                          </span>
                          {t.isPrivate && (
                            <span className="shrink-0 text-xs text-muted-foreground">· داخلی</span>
                          )}
                        </div>
                        <span
                          className={cn(
                            "shrink-0 text-xs tabular-nums",
                            overdue ? "font-semibold text-rose-600" : "text-muted-foreground"
                          )}
                        >
                          {overdue && "عقب‌افتاده · "}
                          {t.dueDate ? formatDate(t.dueDate) : "بدون موعد"}
                        </span>
                      </Link>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          <ProjectTimelineCard projectId={project.id} activities={project.activities} />
        </div>

        {/* ستون کنار */}
        <aside className="min-w-0 space-y-6">
          {/* خلاصهٔ وضعیت */}
          <Card className="rounded-2xl shadow-xs">
            <CardHeader className="border-b pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <Target className="h-4 w-4 text-primary" />
                خلاصهٔ وضعیت
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 pt-4 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">وضعیت</span>
                <StatusBadge label={status?.label ?? project.status} color={status?.color ?? ""} />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">سلامت پروژه</span>
                <span
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium",
                    healthMeta.color
                  )}
                >
                  <span className={cn("h-2 w-2 rounded-full", healthMeta.dot)} />
                  {healthMeta.label}
                </span>
              </div>
              {project.healthNote && (
                <p className="rounded-lg bg-muted/40 p-2 text-xs text-muted-foreground">
                  {project.healthNote}
                </p>
              )}
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">موعد تحویل</span>
                <span className="tabular-nums">{formatDate(project.deadline)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">باقی‌مانده</span>
                <span
                  className={
                    dl.tone === "danger"
                      ? "text-rose-600"
                      : dl.tone === "warn"
                        ? "text-amber-600"
                        : ""
                  }
                >
                  {dl.text}
                </span>
              </div>
              {project.nextMilestone && (
                <div className="rounded-xl bg-muted/40 p-2.5 text-xs">
                  <p className="flex items-center gap-1 text-muted-foreground">
                    <CalendarClock className="h-3.5 w-3.5" />
                    موعد بعدی
                  </p>
                  <p className="mt-1 font-medium text-foreground">
                    {project.nextMilestone.title} · {formatDate(project.nextMilestone.date)}
                  </p>
                </div>
              )}
            </CardContent>
          </Card>

          {/* موارد نیازمند پیگیری */}
          <Card className="rounded-2xl shadow-xs">
            <CardHeader className="flex flex-row items-center justify-between border-b space-y-0 pb-3">
              <CardTitle className="text-base">موارد نیازمند پیگیری</CardTitle>
              {followUpCount > 0 && (
                <span className="rounded-full bg-rose-50 px-2 py-0.5 text-xs font-semibold text-rose-700 tabular-nums">
                  {faNum(followUpCount)} مورد
                </span>
              )}
            </CardHeader>
            <CardContent className="pt-4">
              {project.conversations.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  مورد باز یا منتظر پاسخی وجود ندارد.
                </p>
              ) : (
                <div className="space-y-2">
                  {project.conversations.map((c) => (
                    <Link
                      key={c.id}
                      href={`?tab=conversations&c=${c.id}`}
                      className="block rounded-xl border bg-muted/20 p-2.5 transition-colors hover:bg-muted"
                    >
                      <span className="line-clamp-1 text-sm font-medium">
                        {CONVERSATION_PREFIX[c.type] ? `${CONVERSATION_PREFIX[c.type]}: ` : ""}
                        {c.title}
                      </span>
                      <span className="mt-0.5 block text-xs text-muted-foreground tabular-nums">
                        {faNum(c._count.messages)} پیام · {formatRelative(c.updatedAt)}
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* اسناد پروژه */}
          <Card className="rounded-2xl shadow-xs">
            <CardHeader className="border-b pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <FileText className="h-4 w-4 text-primary" />
                اسناد پروژه
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-4">
              {project.documents.length === 0 ? (
                <p className="text-sm text-muted-foreground">سندی ثبت نشده است.</p>
              ) : (
                <div className="space-y-2">
                  {project.documents.map((d) => (
                    <Link
                      key={d.id}
                      href={`?tab=documents&doc=${d.id}`}
                      className="flex items-center justify-between gap-2 rounded-xl border border-transparent bg-muted/45 px-2.5 py-2 text-sm transition-colors hover:border-primary/20 hover:bg-brand-soft/45"
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-soft text-primary">
                          <FileText className="h-3.5 w-3.5" />
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate font-medium">{d.title}</span>
                          {d.currentVersionNumber && (
                            <span className="block text-xs text-muted-foreground tabular-nums" dir="ltr">
                              v{d.currentVersionNumber}
                            </span>
                          )}
                        </span>
                      </span>
                      <span
                        className={cn(
                          "shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold",
                          d.isPublished
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-card text-muted-foreground border border-border"
                        )}
                      >
                        {d.isPublished ? "منتشرشده" : "پیش‌نویس"}
                      </span>
                    </Link>
                  ))}
                </div>
              )}
              <Button asChild variant="outline" size="sm" className="mt-3 w-full">
                <Link href="?tab=documents">
                  مشاهده و ویرایش اسناد
                  <ArrowLeft className="mr-1 h-3.5 w-3.5" />
                </Link>
              </Button>
            </CardContent>
          </Card>

          {/* وضعیت اتصال کد */}
          <Card className="rounded-2xl border-primary/20 bg-brand-soft/55 shadow-xs">
            <CardHeader className="border-b border-primary/10 pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-card text-primary shadow-2xs">
                  <GitBranch className="h-3.5 w-3.5" />
                </span>
                وضعیت اتصال کد
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-4">
              <p className="text-xs leading-6 text-muted-foreground">
                {project.gitStatus === "CONNECTED"
                  ? "مخزن کد متصل است؛ نسخه‌ها و تغییرات به‌صورت خودکار نمایش داده می‌شوند."
                  : project.gitStatus === "ERROR"
                    ? "اتصال مخزن کد با خطا مواجه شده است؛ تنظیمات اتصال را بررسی کنید."
                    : "مخزن کد هنوز متصل نیست. برای نمایش خودکار نسخه‌ها و تغییرات، اتصال را تنظیم کنید."}
              </p>
              <Button asChild size="sm" variant="outline" className="mt-3 w-full bg-card shadow-2xs hover:bg-card">
                <Link href="?tab=github">
                  اتصال کد و نسخه‌ها
                  <ArrowLeft className="mr-1 h-3.5 w-3.5" />
                </Link>
              </Button>
            </CardContent>
          </Card>
        </aside>
      </div>
    </div>
  );
}
