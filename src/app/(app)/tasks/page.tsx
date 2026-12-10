import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session";
import { db } from "@/lib/db";
import { can } from "@/lib/project-roles";
import { getUserProjectScopes } from "@/lib/access";
import { isSiteAdmin } from "@/lib/admin";
import { PAGE_SUBTITLES } from "@/lib/constants";
import { PageHeader } from "@/components/app/page-header";
import { DashboardQuickActions } from "@/components/app/dashboard-quick-actions";
import { MyTasksView } from "@/components/app/my-tasks-view";

export const metadata: Metadata = { title: "وظایف من" };

export default async function MyTasksPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  // BDR-169-46 §4: نمای «بک‌لاگ» حذف شد و به Chip وضعیت «بک‌لاگ» تبدیل شد — مسیر قدیمی هدایت می‌شود.
  const params = await searchParams;
  if (params.view === "backlog" || params.view === "BACKLOG") {
    redirect("/tasks?status=backlog");
  }
  const user = await requireUser();
  const scopes = await getUserProjectScopes(user.id);
  const canCreateProject = isSiteAdmin(user);

  const scopedProjectIds = scopes.map((scope) => scope.projectId);
  const roleByProject = new Map(scopes.map((s) => [s.projectId, s.role]));

  // v1.6.7: محدودهٔ تیمی + وظایفِ مسئولیت مستقیم کاربر
  const taskScopeFilters = scopes.map((scope) => {
    const base = can(scope.role, "viewPrivate")
      ? { projectId: scope.projectId }
      : { projectId: scope.projectId, isPrivate: false };
    const teamFilter =
      scope.teamScope.mode === "ALL"
        ? {}
        : { owningTeamId: { in: scope.teamScope.teamIds.length ? scope.teamScope.teamIds : ["__none__"] } };
    return Object.keys(teamFilter).length ? { AND: [base, teamFilter] } : base;
  });
  const myAssignmentFilter = scopedProjectIds.length
    ? {
        assigneeId: user.id,
        projectId: { in: scopedProjectIds },
        project: { status: { not: "ARCHIVED" } },
        type: { not: "EPIC" },
        parentTaskId: null,
      }
    : { id: "__none__" };

  const [projects, savedViews] = await Promise.all([
    scopedProjectIds.length
      ? db.project.findMany({
          where: {
            status: { not: "ARCHIVED" },
            id: { in: scopedProjectIds },
          },
          select: { id: true, name: true, color: true },
          orderBy: { updatedAt: "desc" },
        })
      : Promise.resolve([] as { id: string; name: string; color: string }[]),
    db.savedView.findMany({
      where: { userId: user.id, viewType: "MY_TASKS" },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const projectMap = new Map(projects.map((p) => [p.id, p]));
  const projectIds = projects.map((p) => p.id);

  const taskProjects = projects
    .filter((p) => can(roleByProject.get(p.id), "manageTasks"))
    .map((p) => ({ id: p.id, name: p.name }));
  const reportProjects = projects
    .filter((p) => can(roleByProject.get(p.id), "publishReports"))
    .map((p) => ({ id: p.id, name: p.name }));

  const tasks =
    projectIds.length && taskScopeFilters.length
      ? await db.task.findMany({
          where: {
            OR: [...taskScopeFilters, myAssignmentFilter],
            project: { status: { not: "ARCHIVED" } },
            type: { not: "EPIC" },
            parentTaskId: null,
          },
          select: {
            id: true,
            projectId: true,
            title: true,
            description: true,
            status: true,
            priority: true,
            type: true,
            isBlocked: true,
            blockedReason: true,
            dueDate: true,
            isPrivate: true,
            updatedAt: true,
            assigneeId: true,
            owningTeamId: true,
            assignee: {
              select: { id: true, name: true, displayName: true, jobTitle: true },
            },
          },
          orderBy: { updatedAt: "desc" },
        })
      : [];

  const teamNameRows = scopedProjectIds.length
    ? await db.projectTeam.findMany({
        where: { projectId: { in: scopedProjectIds }, isActive: true },
        select: { id: true, name: true },
      })
    : [];
  const teamNameMap = Object.fromEntries(teamNameRows.map((t) => [t.id, t.name]));

  const entries = tasks.map((t) => {
    const project = projectMap.get(t.projectId);
    const pRole = roleByProject.get(t.projectId);
    return {
      ...t,
      projectName: project?.name ?? "پروژه",
      projectColor: project?.color ?? "#53046c",
      canManage: can(pRole, "changeTaskStatus"),
      assigneeName: t.assignee ? t.assignee.displayName || t.assignee.name : null,
      assigneeJobTitle: t.assignee?.jobTitle ?? null,
      owningTeamId: t.owningTeamId ?? null,
    };
  });

  return (
    <div className="space-y-4">
      <PageHeader
        scope="وظایف پروژه‌های من"
        title="وظایف من"
        description={PAGE_SUBTITLES.tasks}
        actions={
          <DashboardQuickActions
            canCreateProject={canCreateProject}
            taskProjects={taskProjects}
            reportProjects={reportProjects}
          />
        }
      />

      <MyTasksView
        tasks={entries}
        projects={projects.map((p) => ({ id: p.id, name: p.name }))}
        teamNameMap={teamNameMap}
        savedViews={savedViews}
        currentUserId={user.id}
      />
    </div>
  );
}
