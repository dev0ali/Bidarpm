"use server";

import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { requireProjectAccess } from "@/lib/access";
import { activityScopeWhere } from "@/lib/team-scope";
import { parseLabelsJson } from "@/lib/workflow-helpers";
import type {
  EpicOption,
  MilestoneOption,
  ReleaseOption,
  TaskActivityItem,
  TaskItem,
  TaskRelatedConversation,
} from "@/components/app/project/task-types";

export type TaskDetailBundle = {
  task: TaskItem;
  allTasks: TaskItem[];
  documents: { id: string; title: string }[];
  teamName: string | null;
  teamOptions: { id: string; name: string }[];
  canEditFields: boolean;
  epics: EpicOption[];
  releases: ReleaseOption[];
  milestones: MilestoneOption[];
  projectLabels: string[];
  conversations: TaskRelatedConversation[];
  activities: TaskActivityItem[];
  viewerRole: string;
  readOnly: boolean;
};

/**
 * بستهٔ دادهٔ دیالوگ مرکزی وظیفه برای صفحهٔ سراسری «وظایف من».
 * دسترسی بر اساس عضویت فعال همان پروژه بررسی می‌شود؛ غیرعضو هیچ داده‌ای نمی‌گیرد.
 */
export async function getTaskDetailBundle(
  projectId: string,
  taskId: string
): Promise<TaskDetailBundle | { error: string }> {
  const user = await requireUser();
  const access = await requireProjectAccess(projectId, user);
  const canViewPrivate = access.can("viewPrivate");

  const task = await db.task.findFirst({
    where: {
      id: taskId,
      projectId,
      ...(canViewPrivate ? {} : { isPrivate: false }),
    },
    include: {
      createdBy: { select: { name: true } },
      assignee: { select: { id: true, name: true, displayName: true, jobTitle: true } },
      requester: { select: { id: true, name: true, displayName: true, jobTitle: true } },
      document: { select: { id: true, title: true } },
      epic: { select: { id: true, title: true } },
      targetRelease: { select: { id: true, version: true, title: true } },
      milestone: { select: { id: true, title: true } },
      subtasks: {
        where: canViewPrivate ? {} : { isPrivate: false },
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
        where: canViewPrivate ? {} : { targetTask: { isPrivate: false } },
        include: {
          targetTask: { select: { id: true, title: true, status: true, type: true } },
        },
      },
      incomingLinks: {
        where: canViewPrivate ? {} : { sourceTask: { isPrivate: false } },
        include: {
          sourceTask: { select: { id: true, title: true, status: true, type: true } },
        },
      },
      linkedCommits: {
        select: { id: true, sha: true, message: true },
        orderBy: { committedAt: "desc" },
        take: 5,
      },
      reviews: { orderBy: { createdAt: "desc" }, take: 10 },
      revisions: { orderBy: { createdAt: "desc" }, take: 20 },
    },
  });

  if (!task) return { error: "وظیفه پیدا نشد یا دسترسی به آن ندارید." };

  // محدودهٔ تیمی (v1.6.7): مدیر پروژه همهٔ تیم‌ها؛ مسئول انجام همیشه به وظیفهٔ خودش دسترسی دارد.
  const isTaskManager = access.role === "PROJECT_MANAGER";
  const isAssignee = task.assigneeId === user.id;
  const teamInScope =
    access.teamScope.mode === "ALL" ||
    (task.owningTeamId ? access.teamScope.teamIds.includes(task.owningTeamId) : false);
  if (!isTaskManager && !isAssignee && !teamInScope) {
    return {
      error:
        "این وظیفه به تیم دیگری تعلق دارد و در محدودهٔ مشاهدهٔ شما نیست؛ در صورت نیاز از مدیر پروژه مجوز مشاهده بخواهید.",
    };
  }

  const [project, allTasksRaw, documents, releases, milestones, conversations, activities, teams] =
    await Promise.all([
      db.project.findUnique({
        where: { id: projectId },
        select: { labelsJson: true },
      }),
      db.task.findMany({
        where: {
          projectId,
          ...(canViewPrivate ? {} : { isPrivate: false }),
          ...(isTaskManager
            ? {}
            : {
                OR: [
                  { assigneeId: user.id },
                  ...(task.owningTeamId
                    ? [{ owningTeamId: task.owningTeamId }]
                    : []),
                ],
              }),
        },
        orderBy: [{ position: "asc" }, { updatedAt: "desc" }],
        include: {
          createdBy: { select: { name: true } },
          assignee: { select: { id: true, name: true, displayName: true, jobTitle: true } },
          document: { select: { id: true, title: true } },
          epic: { select: { id: true, title: true } },
          targetRelease: { select: { id: true, version: true, title: true } },
          milestone: { select: { id: true, title: true } },
          subtasks: {
            where: canViewPrivate ? {} : { isPrivate: false },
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
          reviews: { orderBy: { createdAt: "desc" }, take: 10 },
          revisions: { orderBy: { createdAt: "desc" }, take: 20 },
        },
      }),
      db.document.findMany({
        where: { projectId },
        select: { id: true, title: true },
        orderBy: { title: "asc" },
      }),
      db.release.findMany({
        where: { projectId },
        select: { id: true, version: true, title: true, status: true },
        orderBy: { createdAt: "desc" },
      }),
      db.milestone.findMany({
        where: { projectId, ...(canViewPrivate ? {} : { isPrivate: false }) },
        select: { id: true, title: true, dueDate: true, status: true },
        orderBy: [{ dueDate: "asc" }, { position: "asc" }],
      }),
      db.conversation.findMany({
        where: { projectId },
        select: { id: true, title: true, status: true, taskId: true },
        orderBy: { updatedAt: "desc" },
      }),
      db.activityLog.findMany({
        where: {
          AND: [
            canViewPrivate ? {} : { isPrivate: false },
            activityScopeWhere(access.role, access.teamScope, user.id),
          ],
        },
        orderBy: { createdAt: "desc" },
        take: 80,
      }),
      db.projectTeam.findMany({
        where: { projectId },
        orderBy: [{ position: "asc" }, { createdAt: "asc" }],
        select: { id: true, name: true, isActive: true },
      }),
    ]);

  const allTasks: TaskItem[] = allTasksRaw.map((t) => ({
    ...t,
    isPrivate: t.isPrivate,
  }));
  const epics: EpicOption[] = allTasksRaw
    .filter((t) => t.type === "EPIC")
    .map((t) => ({ id: t.id, title: t.title, status: t.status, dueDate: t.dueDate }));

  const isTaskCreator = task.createdByUserId === user.id;
  const withinEditWindow =
    isTaskCreator && Date.now() - task.createdAt.getTime() <= 5 * 60 * 1000;

  return {
    task: task as TaskItem,
    allTasks,
    documents,
    canEditFields: isTaskManager || withinEditWindow,
    teamName: task.owningTeamId
      ? teams.find((t) => t.id === task.owningTeamId)?.name ?? null
      : null,
    teamOptions: teams.filter((t) => t.isActive).map((t) => ({ id: t.id, name: t.name })),
    epics,
    releases,
    milestones,
    projectLabels: parseLabelsJson(project?.labelsJson),
    conversations,
    activities: activities as TaskActivityItem[],
    viewerRole: access.role,
    readOnly: access.role === "OBSERVER",
  };
}
