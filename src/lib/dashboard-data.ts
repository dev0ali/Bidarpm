// لایه داده داشبورد — v1.6.6: Membership-first بدون N+1 و با فیلتر دقیق دسترسی

import { db } from "@/lib/db";
import { can, normalizeProjectRole, type ProjectRole } from "@/lib/project-roles";
import { getUserProjectScopes } from "@/lib/access";
import { teamScopeFilter } from "@/lib/team-scope";
import { allowMemberProjectCreation } from "@/lib/settings";
import {
  computeProjectHealth,
  computeProjectTaskProgress,
  isTaskOpen,
  isTaskOverdue,
  normalizeTaskStatus,
  type ProjectHealthStatus,
} from "@/lib/dashboard-helpers";
import { daysUntil, faNum } from "@/lib/format";
import { getActivityHref } from "@/lib/workflow-helpers";

export type DashboardActionGroup = "URGENT" | "APPROVAL" | "REQUEST";

/** برچسب فارسی دسته‌های اقدام — منبع واحد برای ردیف‌ها و فیلترها */
export const ACTION_CATEGORY_LABEL: Record<DashboardActionCategory, string> = {
  REVIEW: "بررسی",
  REPLY: "پاسخ",
  APPROVE: "تأیید",
  FIX: "اصلاح",
  FOLLOWUP: "پیگیری",
  ADMIN: "مدیریت",
};

/**
 * طرح 12-10-26 §4: الگوی ثابت زمان ردیف اقدام —
 * «N روز از مهلت گذشته» / «موعد امروز» / «N روز در انتظار» / «بدون مهلت».
 * اگر موعدی نباشد، از تاریخ مرجع (ثبت/آخرین تغییر) برای «در انتظار» استفاده می‌شود.
 */
export function describeActionTime(
  due: Date | null | undefined,
  reference: Date | null | undefined,
  now: Date
): { label: string; tone: DashboardActionTimeTone; overdue: boolean } {
  if (due) {
    const d = daysUntil(due, now);
    if (d !== null) {
      if (d < 0) return { label: `${faNum(-d)} روز از مهلت گذشته`, tone: "danger", overdue: true };
      if (d === 0) return { label: "موعد امروز", tone: "warn", overdue: false };
      return { label: `${faNum(d)} روز در انتظار`, tone: "muted", overdue: false };
    }
  }
  if (reference) {
    const r = daysUntil(reference, now);
    if (r !== null) {
      if (r === 0) return { label: "همین امروز", tone: "muted", overdue: false };
      return { label: `${faNum(-r)} روز در انتظار`, tone: "muted", overdue: false };
    }
  }
  return { label: "بدون مهلت", tone: "muted", overdue: false };
}

/**
 * دستهٔ اقدام (طرح 12-10-26 §3): چهار دستهٔ پایه از طرح + «پیگیری» (وظایف عقب‌افتاده) و
 * «مدیریت» (فقط برای مدیر سامانه — درخواست‌های بازیابی رمز). فیلتر هر دسته فقط وقتی داده دارد نمایش داده می‌شود.
 */
export type DashboardActionCategory =
  | "REVIEW"
  | "REPLY"
  | "APPROVE"
  | "FIX"
  | "FOLLOWUP"
  | "ADMIN";

export type DashboardActionTimeTone = "danger" | "warn" | "muted";

export type DashboardActionCenterItem = {
  id: string;
  group: DashboardActionGroup;
  groupLabel: string;
  /** دستهٔ فیلترپذیر — برچسب روی ردیف همان categoryLabel است */
  category: DashboardActionCategory;
  categoryLabel: string;
  title: string;
  subtitle: string;
  projectId: string;
  projectName: string;
  href: string;
  actionLabel: string;
  tone: "danger" | "warn" | "info";
  sortMs: number;
  /** طرح 12-10-26 §4: برچسب زمان با الگوی ثابت */
  timeLabel: string;
  timeTone: DashboardActionTimeTone;
  overdue: boolean;
};

export type DashboardUpcomingItem = {
  id: string;
  kind: "TASK" | "MILESTONE";
  title: string;
  projectId: string;
  projectName: string;
  teamName: string | null;
  date: Date;
  daysLeft: number;
  /** وضعیت وظیفه — برای نقطه عطف تهی است (BDR-169-44) */
  status: string | null;
  assigneeName: string | null;
  priority: string;
  overdue: boolean;
  href: string;
};

export type DashboardMyTaskItem = {
  id: string;
  title: string;
  status: string;
  priority: string;
  dueDate: Date | null;
  isBlocked: boolean;
  projectId: string;
  projectName: string;
  teamName: string | null;
  projectColor: string;
  assigneeName: string | null;
  overdue: boolean;
  href: string;
};

export type DashboardProjectItem = {
  id: string;
  name: string;
  description: string | null;
  status: string;
  phase: string;
  healthStatus: string;
  color: string;
  deadline: Date | null;
  clientName: string | null;
  myRole: ProjectRole;
  myTeamName: string | null;
  done: number;
  active: number;
  openTasks: number;
  inProgressTasks: number;
  pendingReviews: number;
  overdueImportant: number;
  managerName: string | null;
  nearestMilestone: { title: string; dueDate: Date } | null;
  lastActivityTitle: string | null;
  lastActivityAt: Date | null;
  health: {
    status: ProjectHealthStatus;
    label: string;
    reason: string;
    tone: "ok" | "warn" | "danger" | "muted";
    source: "MANAGER" | "SYSTEM";
  };
};

export type DashboardRecentActivityItem = {
  id: string;
  type: string;
  title: string;
  summary: string | null;
  projectId: string;
  projectName: string;
  actorName: string;
  actorJobTitle: string;
  actorProjectRole: string;
  createdAt: Date;
  href: string;
};

export type DashboardData = {
  now: Date;
  canCreateProject: boolean;
  clientProjectCount: number;
  taskProjects: { id: string; name: string }[];
  reportProjects: { id: string; name: string }[];
  kpis: {
    activeProjects: number;
    needsAttentionProjects: number;
    openTasks: number;
    myOpenTasks: number;
    /** BDR-169-40: وظایف باز واگذارشده به من (بدون منشن) */
    myAssignedOpenTasks: number;
    pendingActions: number;
    overdueTasks: number;
    /** BDR-169-40: وظایف دیررسِ خودِ کاربر — منبع KPI «دیررس» */
    myOverdueTasks: number;
  };
  projects: DashboardProjectItem[];
  actionCenter: DashboardActionCenterItem[];
  upcomingTasks: DashboardUpcomingItem[];
  myTasks: DashboardMyTaskItem[];
  recentActivities: DashboardRecentActivityItem[];
  unreadMessages: number;
  unreadNotifications: number;
  siteAdmins: { name: string; email: string }[];
};

export async function getDashboardData(user: {
  id: string;
  globalRole: string;
}): Promise<DashboardData> {
  const now = new Date();
  const isAdmin = user.globalRole === "SITE_ADMIN";
  const [scopes, canCreateProject, unreadNotifications, unreadMessages, siteAdmins, pendingResets] =
    await Promise.all([
      getUserProjectScopes(user.id),
      isAdmin ? Promise.resolve(true) : allowMemberProjectCreation(),
      db.notification.count({ where: { userId: user.id, isRead: false } }),
      import("@/lib/chat-unread").then((m) => m.countUnreadMessages(user.id)),
      db.user.findMany({
        where: { globalRole: "SITE_ADMIN", accountStatus: "ACTIVE" },
        select: { name: true, email: true },
        orderBy: { name: "asc" },
        take: 5,
      }),
      // طرح 12-10-26 §3: اقدام‌های مدیریتی — درخواست‌های بازیابی رمز در انتظار بررسی (فقط مدیر سامانه)
      isAdmin
        ? db.passwordResetRequest.findMany({
            where: { status: "PENDING" },
            orderBy: { createdAt: "asc" },
            take: 5,
          })
        : Promise.resolve([]),
    ]);

  // دستهٔ «مدیریت»: حتی وقتی مدیر در پروژه‌ای عضو نیست هم در مرکز اقدام می‌آید
  const adminActions: DashboardActionCenterItem[] = pendingResets.map((r) => {
    const time = describeActionTime(null, r.createdAt, now);
    return {
      id: `admin-reset-${r.id}`,
      group: "REQUEST" as const,
      groupLabel: ACTION_CATEGORY_LABEL.ADMIN,
      category: "ADMIN" as const,
      categoryLabel: ACTION_CATEGORY_LABEL.ADMIN,
      title: `درخواست بازیابی رمز: ${r.email}`,
      subtitle: `کد رهگیری ${r.trackingCode}${r.note ? ` · ${r.note}` : ""}`,
      projectId: "",
      projectName: "مدیریت سامانه",
      href: "/admin/password-resets",
      actionLabel: "بررسی درخواست",
      tone: "warn" as const,
      sortMs: r.createdAt.getTime(),
      timeLabel: time.label,
      timeTone: time.tone,
      overdue: time.overdue,
    };
  });

  const roleByProject = new Map(scopes.map((s) => [s.projectId, s.role]));
  const projectIds = scopes.map((s) => s.projectId);
  // BDR-169-40: شمارش دقیق «وظایف باز من» و «دیررس» (بدون سقف take) برای هم‌خوانی با /tasks
  const myAssignedOpenFilter = {
    assigneeId: user.id,
    projectId: { in: projectIds },
    project: { status: { not: "ARCHIVED" } },
    type: { not: "EPIC" },
    parentTaskId: null,
    status: { notIn: ["COMPLETED", "DONE", "CANCELLED", "CANCELED"] },
  };
  const [myAssignedOpenCount, myOverdueCount] = projectIds.length
    ? await Promise.all([
        db.task.count({ where: myAssignedOpenFilter }),
        db.task.count({
          where: {
            ...myAssignedOpenFilter,
            dueDate: { lt: now },
          },
        }),
      ])
    : [0, 0];
  // حساب چندنقشی (BDR-04): کاربر می‌تواند هم‌زمان کارفرما (نمای محدود) و عضو داخلی باشد.
  const clientProjectCount = scopes.filter((s) => !can(s.role, "manageContent")).length;

  if (projectIds.length === 0) {
    return {
      now,
      canCreateProject,
      clientProjectCount,
      taskProjects: [],
      reportProjects: [],
      kpis: {
        activeProjects: 0,
        needsAttentionProjects: 0,
        openTasks: 0,
        myOpenTasks: 0,
        myAssignedOpenTasks: 0,
        pendingActions: adminActions.length,
        overdueTasks: 0,
        myOverdueTasks: 0,
      },
      projects: [],
      actionCenter: adminActions,
      upcomingTasks: [],
      myTasks: [],
      recentActivities: [],
      unreadMessages,
      unreadNotifications,
      siteAdmins,
    };
  }

  const taskScopeFilters = scopes.map((scope) => {
    const base = can(scope.role, "viewPrivate")
      ? { projectId: scope.projectId }
      : { projectId: scope.projectId, isPrivate: false };
    const teamFilter = teamScopeFilter(scope.teamScope);
    return teamFilter ? { AND: [base, teamFilter] } : base;
  });
  // نقاط عطف، رویدادها و درخواست‌ها در سطح پروژه هستند و به محدودهٔ تیمی وابسته نیستند.
  const milestoneScopeFilters = scopes.map((scope) =>
    can(scope.role, "viewPrivate")
      ? { projectId: scope.projectId }
      : { projectId: scope.projectId, isPrivate: false }
  );
  const decideReviewProjectIds = scopes
    .filter((s) => can(s.role, "decideReview"))
    .map((s) => s.projectId);
  const privateProjectIds = scopes
    .filter((s) => can(s.role, "viewPrivate"))
    .map((s) => s.projectId);

  const [
    projectsRaw,
    allVisibleTasks,
    openReviews,
    milestones,
    calendarEvents,
    ideas,
    conversations,
    blockerLogs,
    activitiesRaw,
  ] = await Promise.all([
    db.project.findMany({
      where: { id: { in: projectIds }, status: { not: "ARCHIVED" } },
      orderBy: { updatedAt: "desc" },
      select: {
        id: true,
        name: true,
        description: true,
        status: true,
        phase: true,
        healthStatus: true,
        healthNote: true,
        color: true,
        deadline: true,
        clientName: true,
        updatedAt: true,
        members: {
          where: { isActive: true, role: "PROJECT_MANAGER" },
          select: { user: { select: { name: true, displayName: true } } },
          take: 1,
        },
      },
    }),
    db.task.findMany({
      where: { OR: taskScopeFilters },
      select: {
        id: true,
        projectId: true,
        title: true,
        status: true,
        priority: true,
        type: true,
        parentTaskId: true,
        dueDate: true,
        isBlocked: true,
        isPrivate: true,
        assigneeId: true,
        updatedAt: true,
        assignee: { select: { id: true, name: true, jobTitle: true } },
      },
      orderBy: [{ dueDate: "asc" }, { updatedAt: "desc" }],
    }),
    decideReviewProjectIds.length > 0
      ? db.taskReview.findMany({
          where: { status: "OPEN", projectId: { in: decideReviewProjectIds } },
          select: {
            id: true,
            projectId: true,
            taskId: true,
            round: true,
            createdAt: true,
            task: {
              select: {
                id: true,
                title: true,
                assignee: { select: { name: true } },
              },
            },
          },
          orderBy: { createdAt: "asc" },
        })
      : Promise.resolve([]),
    db.milestone.findMany({
      where: {
        OR: milestoneScopeFilters,
        status: { not: "COMPLETED" },
      },
      select: {
        id: true,
        projectId: true,
        title: true,
        dueDate: true,
        requiresApproval: true,
        approvedAt: true,
        ownerId: true,
        owner: { select: { name: true } },
      },
      orderBy: { dueDate: "asc" },
    }),
    db.projectEvent.findMany({
      where: { projectId: { in: projectIds } },
      select: {
        id: true,
        projectId: true,
        title: true,
        eventDate: true,
      },
      orderBy: { eventDate: "asc" },
    }),
    db.idea.findMany({
      where: {
        projectId: { in: projectIds },
        status: { in: ["NEW", "REVIEWING", "NEEDS_INFO"] },
      },
      select: {
        id: true,
        projectId: true,
        title: true,
        status: true,
        createdAt: true,
        createdBy: { select: { name: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 15,
    }),
    db.conversation.findMany({
      where: {
        projectId: { in: projectIds },
        status: { not: "CLOSED" },
      },
      select: {
        id: true,
        projectId: true,
        title: true,
        status: true,
        updatedAt: true,
        createdBy: { select: { id: true, name: true, role: true } },
        messages: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: { authorId: true, author: { select: { name: true, role: true } } },
        },
      },
      orderBy: { updatedAt: "desc" },
      take: 15,
    }),
    db.dailyLog.findMany({
      where: {
        projectId: { in: projectIds },
        blockerText: { not: "" },
        isPublished: true,
      },
      select: { projectId: true, blockerText: true },
    }),
    db.activityLog.findMany({
      where: {
        OR: [
          { projectId: { in: projectIds }, isPrivate: false },
          ...(privateProjectIds.length > 0
            ? [{ projectId: { in: privateProjectIds }, isPrivate: true }]
            : []),
        ],
      },
      orderBy: { createdAt: "desc" },
      take: 12,
      select: {
        id: true,
        projectId: true,
        teamId: true,
        isPrivate: true,
        type: true,
        title: true,
        detail: true,
        reason: true,
        actorId: true,
        actorName: true,
        actorJobTitle: true,
        actorProjectRole: true,
        entityType: true,
        entityId: true,
        createdAt: true,
        project: { select: { name: true } },
        actor: { select: { name: true, jobTitle: true } },
      },
    }),
  ]);

  const scopeByProject = new Map(scopes.map((scope) => [scope.projectId, scope.teamScope]));
  const visibleActivities = activitiesRaw.filter((a) => {
    const scope = scopeByProject.get(a.projectId);
    if (!scope) return false;
    if (scope.mode === "ALL") return true;
    if (a.teamId && scope.teamIds.includes(a.teamId)) return true;
    if (!a.teamId && !a.isPrivate) return true;
    return a.actorId === user.id;
  });

  const teamNameRows = await db.projectTeam.findMany({
    where: { projectId: { in: projectIds }, isActive: true },
    select: { id: true, name: true, projectId: true },
  });
  const teamNameMap = new Map(teamNameRows.map((t) => [t.id, t.name]));

  const myMemberships = await db.projectMember.findMany({
    where: { userId: user.id, isActive: true, projectId: { in: projectIds } },
    select: { projectId: true, teamId: true },
  });
  const myTeamByProject = new Map(
    myMemberships.filter((m) => m.teamId).map((m) => [m.projectId, m.teamId as string])
  );

  const projectMap = new Map(projectsRaw.map((p) => [p.id, p]));
  const tasksByProject = new Map<string, (typeof allVisibleTasks)[number][]>();
  for (const t of allVisibleTasks) {
    const list = tasksByProject.get(t.projectId) ?? [];
    list.push(t);
    tasksByProject.set(t.projectId, list);
  }

  const blockerCountMap = new Map<string, number>();
  for (const b of blockerLogs) {
    if (b.blockerText.trim()) {
      blockerCountMap.set(b.projectId, (blockerCountMap.get(b.projectId) ?? 0) + 1);
    }
  }

  const latestActivityByProject = new Map<string, { title: string; createdAt: Date }>();
  for (const act of visibleActivities) {
    if (!latestActivityByProject.has(act.projectId)) {
      latestActivityByProject.set(act.projectId, {
        title: act.title,
        createdAt: act.createdAt,
      });
    }
  }

  const openReviewsByProject = new Map<string, number>();
  for (const r of openReviews) {
    openReviewsByProject.set(r.projectId, (openReviewsByProject.get(r.projectId) ?? 0) + 1);
  }

  const projects: DashboardProjectItem[] = projectsRaw.map((p) => {
    const myRole = roleByProject.get(p.id) ?? "OBSERVER";
    const pTasks = tasksByProject.get(p.id) ?? [];
    const prog = computeProjectTaskProgress(pTasks, {
      forClient: !can(myRole, "viewPrivate"),
    });
    const health = computeProjectHealth({
      status: p.status,
      deadline: p.deadline,
      tasks: pTasks,
      openBlockerCount: blockerCountMap.get(p.id) ?? 0,
      now,
    });
    const latestAct = latestActivityByProject.get(p.id);
    // BDR-08: سلامت — برچسب منبع (مدیر یا سامانه) و حالت «گزارش تازه نداریم»
    // اگر مدیر سلامت دستی ثبت کرده باشد، نظر مدیر ملاک است؛ در غیر این صورت محاسبهٔ سیستمی.
    const manualHealth =
      (p.healthNote && p.healthNote.trim().length > 0) || p.healthStatus !== "ON_TRACK";
    const daysSinceActivity = latestAct
      ? Math.floor((now.getTime() - latestAct.createdAt.getTime()) / 86_400_000)
      : null;
    const effectiveHealth = manualHealth
      ? {
          status: p.healthStatus as ProjectHealthStatus,
          label:
            p.healthStatus === "AT_RISK"
              ? "نیازمند توجه"
              : p.healthStatus === "OFF_TRACK"
                ? "عقب‌افتاده"
                : p.healthStatus === "NO_UPDATE"
                  ? "گزارش تازه نداریم"
                  : "روال عادی",
          reason: p.healthNote?.trim() || "ثبت‌شده توسط مدیر پروژه",
          tone:
            (p.healthStatus === "OFF_TRACK"
              ? "danger"
              : p.healthStatus === "AT_RISK"
                ? "warn"
                : p.healthStatus === "NO_UPDATE"
                  ? "muted"
                  : "ok") as "ok" | "warn" | "danger" | "muted",
          source: "MANAGER" as const,
        }
      : health.status === "NORMAL" && (daysSinceActivity === null || daysSinceActivity >= 7)
        ? {
            status: "NORMAL" as ProjectHealthStatus,
            label: "گزارش تازه نداریم",
            reason:
              daysSinceActivity === null
                ? "هنوز فعالیتی در پروژه ثبت نشده است"
                : `آخرین فعالیت ${daysSinceActivity.toLocaleString("fa-IR")} روز پیش بوده است`,
            tone: "muted" as const,
            source: "SYSTEM" as const,
          }
        : { ...health, source: "SYSTEM" as const };
    const inProgressTasks = pTasks.filter(
      (t) => normalizeTaskStatus(t.status) === "IN_PROGRESS"
    ).length;
    const overdueImportant = pTasks.filter(
      (t) =>
        isTaskOverdue(t.dueDate, t.status, now) &&
        (t.priority === "URGENT" || t.priority === "IMPORTANT")
    ).length;
    const nearestOpenMilestone = milestones
      .filter((m) => m.projectId === p.id && m.dueDate)
      .sort((a, b) => new Date(a.dueDate!).getTime() - new Date(b.dueDate!).getTime())[0];
    const manager = p.members[0]?.user;
    return {
      id: p.id,
      name: p.name,
      description: p.description,
      status: p.status,
      phase: p.phase || "ANALYSIS",
      healthStatus: p.healthStatus,
      color: p.color,
      deadline: p.deadline,
      clientName: p.clientName,
      myRole,
      myTeamName:
        myRole === "PROJECT_MANAGER"
          ? "مدیریت همهٔ تیم‌ها"
          : myTeamByProject.get(p.id)
            ? teamNameMap.get(myTeamByProject.get(p.id)!) ?? null
            : null,
      done: prog.done,
      active: prog.active,
      openTasks: Math.max(0, prog.active - prog.done),
      inProgressTasks,
      pendingReviews: openReviewsByProject.get(p.id) ?? 0,
      overdueImportant,
      managerName: manager?.displayName || manager?.name || null,
      nearestMilestone: nearestOpenMilestone?.dueDate
        ? { title: nearestOpenMilestone.title, dueDate: nearestOpenMilestone.dueDate }
        : null,
      lastActivityTitle: latestAct?.title ?? null,
      lastActivityAt: latestAct?.createdAt ?? null,
      health: effectiveHealth,
    };
  });

  const topLevelTasks = allVisibleTasks.filter(
    (t) => t.type !== "EPIC" && t.type !== "SUBTASK" && !t.parentTaskId
  );

  const openTopTasks = topLevelTasks.filter((t) => isTaskOpen(t.status));
  const overdueTopTasks = openTopTasks.filter((t) => isTaskOverdue(t.dueDate, t.status, now));

  // «وظایف من» = وظایفِ مسئولیت مستقیم کاربر + منشن‌های ساختاریافتهٔ اقدام‌محور (بدون تکرار)
  const [assignedRaw, myMentions] = await Promise.all([
    db.task.findMany({
      where: {
        assigneeId: user.id,
        projectId: { in: projectIds },
        type: { not: "EPIC" },
        parentTaskId: null,
        status: { notIn: ["COMPLETED", "DONE", "CANCELLED", "CANCELED"] },
        ...(!projectIds.length ? { id: "__none__" } : {}),
      },
      select: {
        id: true,
        projectId: true,
        title: true,
        status: true,
        priority: true,
        dueDate: true,
        isBlocked: true,
        isPrivate: true,
        updatedAt: true,
        assignee: { select: { id: true, name: true, jobTitle: true } },
      },
      orderBy: [{ dueDate: "asc" }, { updatedAt: "desc" }],
      take: 20,
    }),
    db.taskMention.findMany({
      where: {
        mentionedUserId: user.id,
        task: {
          projectId: { in: projectIds },
          type: { not: "EPIC" },
          parentTaskId: null,
          status: { notIn: ["COMPLETED", "DONE", "CANCELLED", "CANCELED"] },
          ...(projectIds.length ? {} : { id: "__none__" }),
        },
      },
      select: {
        taskId: true,
        task: {
          select: {
            id: true,
            projectId: true,
            title: true,
            status: true,
            priority: true,
            dueDate: true,
            isBlocked: true,
            isPrivate: true,
            updatedAt: true,
            assignee: { select: { id: true, name: true, jobTitle: true } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 20,
    }),
  ]);

  const myTaskMap = new Map<string, DashboardMyTaskItem>();
  const privacyAllows = (projectId: string, isPrivate: boolean) => {
    const scope = scopes.find((s) => s.projectId === projectId);
    if (!scope) return false;
    if (can(scope.role, "viewPrivate")) return true;
    return !isPrivate;
  };
  for (const t of assignedRaw) {
    const p = projectMap.get(t.projectId);
    myTaskMap.set(t.id, {
      id: t.id,
      title: t.title,
      status: normalizeTaskStatus(t.status),
      priority: t.priority,
      dueDate: t.dueDate,
      isBlocked: t.isBlocked,
      projectId: t.projectId,
      projectName: p?.name ?? "پروژه",
      teamName: (t as { owningTeamId?: string | null }).owningTeamId
        ? teamNameMap.get((t as { owningTeamId?: string | null }).owningTeamId as string) ?? null
        : null,
      projectColor: p?.color ?? "#53046c",
      assigneeName: t.assignee?.name ?? null,
      overdue: isTaskOverdue(t.dueDate, t.status, now),
      href: `/projects/${t.projectId}?tab=tasks&task=${t.id}`,
    });
  }
  for (const mention of myMentions) {
    const t = mention.task;
    if (!t) continue;
    const scope = scopeByProject.get(t.projectId);
    const inScope =
      privacyAllows(t.projectId, t.isPrivate) &&
      (scope?.mode === "ALL" || (scope?.teamIds ?? []).includes((t as { owningTeamId?: string | null }).owningTeamId ?? ""));
    const assignedToMe = t.assignee?.id === user.id;
    if (!inScope && !assignedToMe) continue;
    if (myTaskMap.has(t.id)) continue;
    const p = projectMap.get(t.projectId);
    myTaskMap.set(t.id, {
      id: t.id,
      title: t.title,
      status: normalizeTaskStatus(t.status),
      priority: t.priority,
      dueDate: t.dueDate,
      isBlocked: t.isBlocked,
      projectId: t.projectId,
      projectName: p?.name ?? "پروژه",
      teamName: (t as { owningTeamId?: string | null }).owningTeamId
        ? teamNameMap.get((t as { owningTeamId?: string | null }).owningTeamId as string) ?? null
        : null,
      projectColor: p?.color ?? "#53046c",
      assigneeName: t.assignee?.name ?? null,
      overdue: isTaskOverdue(t.dueDate, t.status, now),
      href: `/projects/${t.projectId}?tab=tasks&task=${t.id}`,
    });
  }
  const myTasks: DashboardMyTaskItem[] = [...myTaskMap.values()].slice(0, 8);

  // ۳ دسته مرکز اقدام
  const actionCenter: DashboardActionCenterItem[] = [];
  const seenKeys = new Set<string>();
  type DraftAction = Omit<
    DashboardActionCenterItem,
    "categoryLabel" | "timeLabel" | "timeTone" | "overdue"
  >;
  // طرح 12-10-26 §4: برچسب زمان یکدست برای همهٔ ردیف‌ها از یک تابع محاسبه می‌شود.
  const pushAction = (
    item: DraftAction,
    time: { due?: Date | null; reference?: Date | null }
  ) => {
    if (seenKeys.has(item.id)) return;
    seenKeys.add(item.id);
    const described = describeActionTime(time.due ?? null, time.reference ?? null, now);
    actionCenter.push({
      ...item,
      categoryLabel: ACTION_CATEGORY_LABEL[item.category],
      timeLabel: described.label,
      timeTone: described.tone,
      overdue: described.overdue,
    });
  };

  // ۱. اقدام فوری: وظایف نیازمند اصلاح، منتظر دیتا یا عقب‌افتاده کاربر
  for (const t of openTopTasks) {
    const pName = projectMap.get(t.projectId)?.name ?? "پروژه";
    const st = normalizeTaskStatus(t.status);
    if (t.assigneeId === user.id && st === "CHANGES_REQUESTED") {
      pushAction({
        id: `task-fix-${t.id}`,
        group: "URGENT",
        groupLabel: "نیازمند رسیدگی",
        category: "FIX",
        title: `اصلاح «${t.title}»`,
        subtitle: `${pName} · ناظر درخواست اصلاح ثبت کرده است`,
        projectId: t.projectId,
        projectName: pName,
        href: `/projects/${t.projectId}?tab=tasks&task=${t.id}`,
        actionLabel: "اصلاح وظیفه",
        tone: "danger",
        sortMs: t.updatedAt.getTime(),
      }, { due: t.dueDate, reference: t.updatedAt });
    } else if (t.assigneeId === user.id && st === "WAITING_FOR_DATA") {
      pushAction({
        id: `task-data-${t.id}`,
        group: "URGENT",
        groupLabel: "نیازمند رسیدگی",
        category: "REPLY",
        title: `تکمیل داده «${t.title}»`,
        subtitle: `${pName} · منتظر دریافت ورودی / داده`,
        projectId: t.projectId,
        projectName: pName,
        href: `/projects/${t.projectId}?tab=tasks&task=${t.id}`,
        actionLabel: "ثبت پاسخ",
        tone: "warn",
        sortMs: t.updatedAt.getTime(),
      }, { due: t.dueDate, reference: t.updatedAt });
    } else if (isTaskOverdue(t.dueDate, t.status, now) && (t.assigneeId === user.id || can(roleByProject.get(t.projectId), "manageTasks"))) {
      pushAction({
        id: `task-overdue-${t.id}`,
        group: "URGENT",
        groupLabel: "نیازمند رسیدگی",
        category: "FOLLOWUP",
        title: `عقب‌افتاده: «${t.title}»`,
        subtitle: `${pName} · مسئول: ${t.assignee?.name ?? "تعیین‌نشده"}`,
        projectId: t.projectId,
        projectName: pName,
        href: `/projects/${t.projectId}?tab=tasks&task=${t.id}`,
        actionLabel: "پیگیری",
        tone: "danger",
        sortMs: t.dueDate ? t.dueDate.getTime() : t.updatedAt.getTime(),
      }, { due: t.dueDate });
    }
  }

  // ۲. در انتظار بررسی / تأیید (Reviewهای باز و وظایف AWAITING_SUPERVISOR_APPROVAL و نقاط عطف منتظر تایید)
  for (const rev of openReviews) {
    const pName = projectMap.get(rev.projectId)?.name ?? "پروژه";
    pushAction({
      id: `review-${rev.taskId}`,
      group: "APPROVAL",
      groupLabel: "منتظر بررسی من",
      category: "REVIEW",
      title: `بررسی «${rev.task.title}»`,
      subtitle: `${pName} · دور ${faNum(rev.round)} · ارسال: ${rev.task.assignee?.name ?? "عضو پروژه"}`,
      projectId: rev.projectId,
      projectName: pName,
      href: `/projects/${rev.projectId}?tab=tasks&task=${rev.taskId}`,
      actionLabel: "بررسی و تصمیم",
      tone: "info",
      sortMs: rev.createdAt.getTime(),
    }, { reference: rev.createdAt });
  }

  for (const t of openTopTasks) {
    const role = roleByProject.get(t.projectId);
    if (
      can(role, "decideReview") &&
      normalizeTaskStatus(t.status) === "AWAITING_SUPERVISOR_APPROVAL"
    ) {
      const pName = projectMap.get(t.projectId)?.name ?? "پروژه";
      pushAction({
        id: `review-${t.id}`,
        group: "APPROVAL",
        groupLabel: "منتظر بررسی من",
        category: "APPROVE",
        title: `در انتظار تأیید ناظر: «${t.title}»`,
        subtitle: `${pName} · مسئول: ${t.assignee?.name ?? "عضو پروژه"}`,
        projectId: t.projectId,
        projectName: pName,
        href: `/projects/${t.projectId}?tab=tasks&task=${t.id}`,
        actionLabel: "مشاهده و تأیید",
        tone: "info",
        sortMs: t.updatedAt.getTime(),
      }, { due: t.dueDate, reference: t.updatedAt });
    }
  }

  for (const ms of milestones) {
    const role = roleByProject.get(ms.projectId);
    if (ms.requiresApproval && !ms.approvedAt && can(role, "decideReview")) {
      const pName = projectMap.get(ms.projectId)?.name ?? "پروژه";
      pushAction({
        id: `ms-approval-${ms.id}`,
        group: "APPROVAL",
        groupLabel: "منتظر بررسی من",
        category: "APPROVE",
        title: `تأیید نقطه عطف: «${ms.title}»`,
        subtitle: `${pName} · مسئول: ${ms.owner?.name ?? "تیم پروژه"}`,
        projectId: ms.projectId,
        projectName: pName,
        href: `/projects/${ms.projectId}?tab=roadmap`,
        actionLabel: "بررسی",
        tone: "info",
        sortMs: ms.dueDate ? ms.dueDate.getTime() : now.getTime(),
      }, { due: ms.dueDate });
    }
  }

  // ۳. درخواست‌ها و گفت‌وگوهای باز
  for (const idea of ideas) {
    const pName = projectMap.get(idea.projectId)?.name ?? "پروژه";
    pushAction({
      id: `idea-${idea.id}`,
      group: "REQUEST",
      groupLabel: "درخواست‌ها و گفت‌وگوهای باز",
      category: "REPLY",
      title: idea.title,
      subtitle: `${pName} · ثبت: ${idea.createdBy.name}`,
      projectId: idea.projectId,
      projectName: pName,
      href: `/projects/${idea.projectId}?tab=conversations&section=ideas&idea=${idea.id}`,
      actionLabel: "مشاهده درخواست",
      tone: "warn",
      sortMs: idea.createdAt.getTime(),
    }, { reference: idea.createdAt });
  }

  for (const conv of conversations) {
    const lastMsg = conv.messages[0];
    const lastAuthorId = lastMsg?.authorId ?? conv.createdBy.id;
    if (lastAuthorId === user.id && conv.status !== "WAITING_CLIENT") continue;
    const pName = projectMap.get(conv.projectId)?.name ?? "پروژه";
    pushAction({
      id: `conv-${conv.id}`,
      group: "REQUEST",
      groupLabel: "درخواست‌ها و گفت‌وگوهای باز",
      category: "REPLY",
      title: conv.title,
      subtitle: `${pName} · ${lastMsg?.author.name ?? conv.createdBy.name}`,
      projectId: conv.projectId,
      projectName: pName,
      href: `/projects/${conv.projectId}?tab=conversations&c=${conv.id}`,
      actionLabel: "پاسخ در گفت‌وگو",
      tone: "info",
      sortMs: conv.updatedAt.getTime(),
    }, { reference: conv.updatedAt });
  }

  // طرح 12-10-26: دیررس‌ها اول، بعد اقدام‌های فوری، سپس بقیه، مدیریت در پایان؛ در هر گروه جدیدترین اول
  actionCenter.push(...adminActions);
  const actionTier = (a: DashboardActionCenterItem) =>
    a.overdue ? 0 : a.tone === "danger" ? 1 : a.category === "ADMIN" ? 3 : 2;
  actionCenter.sort((a, b) => actionTier(a) - actionTier(b) || b.sortMs - a.sortMs);

  // «وظایف پیش‌رو» (v1.6.7): بازهٔ پویا با سقف؛ ترتیب: عقب‌افتاده → نزدیک‌ترین موعد → اولویت
  const PRIORITY_RANK_UP: Record<string, number> = { URGENT: 0, IMPORTANT: 1, NORMAL: 2 };
  const upcomingCandidates = openTopTasks
    .filter((t) => t.dueDate && normalizeTaskStatus(t.status) !== "BACKLOG")
    .map((t) => ({
      task: t,
      overdue: isTaskOverdue(t.dueDate, t.status, now),
      daysLeft: daysUntil(t.dueDate, now) ?? 9999,
    }));
  upcomingCandidates.sort((a, b) => {
    if (a.overdue !== b.overdue) return a.overdue ? -1 : 1;
    if (a.overdue && b.overdue) {
      const pr = (PRIORITY_RANK_UP[a.task.priority] ?? 9) - (PRIORITY_RANK_UP[b.task.priority] ?? 9);
      if (pr !== 0) return pr;
    }
    if (a.daysLeft !== b.daysLeft) return a.daysLeft - b.daysLeft;
    return (PRIORITY_RANK_UP[a.task.priority] ?? 9) - (PRIORITY_RANK_UP[b.task.priority] ?? 9);
  });

  // BDR-06: بازهٔ «پیش‌رو» واقعی و قابل پیش‌بینی است — پیش‌فرض ۷ روز آینده؛
  // عقب‌افتاده‌ها جدا برچسب می‌خورند و بازه در رابط قابل تغییر است (۷/۱۴/۳۰ روز).
  // BDR-169-44 §1: موعد وظایف + نقاط عطف پروژه‌ها با هم مرتب می‌شوند (عقب‌افتاده‌ها اول).
  const upcomingTasks: DashboardUpcomingItem[] = upcomingCandidates
    .filter((c) => c.overdue || c.daysLeft <= 30)
    .slice(0, 15)
    .map((c) => {
      const t = c.task;
      const p = projectMap.get(t.projectId);
      return {
        id: `up-task-${t.id}`,
        kind: "TASK" as const,
        title: t.title,
        projectId: t.projectId,
        projectName: p?.name ?? "پروژه",
        teamName: (t as { owningTeamId?: string | null }).owningTeamId
          ? teamNameMap.get((t as { owningTeamId?: string | null }).owningTeamId as string) ?? null
          : null,
        date: t.dueDate!,
        daysLeft: Math.max(0, c.daysLeft),
        status: normalizeTaskStatus(t.status),
        assigneeName: t.assignee?.name ?? null,
        priority: t.priority,
        overdue: c.overdue,
        href: `/projects/${t.projectId}?tab=tasks&task=${t.id}`,
      };
    });

  // BDR-169-44 §1: نقاط عطف پروژه‌های قابل مشاهدهٔ کاربر هم در فهرست پیش‌رو می‌آیند.
  for (const ms of milestones) {
    if (!ms.dueDate) continue;
    const target = new Date(ms.dueDate);
    if (Number.isNaN(target.getTime())) continue;
    const daysLeft = Math.floor((target.getTime() - now.getTime()) / 86_400_000);
    const overdue = daysLeft < 0;
    if (!overdue && daysLeft > 30) continue;
    const p = projectMap.get(ms.projectId);
    upcomingTasks.push({
      id: `up-ms-${ms.id}`,
      kind: "MILESTONE",
      title: `نقطهٔ عطف: ${ms.title}`,
      projectId: ms.projectId,
      projectName: p?.name ?? "پروژه",
      teamName: null,
      date: target,
      daysLeft: Math.max(0, daysLeft),
      status: null,
      assigneeName: null,
      priority: "NORMAL",
      overdue,
      href: `/projects/${ms.projectId}?tab=roadmap`,
    });
  }
  upcomingTasks.sort((a, b) => {
    if (a.overdue !== b.overdue) return a.overdue ? -1 : 1;
    if (a.daysLeft !== b.daysLeft) return a.daysLeft - b.daysLeft;
    return a.date.getTime() - b.date.getTime();
  });
  upcomingTasks.splice(15);

  // فعالیت‌های اخیر واقعی (۶ تا ۸ مورد) با snapshot انجام‌دهنده و نقش پروژه‌ای
  const recentActivities: DashboardRecentActivityItem[] = visibleActivities.slice(0, 8).map((a) => {
    const fallbackRole = roleByProject.get(a.projectId);
    const actorName = a.actorName?.trim() || a.actor?.name || "عضو پروژه";
    const actorJobTitle = a.actorJobTitle?.trim() || a.actor?.jobTitle || "";
    const actorProjectRole =
      a.actorProjectRole?.trim() || (fallbackRole ? normalizeProjectRole(fallbackRole) : "");
    let href = getActivityHref(a.projectId, a.type, false);
    if (a.entityType === "TASK" && a.entityId) {
      href = `/projects/${a.projectId}?tab=tasks&task=${a.entityId}`;
    } else if (a.entityType === "DOCUMENT" && a.entityId) {
      href = `/projects/${a.projectId}?tab=documents`;
    }
    return {
      id: a.id,
      type: a.type,
      title: a.title,
      summary: a.detail || a.reason || null,
      projectId: a.projectId,
      projectName: a.project.name,
      actorName,
      actorJobTitle,
      actorProjectRole,
      createdAt: a.createdAt,
      href,
    };
  });

  const taskProjects = projectsRaw
    .filter((p) => can(roleByProject.get(p.id), "manageTasks"))
    .map((p) => ({ id: p.id, name: p.name }));
  const reportProjects = projectsRaw
    .filter((p) => can(roleByProject.get(p.id), "publishReports"))
    .map((p) => ({ id: p.id, name: p.name }));

  const activeProjectsCount = projectsRaw.filter(
    (p) => p.status === "ACTIVE" || p.status === "OPERATING"
  ).length;
  const needsAttentionProjectsCount = projects.filter(
    (p) => p.health.status === "ATTENTION" || p.health.status === "OVERDUE"
  ).length;

  return {
    now,
    canCreateProject,
    clientProjectCount,
    taskProjects,
    reportProjects,
    kpis: {
      activeProjects: activeProjectsCount,
      needsAttentionProjects: needsAttentionProjectsCount,
      openTasks: openTopTasks.length,
      myOpenTasks: myTasks.length,
      // BDR-169-40: «وظایف باز من» فقط واگذارشده به من است (بدون منشن) — شمارش دقیق.
      myAssignedOpenTasks: myAssignedOpenCount,
      pendingActions: actionCenter.length,
      overdueTasks: overdueTopTasks.length,
      // BDR-169-40/44: «دیررس» داشبورد و «موعد عقب‌افتاده» تقویم از یک منبع محاسبه می‌شوند.
      myOverdueTasks: myOverdueCount,
    },
    projects,
    actionCenter,
    upcomingTasks,
    myTasks: myTasks.slice(0, 8),
    recentActivities,
    unreadMessages,
    unreadNotifications,
    siteAdmins,
  };
}
