import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireDeveloper } from "@/lib/session";
import { requireProjectAccess, getTaskProgress } from "@/lib/access";
import { activityScopeWhere } from "@/lib/team-scope";
import { ProjectHeader } from "@/components/app/project/project-header";
import { ProjectTabs, type TabKey } from "@/components/app/project/project-tabs";
import { OverviewTab } from "@/components/app/project/overview-tab";
import { TasksTab } from "@/components/app/project/tasks-tab";
import { RoadmapTab } from "@/components/app/project/roadmap-tab";
import { DocumentsTab } from "@/components/app/project/documents-tab";
import { LogsTab } from "@/components/app/project/logs-tab";
import { GithubTab } from "@/components/app/project/github-tab";
import { ConversationsTab } from "@/components/app/project/conversations-tab";
import { IdeasTab } from "@/components/app/project/ideas-tab";
import { SettingsTab } from "@/components/app/project/settings-tab";
import { listProjectTeams, listTeamGrants } from "@/lib/actions/project-teams";
import { MembersTab } from "@/components/app/project/members-tab";
import { ProjectContextBar } from "@/components/app/project/project-context-bar";
import { ProjectFilesSection } from "@/components/app/project/project-files-section";
import { ProjectChatDisabledNotice } from "@/components/app/project/project-chat-disabled-notice";
import { humanSize } from "@/lib/format";
import { type CalendarEvent } from "@/components/app/project/calendar-tab";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { computeProjectHealth, pickNextUpcomingMilestone } from "@/lib/dashboard-helpers";
import { parseLabelsJson } from "@/lib/workflow-helpers";
import { projectRoleLabel } from "@/lib/project-roles";
import { evaluateProjectAutomations, getProjectAutomationRules } from "@/lib/automation-engine";
import { faNum } from "@/lib/format";
import { cn } from "@/lib/utils";

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<Metadata> {
  // BDR-169-25: عنوان تب مرورگر با مسیر صفحه هماهنگ است.
  const { id } = await params;
  const sp = await searchParams;
  const tab = typeof sp.tab === "string" ? sp.tab : "overview";
  const project = await db.project.findUnique({ where: { id }, select: { name: true } });
  if (!project) return { title: "پروژه · بیدار" };
  const tabTitle =
    tab === "tasks"
      ? "کارها"
      : tab === "roadmap"
        ? "زمان‌بندی"
        : tab === "conversations"
          ? "گفت‌وگوها"
          : tab === "documents"
            ? "اسناد"
            : tab === "logs"
              ? "گزارش‌های روزانه"
              : tab === "members"
                ? "اعضا"
                : tab === "settings"
                  ? "تنظیمات"
                  : null;
  return {
    title: `${tabTitle ? tabTitle + " · " : ""}${project.name} · بیدار`,
  };
}

const TABS: TabKey[] = [
  "overview",
  "tasks",
  "roadmap",
  "documents",
  "logs",
  "github",
  "conversations",
  "ideas",
  "calendar",
  "members",
  "files",
  "settings",
];

export default async function ProjectPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    tab?: string;
    section?: string;
    doc?: string;
    c?: string;
    month?: string;
    task?: string;
    log?: string;
    idea?: string;
    created?: string;
    new?: string;
    legacyChat?: string;
  }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const user = await requireDeveloper();
  // BDR-169-73 (v1.6.9.8): نقش کارفرما نمای داخلی پروژه را نمی‌بیند؛ به نمای امن کارفرما هدایت می‌شود.
  if (user.role === "CLIENT") redirect(`/client/projects/${id}`);
  const access = await requireProjectAccess(id, user);
  // محدودهٔ تیمی وظایف (v1.6.7): مدیر پروژه همهٔ تیم‌ها؛ بقیه فقط تیم خود و مجوزهای صریح.
  const teamScopeFilterObj =
    access.teamScope.mode === "ALL"
      ? {}
      : { owningTeamId: { in: access.teamScope.teamIds.length ? access.teamScope.teamIds : ["__none__"] } };
  const taskVisibilityWhere = {
    AND: [access.can("viewPrivate") ? {} : ({ isPrivate: false } as const), teamScopeFilterObj],
  };
  // نقش‌های قدیمی ذی‌نفع/مشاهده‌گر (پیش از مهاجرت ۱.۶.۶) نمای امن اختصاصی خود را می‌بینند
  const rawAccessRole = access.role as string;
  if (rawAccessRole === "STAKEHOLDER" || rawAccessRole === "VIEWER") {
    redirect(
      `/client/projects/${id}${sp.tab === "chat" ? "?tab=conversations&legacyChat=1" : ""}`
    );
  }
  // Keep old bookmarks and notifications useful without reopening group chat.
  if (sp.tab === "chat") redirect(`/projects/${id}?tab=conversations&legacyChat=1`);
  const canViewPrivate = access.can("viewPrivate");

  const tab = (TABS.includes(sp.tab as TabKey) ? sp.tab : "overview") as TabKey;

  await evaluateProjectAutomations(id);

  const [project, savedViews, automationRules] = await Promise.all([
    db.project.findUnique({
      where: { id },
      include: {
        members: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
                role: true,
                displayName: true,
                username: true,
                jobTitle: true,
                accountStatus: true,
                avatarFile: { select: { id: true, deletedAt: true } },
              },
            },
          },
        },
        documents: {
          orderBy: { type: "asc" },
          include: {
            versions: {
              orderBy: { createdAt: "desc" },
              take: 10,
              include: { createdBy: { select: { name: true } } },
            },
          },
        },
        tasks: {
          where: taskVisibilityWhere,
          orderBy: [{ position: "asc" }, { updatedAt: "desc" }],
          include: {
            createdBy: { select: { name: true } },
            assignee: { select: { id: true, name: true, displayName: true } },
            document: { select: { id: true, title: true } },
            epic: { select: { id: true, title: true } },
            targetRelease: { select: { id: true, version: true, title: true } },
            milestone: { select: { id: true, title: true } },
            owningTeam: { select: { id: true, name: true } },
            subtasks: {
              where: canViewPrivate ? undefined : { isPrivate: false },
              orderBy: [{ position: "asc" }, { createdAt: "asc" }],
              select: {
                id: true,
                title: true,
                status: true,
                priority: true,
                isPrivate: true,
                dueDate: true,
              },
            },
            outgoingLinks: {
              where: canViewPrivate ? undefined : { targetTask: { isPrivate: false } },
              include: {
                targetTask: { select: { id: true, title: true, status: true, type: true } },
              },
            },
            incomingLinks: {
              where: canViewPrivate ? undefined : { sourceTask: { isPrivate: false } },
              include: {
                sourceTask: { select: { id: true, title: true, status: true, type: true } },
              },
            },
            linkedCommits: {
              select: { id: true, sha: true, message: true },
              orderBy: { committedAt: "desc" },
              take: 5,
            },
            reviews: {
              orderBy: { createdAt: "desc" },
              take: 10,
            },
            revisions: {
              orderBy: { createdAt: "desc" },
              take: 20,
            },
          },
        },
        milestones: {
          where: canViewPrivate ? undefined : { isPrivate: false },
          orderBy: [{ dueDate: "asc" }, { position: "asc" }],
        },
        projectUpdates: {
          orderBy: { createdAt: "desc" },
        },
        dailyLogs: {
          orderBy: [{ logDate: "desc" }, { createdAt: "desc" }],
          include: { createdBy: { select: { name: true } } },
        },
        activities: {
          where: activityScopeWhere(access.role, access.teamScope, user.id),
          orderBy: { createdAt: "desc" },
          take: 40,
        },
        conversations: {
          orderBy: { updatedAt: "desc" },
          include: {
            createdBy: { select: { role: true } },
            messages: {
              orderBy: { createdAt: "asc" },
              include: { author: { select: { id: true, name: true, role: true } } },
            },
            _count: { select: { messages: true } },
          },
        },
        ideas: {
          orderBy: { createdAt: "desc" },
          include: {
            createdBy: { select: { name: true, role: true } },
            convertedTask: { select: { id: true, title: true, status: true } },
          },
        },
        projectTeams: {
          orderBy: [{ position: "asc" }, { createdAt: "asc" }],
        },
        events: { orderBy: { eventDate: "asc" } },
        releases: {
          orderBy: { createdAt: "desc" },
          include: {
            tasks: {
              select: {
                id: true,
                title: true,
                status: true,
                type: true,
                parentTaskId: true,
                isPrivate: true,
              },
            },
          },
        },
        invitations: {
          orderBy: { createdAt: "desc" },
          take: 30,
          include: { inviter: { select: { name: true, displayName: true } } },
        },
        gitIntegration: {
          include: {
            commits: {
              orderBy: { committedAt: "desc" },
              take: 50,
              include: { linkedTask: { select: { id: true, title: true } } },
            },
          },
        },
      },
    }),
    db.savedView.findMany({
      where: {
        userId: user.id,
        OR: [{ projectId: id }, { projectId: null }],
        viewType: { in: ["BOARD", "LIST", "BACKLOG"] },
      },
      orderBy: { createdAt: "desc" },
    }),
    getProjectAutomationRules(id),
  ]);
  const myMember = project.members.find((m) => m.userId === user.id);
  const myMembershipTeamName = myMember?.teamId
    ? (project.projectTeams.find((t) => t.id === myMember.teamId)?.name ?? null)
    : null;

  // BDR-169-14: نوار زمینهٔ نقش، تیم و محدودهٔ دید — دادهٔ آن در همین صفحه ساخته می‌شود.
  const myTeamId = myMember?.teamId ?? null;
  const teamById = new Map(project.projectTeams.map((t) => [t.id, t.name]));
  const otherTeamCount =
    access.teamScope.mode === "TEAMS"
      ? access.teamScope.teamIds.filter((tid) => tid !== myTeamId).length
      : 0;
  const viewLabel =
    access.teamScope.mode === "ALL"
      ? "همهٔ تیم‌ها"
      : myTeamId && access.teamScope.teamIds.includes(myTeamId)
        ? otherTeamCount > 0
          ? `تیم پروژهٔ من + ${faNum(otherTeamCount)} تیم دیگر`
          : "فقط تیم پروژهٔ من"
        : access.teamScope.teamIds.length > 0
          ? `${faNum(access.teamScope.teamIds.length)} تیم با مجوز دید`
          : "بدون تیم";
  const visibleTeams =
    access.teamScope.mode === "ALL"
      ? project.projectTeams.map((t) => ({ name: t.name, source: "مدیر پروژه — همهٔ تیم‌ها" }))
      : access.teamScope.teamIds
          .map((tid) => {
            const name = teamById.get(tid);
            return name
              ? { name, source: tid === myTeamId ? "عضویت" : "مجوز بین‌تیمی" }
              : null;
          })
          .filter((t): t is { name: string; source: string } => t !== null);

  if (!project) notFound();

  const progress = await getTaskProgress(id, { forClient: !canViewPrivate });
  const pendingInvites = project.invitations.filter(
    (i) => !i.acceptedAt && !i.cancelledAt && i.expiresAt > new Date()
  );
  const topLevelTasks = project.tasks.filter(
    (t) => t.type !== "EPIC" && t.type !== "SUBTASK" && !t.parentTaskId
  );

  const openBlockerCount =
    project.dailyLogs.filter((l) => Boolean(l.blockerText.trim())).length +
    topLevelTasks.filter((t) => t.isBlocked && t.status !== "DONE" && t.status !== "CANCELED")
      .length;

  const suggestedHealth = computeProjectHealth({
    status: project.status,
    deadline: project.deadline,
    tasks: topLevelTasks.map((t) => ({ status: t.status, dueDate: t.dueDate })),
    openBlockerCount,
  });

  const nextMilestone = pickNextUpcomingMilestone({
    deadline: project.deadline,
    tasks: topLevelTasks,
    events: [
      ...project.events,
      ...project.milestones
        .filter((m) => m.dueDate && m.status !== "COMPLETED")
        .map((m) => ({ title: m.title, eventDate: m.dueDate! })),
    ],
  });

  const calendarEvents: CalendarEvent[] = [];
  if (project.deadline) {
    calendarEvents.push({
      id: `deadline-${project.id}`,
      title: "موعد تحویل پروژه",
      date: project.deadline,
      href: `/projects/${id}?tab=overview`,
      kind: "deadline",
      isCompleted: project.status === "COMPLETED" || project.status === "ARCHIVED",
    });
  }
  for (const m of project.milestones) {
    if (m.dueDate) {
      calendarEvents.push({
        id: `milestone-${m.id}`,
        title: m.title,
        date: m.dueDate,
        href: `/projects/${id}?tab=roadmap`,
        kind: "milestone",
        isCompleted: m.status === "COMPLETED",
      });
    }
  }
  for (const t of topLevelTasks) {
    if (t.dueDate) {
      calendarEvents.push({
        id: `task-${t.id}`,
        title: t.title,
        date: t.dueDate,
        href: `/projects/${id}?tab=tasks&task=${t.id}`,
        kind: "task",
        isCompleted: t.status === "DONE" || t.status === "CANCELED",
      });
    }
  }
  for (const l of project.dailyLogs) {
    if (l.isPublished) {
      calendarEvents.push({
        id: `log-${l.id}`,
        title: "گزارش پیشرفت منتشرشده",
        date: l.logDate,
        href: `/projects/${id}?tab=logs&log=${l.id}`,
        kind: "log",
        isCompleted: true,
      });
    }
  }
  for (const r of project.releases) {
    const dt = r.targetDate ?? r.publishedAt;
    if (dt) {
      calendarEvents.push({
        id: `release-${r.id}`,
        title: `نسخهٔ ${r.version}`,
        date: dt,
        href: `/projects/${id}?tab=logs`,
        kind: "release",
        isCompleted: r.status === "PUBLISHED",
      });
    }
  }
  for (const e of project.events) {
    calendarEvents.push({
      id: `event-${e.id}`,
      title: e.title,
      date: e.eventDate,
      href: `/projects/${id}?tab=roadmap&section=calendar`,
      kind: "event",
      // BDR-18: رویداد زمان‌دار با ساعت نمایش داده می‌شود؛ موعد بدون ساعت جدا می‌ماند.
      time: e.eventTime ?? undefined,
    });
  }

  const openConversationsCount = project.conversations.filter((c) => c.status !== "CLOSED").length;
  const openIdeasCount = project.ideas.filter((i) =>
    ["NEW", "REVIEWING", "NEEDS_INFO"].includes(i.status)
  ).length;

  const counts: Partial<Record<TabKey, number>> = {
    tasks: topLevelTasks.length,
    conversations: openConversationsCount,
    ideas: openIdeasCount,
  };

  const discussionSection: "conversations" | "ideas" =
    tab === "ideas" || sp.section === "ideas" ? "ideas" : "conversations";

  const docsSection: "documents" | "files" =
    tab === "files" || sp.section === "files" ? "files" : "documents";

  const roadmapInitialSection: "timeline" | "calendar" =
    tab === "calendar" || sp.section === "calendar" ? "calendar" : "timeline";

  const projectLabels = parseLabelsJson(project.labelsJson);

  // v1.5: کاندیدهای افزودن عضو = کاربران فعالِ سازمان که عضو فعال این پروژه نیستند
  const activeMemberIds = new Set(
    project.members.filter((m) => m.isActive).map((m) => m.user.id)
  );
  const allActiveUsers = await db.user.findMany({
    where: { accountStatus: "ACTIVE" },
    select: {
      id: true,
      name: true,
      displayName: true,
      username: true,
      jobTitle: true,
      avatarFile: { select: { id: true, deletedAt: true } },
    },
    orderBy: { name: "asc" },
  });
  const [projectTeams, teamGrants] = await Promise.all([
    listProjectTeams(id, { withCounts: true }),
    access.role === "PROJECT_MANAGER"
      ? listTeamGrants(id)
      : Promise.resolve([] as Awaited<ReturnType<typeof listTeamGrants>>),
  ]);

  const memberCandidates = allActiveUsers
    .filter((u) => !activeMemberIds.has(u.id))
    .map((u) => ({
      id: u.id,
      name: u.displayName || u.name,
      username: u.username ?? "",
      jobTitle: u.jobTitle ?? "",
      avatarUrl:
        u.avatarFile && !u.avatarFile.deletedAt
          ? `/api/files/${u.avatarFile.id}`
          : null,
    }));

  return (
    <div>
      <nav
        aria-label="مسیر صفحه"
        className="mb-3 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground sm:mb-4"
      >
        <Link
          href="/projects"
          className="rounded font-medium transition-colors hover:text-primary"
        >
          پروژه‌ها
        </Link>
        <span aria-hidden="true">/</span>
        <span className="max-w-[12rem] truncate">{project.name}</span>
        {tab !== "overview" ? (
          <>
            <span aria-hidden="true">/</span>
            <span className="font-semibold text-foreground" aria-current="page">
              {tab === "tasks"
                ? "کارها"
                : tab === "roadmap"
                  ? "زمان‌بندی"
                  : tab === "conversations"
                    ? "گفت‌وگوها"
                    : tab === "documents"
                      ? "اسناد"
                      : tab === "logs"
                        ? "گزارش‌ها"
                        : tab === "members"
                          ? "اعضا"
                          : "تنظیمات"}
            </span>
          </>
        ) : null}
      </nav>
      <ProjectHeader
        project={{
          ...project,
          members: project.members.map((m) => ({
            role: m.role,
            userId: m.userId,
            user: {
              name: m.user.displayName || m.user.name,
              avatarUrl:
                m.user.avatarFile && !m.user.avatarFile.deletedAt
                  ? `/api/files/${m.user.avatarFile.id}`
                  : null,
            },
          })),
        }}
        done={progress.done}
        active={progress.active}
        suggestedHealth={suggestedHealth}
        currentUserId={user.id}
      />
      {project.status === "PAUSED" ? (
        <Alert variant="destructive" className="mb-4">
          <AlertDescription>
            این پروژه متوقف است؛ ثبت تغییر جدید ممکن نیست. مشاهدهٔ محتوا و گفت‌وگوها ادامه دارد.
          </AlertDescription>
        </Alert>
      ) : null}
      <ProjectContextBar
        roleLabel={projectRoleLabel(access.role)}
        teamLabel={myMembershipTeamName}
        viewLabel={viewLabel}
        visibleTeams={visibleTeams}
      />
      <ProjectTabs projectId={id} active={tab} counts={counts} showDeveloperTools />
      {sp.legacyChat === "1" && <ProjectChatDisabledNotice projectId={id} />}

      {tab === "overview" && (
        <OverviewTab
          project={{
            id: project.id,
            status: project.status,
            healthStatus: project.healthStatus,
            healthNote: project.healthNote,
            deadline: project.deadline,
            doneCount: progress.done,
            activeCount: progress.active,
            description: project.description,
            goal: project.goal,
            nextMilestone,
            latestLog: project.dailyLogs[0] ?? null,
            activities: project.activities,
            tasks: topLevelTasks.filter((t) => t.status !== "DONE" && t.status !== "CANCELED"),
            conversations: project.conversations.filter((c) => c.status === "WAITING_CLIENT"),
            documents: project.documents,
            gitStatus: project.gitIntegration?.status ?? "NOT_CONNECTED",
            hasClientMember:
              project.members.some(
                (m) => m.role === "CLIENT" || m.role === "STAKEHOLDER" || m.role === "PRODUCT_MANAGER"
              ) || pendingInvites.length > 0,
            created: sp.created === "1",
          }}
        />
      )}

      {tab === "tasks" && (
        <TasksTab
          projectId={id}
          tasks={project.tasks}
          documents={project.documents.map((d) => ({ id: d.id, title: d.title }))}
          releases={project.releases.map((r) => ({
            id: r.id,
            version: r.version,
            title: r.title,
            status: r.status,
          }))}
          milestones={project.milestones.map((m) => ({
            id: m.id,
            title: m.title,
            dueDate: m.dueDate,
            status: m.status,
          }))}
          projectLabels={projectLabels}
          savedViews={savedViews}
          conversations={project.conversations.map((c) => ({
            id: c.id,
            title: c.title,
            status: c.status,
            taskId: c.taskId,
          }))}
          activities={project.activities}
          viewerRole={access.role}
          readOnly={access.role === "OBSERVER"}
          teams={project.projectTeams}
          myTeamName={access.role === "PROJECT_MANAGER" ? "مدیریت همهٔ تیم‌ها" : myMembershipTeamName}
          currentUserId={user.id}
          selectedTaskId={sp.task}
          openNew={sp.new === "1"}
        />
      )}

      {(tab === "roadmap" || tab === "calendar") && (
        <RoadmapTab
          projectId={id}
          tasks={project.tasks}
          milestones={project.milestones}
          releases={project.releases}
          calendarEvents={calendarEvents}
          month={sp.month}
          canManage
          initialSection={roadmapInitialSection}
        />
      )}

      {(tab === "documents" || tab === "files") && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-border/70 bg-muted/75 p-1">
              <Link
                href={`/projects/${id}?tab=documents`}
                className={cn(
                  "rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap sm:text-sm",
                  docsSection === "documents"
                    ? "bg-primary font-semibold text-primary-foreground shadow-xs"
                    : "text-muted-foreground hover:bg-card/80 hover:text-foreground"
                )}
              >
                اسناد پروژه ({faNum(project.documents.length)})
              </Link>
              <Link
                href={`/projects/${id}?tab=documents&section=files`}
                className={cn(
                  "rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap sm:text-sm",
                  docsSection === "files"
                    ? "bg-primary font-semibold text-primary-foreground shadow-xs"
                    : "text-muted-foreground hover:bg-card/80 hover:text-foreground"
                )}
              >
                فایل‌ها و پیوست‌ها
              </Link>
            </div>
            <p className="text-xs text-muted-foreground">
              {docsSection === "documents"
                ? "مستندات کلیدی پروژه با کنترل انتشار برای مدیران و ناظران"
                : "فایل‌های ضمیمهٔ پروژه و پیوست‌های مشترک"}
            </p>
          </div>

          {docsSection === "documents" ? (
            <DocumentsTab projectId={id} documents={project.documents} selectedDocId={sp.doc} />
          ) : (
            <ProjectFilesSection projectId={id} />
          )}
        </div>
      )}

      {tab === "logs" && (
        <LogsTab
          projectId={id}
          logs={project.dailyLogs}
          selectedLogId={sp.log}
          projectUpdates={project.projectUpdates}
          currentHealthStatus={project.healthStatus}
          releases={project.releases}
          activities={project.activities}
        />
      )}

      {(tab === "conversations" || tab === "ideas") && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-border/70 bg-muted/75 p-1">
              <Link
                href={`/projects/${id}?tab=conversations`}
                className={cn(
                  "rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap sm:text-sm",
                  discussionSection === "conversations"
                    ? "bg-primary font-semibold text-primary-foreground shadow-xs"
                    : "text-muted-foreground hover:bg-card/80 hover:text-foreground"
                )}
              >
                گفت‌وگوهای رسمی و تأییدها
                {openConversationsCount > 0 && (
                  <span
                    className={cn(
                      "mr-1.5 rounded-full px-1.5 py-0.5 text-xs tabular-nums",
                      discussionSection === "conversations"
                        ? "bg-white/25 text-white"
                        : "bg-card text-muted-foreground"
                    )}
                  >
                    {faNum(openConversationsCount)}
                  </span>
                )}
              </Link>
              <Link
                href={`/projects/${id}?tab=conversations&section=ideas`}
                className={cn(
                  "rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap sm:text-sm",
                  discussionSection === "ideas"
                    ? "bg-primary font-semibold text-primary-foreground shadow-xs"
                    : "text-muted-foreground hover:bg-card/80 hover:text-foreground"
                )}
              >
                مرکز درخواست‌ها و پیشنهادها
                {openIdeasCount > 0 && (
                  <span
                    className={cn(
                      "mr-1.5 rounded-full px-1.5 py-0.5 text-xs tabular-nums",
                      discussionSection === "ideas"
                        ? "bg-white/25 text-white"
                        : "bg-card text-muted-foreground"
                    )}
                  >
                    {faNum(openIdeasCount)}
                  </span>
                )}
              </Link>
            </div>
            <p className="text-xs text-muted-foreground">
              {discussionSection === "conversations"
                ? "سؤال، هماهنگی و تأیید رسمی بین اعضای پروژه و ناظران"
                : "گزارش باگ، قابلیت جدید یا تغییر در پروژه"}
            </p>
          </div>

          {discussionSection === "conversations" ? (
            <ConversationsTab
              projectId={id}
              currentUserId={user.id}
              conversations={project.conversations}
              selectedId={sp.c}
              tasks={topLevelTasks.map((t) => ({ id: t.id, title: t.title }))}
              participants={project.members
                .filter((m) => m.user.email !== user.email)
                .map((m) => ({ name: m.user.name, role: m.role }))}
            />
          ) : (
            <IdeasTab
              projectId={id}
              ideas={project.ideas}
              canManage
              isProjectManager={access.role === "PROJECT_MANAGER"}
              teams={project.projectTeams.map((t) => ({ id: t.id, name: t.name }))}
              currentUserId={user.id}
              selectedIdeaId={sp.idea}
            />
          )}
        </div>
      )}

      {(tab === "settings" || tab === "github" || tab === "members") && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-border/70 bg-muted/75 p-1">
              <Link
                href={`/projects/${id}?tab=settings`}
                className={cn(
                  "rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap sm:text-sm",
                  tab === "settings"
                    ? "bg-primary font-semibold text-primary-foreground shadow-xs"
                    : "text-muted-foreground hover:bg-card/80 hover:text-foreground"
                )}
              >
                تنظیمات پروژه و دعوت همکار
              </Link>
              <Link
                href={`/projects/${id}?tab=members`}
                className={cn(
                  "rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap sm:text-sm",
                  tab === "members"
                    ? "bg-primary font-semibold text-primary-foreground shadow-xs"
                    : "text-muted-foreground hover:bg-card/80 hover:text-foreground"
                )}
              >
                اعضا و نقش‌ها
              </Link>
              <Link
                href={`/projects/${id}?tab=github`}
                className={cn(
                  "rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap sm:text-sm",
                  tab === "github"
                    ? "bg-primary font-semibold text-primary-foreground shadow-xs"
                    : "text-muted-foreground hover:bg-card/80 hover:text-foreground"
                )}
              >
                اتصال کد (GitHub) و نسخه‌ها
              </Link>
            </div>
            <p className="text-xs text-muted-foreground">
              ابزارهای اختصاصی تیم فنی و مدیریت پروژه — در نمای نظارت نمایش داده نمی‌شود
            </p>
          </div>
          {tab === "members" ? (
            <MembersTab
              projectId={id}
              isProjectManager={access.role === "PROJECT_MANAGER"}
              currentUserId={user.id}
              invitations={project.invitations.map((inv) => ({
                id: inv.id,
                email: inv.email,
                status: inv.acceptedAt
                  ? ("ACCEPTED" as const)
                  : inv.cancelledAt
                    ? ("CANCELLED" as const)
                    : inv.expiresAt > new Date()
                      ? ("PENDING" as const)
                      : ("EXPIRED" as const),
                createdAt: inv.createdAt.toISOString(),
                expiresAt: inv.expiresAt.toISOString(),
                invitedByName: inv.inviter?.displayName || inv.inviter?.name || "مدیر پروژه",
              }))}
              projectManagerNames={project.members
                .filter(
                  (m) => m.isActive && m.role === "PROJECT_MANAGER" && m.user.id !== user.id
                )
                .map((m) => m.user.displayName || m.user.name)
                .slice(0, 3)}
              members={project.members.map((m) => ({
                memberId: m.id,
                userId: m.user.id,
                name: m.user.displayName || m.user.name,
                username: m.user.username ?? "",
                jobTitle: m.user.jobTitle ?? "",
                avatarUrl:
                  m.user.avatarFile && !m.user.avatarFile.deletedAt
                    ? `/api/files/${m.user.avatarFile.id}`
                    : null,
                role: m.role,
                isActive: m.isActive,
                openTasks: 0,
                teamId: m.teamId,
                teamName: m.teamId
                  ? (project.projectTeams.find((t) => t.id === m.teamId)?.name ?? null)
                  : null,
              }))}
              candidates={memberCandidates}
            />
          ) : tab === "settings" ? (
            <SettingsTab
              teams={projectTeams}
              grants={teamGrants}
              grantMembers={project.members
                .filter((m) => m.isActive)
                .map((m) => ({
                  userId: m.user.id,
                  name: m.user.displayName || m.user.name,
                }))}
              isProjectManager={access.role === "PROJECT_MANAGER"}
              project={{
                id: project.id,
                name: project.name,
                description: project.description,
                goal: project.goal,
                clientName: project.clientName,
                clientEmail: project.clientEmail,
                startDate: project.startDate,
                deadline: project.deadline,
                status: project.status,
                color: project.color,
                repoUrl: project.gitIntegration?.repoUrl ?? "",
                riskNote: project.riskNote,
                createdAt: project.createdAt,
                updatedAt: project.updatedAt,
                code: project.code,
                impact: {
                  tasks: project.tasks.length,
                  documents: project.documents.length,
                  conversations: project.conversations.length,
                },
                members: project.members.map((m) => ({
                  role: m.role,
                  user: { name: m.user.name, email: m.user.email },
                })),
              }}
              automationRules={automationRules}
            />
          ) : (
            <GithubTab
              projectId={id}
              integration={
                project.gitIntegration
                  ? {
                      repoUrl: project.gitIntegration.repoUrl,
                      repoFullName: project.gitIntegration.repoFullName,
                      branch: project.gitIntegration.branch,
                      status: project.gitIntegration.status,
                      lastError: project.gitIntegration.lastError,
                      lastSyncAt: project.gitIntegration.lastSyncAt,
                    }
                  : null
              }
              commits={project.gitIntegration?.commits ?? []}
              releases={project.releases}
              tasks={topLevelTasks.map((t) => ({ id: t.id, title: t.title }))}
            />
          )}
        </div>
      )}
    </div>
  );
}
