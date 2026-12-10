"use server";

import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { normalizeProjectRole } from "@/lib/project-roles";

export type PersonProjectPerformance = {
  projectId: string;
  projectName: string;
  teamName: string | null;
  role: string;
  completedTasks: number;
  cancelledTasks: number;
  inProgressTasks: number;
  returnedTasks: number;
  pendingReviewTasks: number;
  logsCount: number;
  recentCompleted: { id: string; title: string; teamName: string | null; updatedAt: Date }[];
  recentLogs: { id: string; logDate: Date; doneText: string }[];
  recentActivities: { id: string; title: string; createdAt: Date }[];
};

export type PersonPerformanceResult = {
  ok: boolean;
  error?: string;
  projects?: PersonProjectPerformance[];
};

/**
 * گزارش عملکرد فرد (v1.6.7) — فقط برای مدیر پروژهٔ همان پروژه یا خود شخص.
 * لغو وظیفه از تکمیل موفق جدا شمرده می‌شود و داده‌های تیم‌های غیرمجاز نمایش داده نمی‌شود.
 */
export async function getUserPerformance(
  targetUserId: string,
  options: { projectId?: string; days?: number } = {}
): Promise<PersonPerformanceResult> {
  try {
    const viewer = await requireUser();
    const days = Math.min(Math.max(options.days ?? 30, 7), 180);
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    const targetMemberships = await db.projectMember.findMany({
      where: { userId: targetUserId, isActive: true },
      select: {
        projectId: true,
        role: true,
        team: { select: { name: true } },
        project: { select: { name: true } },
      },
    });

    const viewerMemberships = await db.projectMember.findMany({
      where: { userId: viewer.id, isActive: true },
      select: { projectId: true, role: true },
    });
    const viewerRoleByProject = new Map(
      viewerMemberships.map((m) => [m.projectId, normalizeProjectRole(m.role)])
    );

    const allowedProjects = targetMemberships.filter((m) => {
      if (m.projectId === targetUserId) return false;
      const viewerRole = viewerRoleByProject.get(m.projectId);
      if (viewerRole === "PROJECT_MANAGER") return true;
      return viewer.id === targetUserId;
    });
    if (options.projectId) {
      const scoped = allowedProjects.filter((m) => m.projectId === options.projectId);
      if (scoped.length === 0) {
        return { ok: false, error: "دسترسی به گزارش عملکرد این پروژه را ندارید." };
      }
    }
    const finalProjects = options.projectId
      ? allowedProjects.filter((m) => m.projectId === options.projectId)
      : allowedProjects;
    if (finalProjects.length === 0) {
      return {
        ok: true,
        projects: [],
      };
    }

    const projectIds = finalProjects.map((m) => m.projectId);
    const teamRows = await db.projectTeam.findMany({
      where: { projectId: { in: projectIds }, isActive: true },
      select: { id: true, name: true },
    });
    const teamNameMap = new Map(teamRows.map((t) => [t.id, t.name]));

    const tasks = await db.task.findMany({
      where: {
        projectId: { in: projectIds },
        assigneeId: targetUserId,
        type: { not: "EPIC" },
        parentTaskId: null,
        updatedAt: { gte: since },
      },
      select: {
        id: true,
        projectId: true,
        title: true,
        status: true,
        owningTeamId: true,
        updatedAt: true,
      },
      orderBy: { updatedAt: "desc" },
      take: 400,
    });

    const logs = await db.dailyLog.findMany({
      where: { projectId: { in: projectIds }, createdById: targetUserId, logDate: { gte: since } },
      select: { id: true, projectId: true, logDate: true, doneText: true },
      orderBy: { logDate: "desc" },
      take: 60,
    });

    const activities = await db.activityLog.findMany({
      where: { projectId: { in: projectIds }, actorId: targetUserId, createdAt: { gte: since } },
      select: { id: true, projectId: true, title: true, createdAt: true },
      orderBy: { createdAt: "desc" },
      take: 40,
    });

    const result: PersonProjectPerformance[] = finalProjects.map((m) => {
      const projectTasks = tasks.filter((t) => t.projectId === m.projectId);
      const isCompleted = (status: string) =>
        ["COMPLETED", "DONE"].includes(status.toUpperCase());
      const isCancelled = (status: string) =>
        ["CANCELLED", "CANCELED"].includes(status.toUpperCase());
      const recentCompleted = projectTasks
        .filter((t) => isCompleted(t.status))
        .slice(0, 5)
        .map((t) => ({
          id: t.id,
          title: t.title,
          teamName: t.owningTeamId ? teamNameMap.get(t.owningTeamId) ?? null : null,
          updatedAt: t.updatedAt,
        }));
      return {
        projectId: m.projectId,
        projectName: m.project.name,
        teamName: m.team?.name ?? null,
        role: normalizeProjectRole(m.role),
        completedTasks: projectTasks.filter((t) => isCompleted(t.status)).length,
        cancelledTasks: projectTasks.filter((t) => isCancelled(t.status)).length,
        inProgressTasks: projectTasks.filter((t) =>
          ["IN_PROGRESS", "NOT_STARTED", "TODO", "BACKLOG", "CHANGES_REQUESTED", "WAITING_FOR_DATA"].includes(
            t.status.toUpperCase()
          )
        ).length,
        returnedTasks: projectTasks.filter((t) =>
          ["CHANGES_REQUESTED", "NEEDS_CHANGES"].includes(t.status.toUpperCase())
        ).length,
        pendingReviewTasks: projectTasks.filter((t) =>
          ["IN_REVIEW", "REVIEW", "AWAITING_SUPERVISOR_APPROVAL", "WAITING_FOR_DATA"].includes(
            t.status.toUpperCase()
          )
        ).length,
        logsCount: logs.filter((l) => l.projectId === m.projectId).length,
        recentCompleted,
        recentLogs: logs
          .filter((l) => l.projectId === m.projectId)
          .slice(0, 3)
          .map((l) => ({ id: l.id, logDate: l.logDate, doneText: l.doneText })),
        recentActivities: activities
          .filter((a) => a.projectId === m.projectId)
          .slice(0, 6)
          .map((a) => ({ id: a.id, title: a.title, createdAt: a.createdAt })),
      };
    });

    return { ok: true, projects: result };
  } catch {
    return { ok: false, error: "گزارش عملکرد در دسترس نیست." };
  }
}
