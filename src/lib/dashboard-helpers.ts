// توابع خالص و قابل تست برای محاسبات داشبورد و سلامت پروژه — v1.6.6

import { APP_TIMEZONE, daysUntil, getZonedYmd } from "./format";
import type { TaskStatusKey } from "./constants";

export type ActionPriority = 1 | 2 | 3 | 4 | 5;

export type DeveloperActionItem = {
  id: string;
  priority: ActionPriority;
  kind:
    | "CLIENT_QUESTION"
    | "CLIENT_IDEA"
    | "OVERDUE_TASK"
    | "INVITE_EXPIRING"
    | "UNPUBLISHED_DRAFT"
    | "INTEGRATION_ERROR";
  severityLabel: string;
  tone: "danger" | "warn" | "info";
  title: string;
  subtitle: string;
  ctaLabel: string;
  href: string;
  sortDate: number;
};

/** یکدست‌سازی وضعیت‌های قدیمی به وضعیت‌های استاندارد v1.6.6 */
export function normalizeTaskStatus(status: string): TaskStatusKey {
  switch (status) {
    case "TODO":
    case "NOT_STARTED":
      return "NOT_STARTED";
    case "NEEDS_CHANGES":
    case "CHANGES_REQUESTED":
      return "CHANGES_REQUESTED";
    case "IN_PROGRESS":
      return "IN_PROGRESS";
    case "REVIEW":
    case "IN_REVIEW":
      return "IN_REVIEW";
    case "WAITING_FOR_INPUT":
    case "WAITING_CLIENT":
    case "WAITING_FOR_DATA":
      return "WAITING_FOR_DATA";
    case "AWAITING_SUPERVISOR_APPROVAL":
      return "AWAITING_SUPERVISOR_APPROVAL";
    case "DONE":
    case "COMPLETED":
      return "COMPLETED";
    case "CANCELED":
    case "CANCELLED":
      return "CANCELLED";
    case "BACKLOG":
      return "BACKLOG";
    default:
      return "NOT_STARTED";
  }
}

export function isTaskCompleted(status: string): boolean {
  const s = normalizeTaskStatus(status);
  return s === "COMPLETED";
}

export function isTaskCancelled(status: string): boolean {
  const s = normalizeTaskStatus(status);
  return s === "CANCELLED";
}

export function isTaskOpen(status: string): boolean {
  const s = normalizeTaskStatus(status);
  return s !== "COMPLETED" && s !== "CANCELLED";
}

export function startOfDay(date: Date, timeZone: string = APP_TIMEZONE): Date {
  const ymd = getZonedYmd(date, timeZone);
  if (!ymd) {
    const copy = new Date(date);
    copy.setUTCHours(0, 0, 0, 0);
    return copy;
  }
  return new Date(Date.UTC(ymd.year, ymd.month - 1, ymd.day));
}

export function isTaskOverdue(
  dueDate: Date | string | null | undefined,
  status: string,
  now: Date = new Date()
): boolean {
  if (!dueDate) return false;
  if (!isTaskOpen(status)) return false;
  const target = typeof dueDate === "string" ? new Date(dueDate) : dueDate;
  if (Number.isNaN(target.getTime())) return false;
  return startOfDay(target).getTime() < startOfDay(now).getTime();
}

export type ProjectHealthStatus = "NORMAL" | "ATTENTION" | "OVERDUE";

/**
 * محاسبه قطعی سلامت پروژه بدون تعارض بین وضعیت و دلیل:
 * - COMPLETED / ARCHIVED => NORMAL
 * - وجود وظیفه عقب‌افتاده یا گذشتن موعد پروژه => OVERDUE («عقب‌افتاده»)
 * - پروژه متوقف موقت (PAUSED) یا مانع باز یا موعد نزدیک (<= ۳ روز) => ATTENTION («نیازمند توجه»)
 * - در غیر این صورت => NORMAL («روال عادی»)
 */
export function computeProjectHealth(params: {
  status: string;
  deadline: Date | string | null | undefined;
  tasks: { status: string; dueDate: Date | string | null | undefined; isBlocked?: boolean }[];
  openBlockerCount?: number;
  now?: Date;
}): {
  status: ProjectHealthStatus;
  label: string;
  reason: string;
  tone: "ok" | "warn" | "danger";
} {
  const now = params.now ?? new Date();
  if (params.status === "COMPLETED") {
    return {
      status: "NORMAL",
      label: "تکمیل‌شده",
      reason: "پروژه به پایان رسیده است",
      tone: "ok",
    };
  }
  if (params.status === "ARCHIVED") {
    return {
      status: "NORMAL",
      label: "بایگانی‌شده",
      reason: "پروژه در بایگانی است",
      tone: "ok",
    };
  }

  const overdueTaskCount = params.tasks.filter((t) =>
    isTaskOverdue(t.dueDate, t.status, now)
  ).length;
  const projectDeadlineDays = daysUntil(params.deadline, now);

  if (
    overdueTaskCount > 0 ||
    (projectDeadlineDays !== null && projectDeadlineDays < 0)
  ) {
    return {
      status: "OVERDUE",
      label: "عقب‌افتاده",
      reason:
        overdueTaskCount > 0
          ? `${overdueTaskCount.toLocaleString("fa-IR")} وظیفه از موعد گذشته دارد`
          : "موعد تحویل پروژه گذشته است",
      tone: "danger",
    };
  }

  const nearTaskCount = params.tasks.filter((t) => {
    if (!t.dueDate || !isTaskOpen(t.status)) return false;
    const d = daysUntil(t.dueDate, now);
    return d !== null && d >= 0 && d <= 3;
  }).length;

  const blockedTasksCount = params.tasks.filter(
    (t) => Boolean(t.isBlocked) && isTaskOpen(t.status)
  ).length;
  const hasBlocker = (params.openBlockerCount ?? 0) > 0 || blockedTasksCount > 0;
  const nearDeadline = projectDeadlineDays !== null && projectDeadlineDays >= 0 && projectDeadlineDays <= 3;

  if (params.status === "PAUSED" || hasBlocker || nearTaskCount > 0 || nearDeadline) {
    return {
      status: "ATTENTION",
      label: "نیازمند توجه",
      reason: hasBlocker
        ? "مانع باز در پروژه ثبت شده است"
        : params.status === "PAUSED"
          ? "پروژه موقتاً متوقف است"
          : "موعد تحویل یا سررسید وظیفه نزدیک است",
      tone: "warn",
    };
  }

  return {
    status: "NORMAL",
    label: "روال عادی",
    reason: "وظیفه عقب‌افتاده یا مانع باز وجود ندارد",
    tone: "ok",
  };
}

export type ProgressTaskInput = {
  status: string;
  type?: string | null;
  parentTaskId?: string | null;
  isPrivate?: boolean;
};

/**
 * محاسبه درصد پیشرفت بدون دوباره‌شماری:
 * - وظایف لغوشده (CANCELLED / CANCELED) حذف می‌شوند
 * - بخش‌های بزرگ (EPIC) و زیروظایف (SUBTASK / parentTaskId !== null) حذف می‌شوند
 * - در نمای محدود (forClient: true) وظایف خصوصی حذف می‌شوند
 */
export function computeProjectTaskProgress(
  tasks: ProgressTaskInput[],
  options: { forClient?: boolean } = {}
): { done: number; active: number } {
  let done = 0;
  let active = 0;
  for (const t of tasks) {
    const st = normalizeTaskStatus(t.status);
    // BDR-17 — تعریف مرجع پیشرفت:
    // «وظایف اجرایی تکمیل‌شده ÷ وظایف اجرایی وارد برنامه در همان دامنه»
    // لغوشده (CANCELLED)، بک‌لاگ (هنوز وارد برنامه نشده)، Epic، زیروظیفه و
    // (در نمای کارفرما) وظایف خصوصی از شمارش خارج‌اند؛ بدون دوباره‌شماری والد/زیروظیفه.
    if (st === "CANCELLED") continue;
    if (st === "BACKLOG") continue;
    if (t.type === "EPIC") continue;
    if (t.type === "SUBTASK" || (t.parentTaskId !== null && t.parentTaskId !== undefined)) {
      continue;
    }
    if (options.forClient && t.isPrivate) continue;
    active += 1;
    if (st === "COMPLETED") done += 1;
  }
  return { done, active };
}

export function getHealthBadgeMeta(healthStatus: string): {
  label: string;
  tone: "ok" | "warn" | "danger" | "muted";
} {
  switch (healthStatus) {
    case "AT_RISK":
      return { label: "نیازمند توجه", tone: "warn" };
    case "OFF_TRACK":
    case "OVERDUE":
      return { label: "عقب‌افتاده", tone: "danger" };
    case "NO_UPDATE":
      return { label: "بدون گزارش جدید", tone: "muted" };
    case "ON_TRACK":
    case "NORMAL":
    default:
      return { label: "روال عادی", tone: "ok" };
  }
}

export function buildDeveloperSummary(params: {
  projects: { status: string }[];
  tasks: { status: string; dueDate: Date | null }[];
  waitingClientCount: number;
  now?: Date;
}) {
  const now = params.now ?? new Date();
  const activeProjects = params.projects.filter(
    (p) => p.status === "ACTIVE" || p.status === "OPERATING"
  ).length;
  const inProgressTasks = params.tasks.filter(
    (t) => normalizeTaskStatus(t.status) === "IN_PROGRESS"
  ).length;
  const overdueTasks = params.tasks.filter((t) => isTaskOverdue(t.dueDate, t.status, now)).length;
  return {
    activeProjects,
    inProgressTasks,
    overdueTasks,
    waitingClient: params.waitingClientCount,
  };
}

export function collectDeveloperActionItems(params: {
  conversations: {
    id: string;
    projectId: string;
    projectName: string;
    title: string;
    status: string;
    updatedAt: Date;
    lastMessageAuthorRole?: string | null;
    createdByRole?: string | null;
  }[];
  ideas: {
    id: string;
    projectId: string;
    projectName: string;
    title: string;
    status: string;
    createdAt: Date;
  }[];
  overdueTasks: {
    id: string;
    projectId: string;
    projectName: string;
    title: string;
    dueDate: Date;
  }[];
  invitations: {
    id: string;
    projectId: string;
    projectName: string;
    email: string;
    expiresAt: Date;
    acceptedAt: Date | null;
    cancelledAt: Date | null;
    includeCancelled?: boolean;
  }[];
  draftLogs?: {
    id: string;
    projectId: string;
    projectName: string;
    doneText: string;
    updatedAt: Date;
  }[];
  draftDocuments?: {
    id: string;
    projectId: string;
    projectName: string;
    title: string;
    updatedAt: Date;
  }[];
  gitIntegrations: {
    projectId: string;
    projectName: string;
    status: string;
    lastError: string;
    updatedAt: Date;
  }[];
  geminiNotice?: { show: boolean };
  now?: Date;
}): DeveloperActionItem[] {
  const now = params.now ?? new Date();
  const items: DeveloperActionItem[] = [];

  for (const conv of params.conversations) {
    if (conv.status === "CLOSED" || conv.status === "WAITING_CLIENT") continue;
    const needsReply =
      (conv.status === "OPEN" &&
        (conv.createdByRole === "CLIENT" || conv.createdByRole === "OBSERVER")) ||
      conv.lastMessageAuthorRole === "CLIENT" ||
      conv.lastMessageAuthorRole === "OBSERVER";
    if (!needsReply) continue;
    items.push({
      id: `conv-${conv.id}`,
      priority: 1,
      kind: "CLIENT_QUESTION",
      severityLabel: "پیام ناظر / عضو",
      tone: "danger",
      title: conv.title,
      subtitle: `${conv.projectName} · منتظر پاسخ شما`,
      ctaLabel: "پاسخ دادن",
      href: `/projects/${conv.projectId}?tab=conversations&c=${conv.id}`,
      sortDate: conv.updatedAt.getTime(),
    });
  }

  for (const idea of params.ideas) {
    if (idea.status !== "NEW" && idea.status !== "REVIEWING") continue;
    items.push({
      id: `idea-${idea.id}`,
      priority: 2,
      kind: "CLIENT_IDEA",
      severityLabel: idea.status === "NEW" ? "درخواست جدید" : "در حال بررسی",
      tone: "warn",
      title: idea.title,
      subtitle: `${idea.projectName} · نیازمند تصمیم شما`,
      ctaLabel: "بررسی درخواست",
      href: `/projects/${idea.projectId}?tab=conversations&section=ideas&idea=${idea.id}`,
      sortDate: idea.createdAt.getTime(),
    });
  }

  for (const task of params.overdueTasks) {
    items.push({
      id: `task-${task.id}`,
      priority: 3,
      kind: "OVERDUE_TASK",
      severityLabel: "عقب‌افتاده",
      tone: "danger",
      title: task.title,
      subtitle: `${task.projectName} · سررسید گذشته`,
      ctaLabel: "مشاهده وظیفه",
      href: `/projects/${task.projectId}?tab=tasks&task=${task.id}`,
      sortDate: task.dueDate.getTime(),
    });
  }

  for (const log of params.draftLogs ?? []) {
    const snippet = log.doneText.length > 60 ? `${log.doneText.slice(0, 60)}...` : log.doneText;
    items.push({
      id: `draft-log-${log.id}`,
      priority: 4,
      kind: "UNPUBLISHED_DRAFT",
      severityLabel: "پیش‌نویس گزارش",
      tone: "warn",
      title: snippet || "گزارش روزانهٔ منتشرنشده",
      subtitle: `${log.projectName} · هنوز منتشر نشده`,
      ctaLabel: "بررسی و انتشار",
      href: `/projects/${log.projectId}?tab=logs`,
      sortDate: log.updatedAt.getTime(),
    });
  }

  for (const doc of params.draftDocuments ?? []) {
    items.push({
      id: `draft-doc-${doc.id}`,
      priority: 4,
      kind: "UNPUBLISHED_DRAFT",
      severityLabel: "پیش‌نویس سند",
      tone: "info",
      title: doc.title,
      subtitle: `${doc.projectName} · سند ویرایش‌شده و منتشرنشده`,
      ctaLabel: "مشاهده سند",
      href: `/projects/${doc.projectId}?tab=documents`,
      sortDate: doc.updatedAt.getTime(),
    });
  }

  const soonThreshold = now.getTime() + 48 * 60 * 60 * 1000;
  for (const inv of params.invitations) {
    if (inv.acceptedAt) continue;
    if (inv.cancelledAt) {
      if (!inv.includeCancelled) continue;
      items.push({
        id: `inv-${inv.id}`,
        priority: 4,
        kind: "INVITE_EXPIRING",
        severityLabel: "دعوت لغوشده",
        tone: "warn",
        title: `دعوت ${inv.email}`,
        subtitle: `${inv.projectName} · دعوت لغو شده و همکار هنوز عضو نیست`,
        ctaLabel: "ارسال دعوت جدید",
        href: `/projects/${inv.projectId}?tab=settings`,
        sortDate: inv.cancelledAt.getTime(),
      });
      continue;
    }
    const expired = inv.expiresAt.getTime() <= now.getTime();
    const expiringSoon = inv.expiresAt.getTime() <= soonThreshold;
    if (!expired && !expiringSoon) continue;
    items.push({
      id: `inv-${inv.id}`,
      priority: 4,
      kind: "INVITE_EXPIRING",
      severityLabel: expired ? "دعوت منقضی" : "نزدیک به انقضا",
      tone: "warn",
      title: `دعوت ${inv.email}`,
      subtitle: `${inv.projectName} · ${expired ? "مهلت لینک تمام شده است" : "در انتظار پذیرش عضو دعوت‌شده"}`,
      ctaLabel: "مدیریت دعوت",
      href: `/projects/${inv.projectId}?tab=settings`,
      sortDate: inv.expiresAt.getTime(),
    });
  }

  for (const git of params.gitIntegrations) {
    if (git.status !== "ERROR") continue;
    items.push({
      id: `git-${git.projectId}`,
      priority: 5,
      kind: "INTEGRATION_ERROR",
      severityLabel: "خطای اتصال کد",
      tone: "danger",
      title: `اختلال در اتصال ${git.projectName}`,
      subtitle: git.lastError || "بررسی تنظیمات Webhook یا توکن لازم است",
      ctaLabel: "بررسی اتصال",
      href: `/projects/${git.projectId}?tab=github`,
      sortDate: git.updatedAt.getTime(),
    });
  }

  if (params.geminiNotice?.show) {
    items.push({
      id: "gemini-not-configured",
      priority: 5,
      kind: "INTEGRATION_ERROR",
      severityLabel: "پیکربندی AI",
      tone: "info",
      title: "دستیار Gemini روی سرور تنظیم نشده است",
      subtitle: "قابلیت‌های پیش‌نویس هوشمند غیرفعال‌اند؛ بقیهٔ سامانه بدون مشکل کار می‌کند",
      ctaLabel: "تنظیمات اتصال",
      href: "/settings",
      sortDate: 0,
    });
  }

  return items.sort((a, b) => {
    if (a.priority !== b.priority) return a.priority - b.priority;
    return b.sortDate - a.sortDate;
  });
}

export type MyTaskBucket = "TODAY" | "UPCOMING" | "OVERDUE" | "IN_PROGRESS" | "OTHER";

export function classifyMyTaskBucket(
  task: { status: string; dueDate: Date | string | null },
  now: Date = new Date()
): MyTaskBucket {
  if (isTaskOverdue(task.dueDate, task.status, now)) return "OVERDUE";
  const d = daysUntil(task.dueDate, now);
  const open = isTaskOpen(task.status);
  if (d === 0 && open) return "TODAY";
  if (d !== null && d > 0 && d <= 7 && open) {
    return "UPCOMING";
  }
  if (normalizeTaskStatus(task.status) === "IN_PROGRESS") return "IN_PROGRESS";
  return "OTHER";
}

export function getClientProjectStageInfo(params: {
  status: string;
  pendingClientCount: number;
  currentTaskTitle?: string | null;
}): {
  statusLabel: string;
  tone: "ok" | "warn" | "muted" | "info";
  stageDescription: string;
} {
  if (params.status === "COMPLETED") {
    return {
      statusLabel: "تکمیل‌شده",
      tone: "ok",
      stageDescription: "وظایف اصلی این پروژه به پایان رسیده است.",
    };
  }
  if (params.status === "PAUSED") {
    return {
      statusLabel: "متوقف‌شده",
      tone: "warn",
      stageDescription: "پیشرفت پروژه به‌طور موقت متوقف شده است.",
    };
  }
  if (params.status === "ARCHIVED") {
    return {
      statusLabel: "بایگانی‌شده",
      tone: "muted",
      stageDescription: "این پروژه به بخش بایگانی منتقل شده است.",
    };
  }
  if (params.pendingClientCount > 0) {
    return {
      statusLabel: "منتظر بررسی شما",
      tone: "warn",
      stageDescription: params.currentTaskTitle
        ? `تمرکز فعلی: «${params.currentTaskTitle}» — پاسخ یا تأیید شما لازم است.`
        : "موردی منتظر بررسی یا پاسخ شماست تا جریان ادامه یابد.",
    };
  }
  if (params.status === "PLANNING") {
    return {
      statusLabel: "در حال برنامه‌ریزی",
      tone: "info",
      stageDescription: params.currentTaskTitle
        ? `آماده‌سازی مرحلهٔ: «${params.currentTaskTitle}»`
        : "مراحل اولیه و وظایف پروژه در حال تنظیم است.",
    };
  }
  return {
    statusLabel: "در حال انجام",
    tone: "info",
    stageDescription: params.currentTaskTitle
      ? `مرحلهٔ فعلی: «${params.currentTaskTitle}»`
      : "تیم اجرایی در حال پیشبرد وظایف تعریف‌شده است.",
  };
}

export function getClientProgressDisplay(done: number, active: number): {
  percent: number | null;
  fractionLabel: string;
  explanation: string;
} {
  if (active <= 0) {
    return {
      percent: null,
      fractionLabel: "",
      explanation: "وظیفهٔ اجراییِ وارد برنامه‌ای در این دامنه ثبت نشده است — اطلاعات کافی نیست",
    };
  }
  const safeDone = Math.max(0, Math.min(done, active));
  const percent = Math.max(0, Math.min(100, Math.round((safeDone / active) * 100)));
  return {
    percent,
    fractionLabel: `${safeDone.toLocaleString("fa-IR")} وظیفه تکمیل‌شده از ${active.toLocaleString("fa-IR")} وظیفه`,
    explanation:
      "تعریف: وظایف اجرایی تکمیل‌شده ÷ وظایف اجرایی وارد برنامه در همین دامنه (بدون بک‌لاگ، لغوشده و زیروظیفه).",
  };
}

export type UpcomingMilestone = {
  title: string;
  date: Date;
  kind: "deadline" | "task" | "event";
};

export function pickNextUpcomingMilestone(params: {
  deadline: Date | string | null;
  tasks: { title: string; dueDate: Date | string | null; status: string }[];
  events: { title: string; eventDate: Date | string }[];
  now?: Date;
}): UpcomingMilestone | null {
  const todayStart = startOfDay(params.now ?? new Date()).getTime();
  const candidates: UpcomingMilestone[] = [];

  if (params.deadline) {
    const dlDate = typeof params.deadline === "string" ? new Date(params.deadline) : params.deadline;
    if (!Number.isNaN(dlDate.getTime()) && startOfDay(dlDate).getTime() >= todayStart) {
      candidates.push({
        title: "موعد تحویل پروژه",
        date: dlDate,
        kind: "deadline",
      });
    }
  }

  for (const t of params.tasks) {
    if (!t.dueDate || !isTaskOpen(t.status)) continue;
    const due = typeof t.dueDate === "string" ? new Date(t.dueDate) : t.dueDate;
    if (!Number.isNaN(due.getTime()) && startOfDay(due).getTime() >= todayStart) {
      candidates.push({
        title: t.title,
        date: due,
        kind: "task",
      });
    }
  }

  for (const e of params.events) {
    const ev = typeof e.eventDate === "string" ? new Date(e.eventDate) : e.eventDate;
    if (!Number.isNaN(ev.getTime()) && startOfDay(ev).getTime() >= todayStart) {
      candidates.push({
        title: e.title,
        date: ev,
        kind: "event",
      });
    }
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => a.date.getTime() - b.date.getTime());
  return candidates[0];
}
