"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { requireProjectAccess } from "@/lib/access";
import { getActorSnapshot, logActivity, notifyUser } from "@/lib/notify";
import { recordAutomationTrigger } from "@/lib/automation-engine";
import { isoToDate } from "@/lib/format";
import { CANONICAL_TASK_STATUSES, TASK_STATUS } from "@/lib/constants";
import { normalizeTaskStatus } from "@/lib/dashboard-helpers";
import { normalizeProjectRole } from "@/lib/project-roles";
import {
  extractMentionUsernames,
  parseChecklistJson,
  parseLabelsJson,
  parseTimeLogJson,
  type ChecklistItem,
  type TimeLogEntry,
} from "@/lib/workflow-helpers";
import type { ActionState } from "@/lib/actions/auth";

const VALID_PRIORITIES = ["NORMAL", "IMPORTANT", "URGENT"] as const;
const VALID_TYPES = ["TASK", "BUG", "FEATURE", "SUBTASK", "EPIC"] as const;
const VALID_ESTIMATES = ["", "SMALL", "MEDIUM", "LARGE"] as const;

const taskSchema = z.object({
  title: z.string().trim().min(2, "عنوان وظیفه را وارد کنید").max(250),
  description: z.string().trim().max(4000).optional().default(""),
  status: z.enum(CANONICAL_TASK_STATUSES as unknown as [string, ...string[]]).default("NOT_STARTED"),
  priority: z.enum(VALID_PRIORITIES).default("NORMAL"),
  type: z.enum(VALID_TYPES).default("TASK"),
  dueDate: z.string().optional().default(""),
  startDate: z.string().optional().default(""),
  estimateSize: z.enum(VALID_ESTIMATES).optional().default(""),
  isPrivate: z.boolean().optional().default(false),
  documentId: z.string().optional().default(""),
  epicId: z.string().optional().default(""),
  targetReleaseId: z.string().optional().default(""),
  milestoneId: z.string().optional().default(""),
  parentTaskId: z.string().optional().default(""),
  isBlocked: z.boolean().optional().default(false),
  blockedReason: z.string().trim().max(500).optional().default(""),
});

function parseOptionalDate(value: string | undefined): Date | null {
  if (!value) return null;
  return isoToDate(value);
}

async function resolveValidDocumentId(
  projectId: string,
  documentId: string | undefined
): Promise<string | null> {
  if (!documentId || documentId === "NONE") return null;
  const doc = await db.document.findFirst({
    where: { id: documentId, projectId },
    select: { id: true },
  });
  return doc ? doc.id : null;
}

async function resolveValidEpicId(
  projectId: string,
  epicId: string | undefined,
  selfId?: string
): Promise<string | null> {
  if (!epicId || epicId === "NONE" || epicId === selfId) return null;
  const epic = await db.task.findFirst({
    where: { id: epicId, projectId, type: "EPIC" },
    select: { id: true },
  });
  return epic ? epic.id : null;
}

async function resolveValidReleaseId(
  projectId: string,
  releaseId: string | undefined
): Promise<string | null> {
  if (!releaseId || releaseId === "NONE") return null;
  const rel = await db.release.findFirst({
    where: { id: releaseId, projectId },
    select: { id: true },
  });
  return rel ? rel.id : null;
}

async function resolveValidMilestoneId(
  projectId: string,
  milestoneId: string | undefined
): Promise<string | null> {
  if (!milestoneId || milestoneId === "NONE") return null;
  const m = await db.milestone.findFirst({
    where: { id: milestoneId, projectId },
    select: { id: true },
  });
  return m ? m.id : null;
}

/** اعتبارسنجی مسئول وظیفه: باید عضو فعال همین پروژه باشد. */
async function resolveValidAssigneeId(
  projectId: string,
  assigneeId: string
): Promise<string | null> {
  if (!assigneeId || assigneeId === "NONE") return null;
  const member = await db.projectMember.findFirst({
    where: { projectId, userId: assigneeId, isActive: true },
    select: { userId: true, role: true, user: { select: { accountStatus: true } } },
  });
  if (!member || member.user.accountStatus !== "ACTIVE") return null;
  if (normalizeProjectRole(member.role) === "PENDING") return null;
  return member.userId;
}

async function ensureNotPaused(projectId: string): Promise<string | null> {
  const project = await db.project.findUnique({
    where: { id: projectId },
    select: { status: true, suspensionReason: true },
  });
  if (project?.status === "PAUSED") {
    return `این پروژه متوقف موقت است و تغییر اجرایی در آن قفل شده.${project.suspensionReason ? ` دلیل: ${project.suspensionReason}` : ""}`;
  }
  return null;
}

/** همگام‌سازی منشن‌های یک متن (@username) با اعضای فعال پروژه و ارسال اعلان. */
async function syncTaskMentionsAndNotify(params: {
  projectId: string;
  taskId: string;
  taskTitle: string;
  text: string;
  actorId: string;
  actorName: string;
  isPrivate: boolean;
  context: "TASK" | "COMMENT";
  replaceExistingTaskMentions?: boolean;
}) {
  const usernames = extractMentionUsernames(params.text);
  const existingTaskMentions = params.replaceExistingTaskMentions
    ? await db.taskMention.findMany({
        where: { taskId: params.taskId, context: "TASK" },
        select: { mentionedUserId: true },
      })
    : [];
  const prevMentionedSet = new Set(existingTaskMentions.map((m) => m.mentionedUserId));

  if (usernames.length === 0) {
    if (params.replaceExistingTaskMentions && prevMentionedSet.size > 0) {
      await db.taskMention.deleteMany({
        where: { taskId: params.taskId, context: "TASK" },
      });
    }
    return;
  }

  const members = await db.projectMember.findMany({
    where: { projectId: params.projectId, isActive: true },
    include: {
      user: {
        select: { id: true, username: true, accountStatus: true },
      },
    },
  });

  const matchedUsers = members
    .filter((m) => {
      if (m.user.accountStatus !== "ACTIVE") return false;
      const role = normalizeProjectRole(m.role);
      if (role === "PENDING") return false;
      if (params.isPrivate && role === "OBSERVER") return false;
      const uname = (m.user.username ?? "").toLowerCase();
      return uname && usernames.includes(uname);
    })
    .map((m) => m.user.id);

  const uniqueMatched = Array.from(new Set(matchedUsers));

  if (params.replaceExistingTaskMentions) {
    await db.taskMention.deleteMany({
      where: { taskId: params.taskId, context: "TASK" },
    });
  }

  for (const mentionedUserId of uniqueMatched) {
    await db.taskMention.create({
      data: {
        taskId: params.taskId,
        mentionedUserId,
        context: params.context,
        createdById: params.actorId,
      },
    });

    if (mentionedUserId === params.actorId) continue;
    if (params.replaceExistingTaskMentions && prevMentionedSet.has(mentionedUserId)) {
      continue;
    }

    await notifyUser({
      userId: mentionedUserId,
      projectId: params.projectId,
      type: "MENTIONED",
      title: `${params.actorName} در وظیفهٔ «${params.taskTitle}» به شما اشاره کرد`,
      body:
        params.context === "COMMENT"
          ? "یادداشت جدیدی با نام کاربری شما در این وظیفه ثبت شد."
          : "نام کاربری شما در شرح این وظیفه ذکر شد.",
      link: `/projects/${params.projectId}?tab=tasks&task=${params.taskId}`,
      dedupeKey: `task-mention:${params.taskId}:${params.context}:${mentionedUserId}:${Math.floor(Date.now() / 60000)}`,
    });
  }
}

function revalidateTaskViews(projectId: string) {
  revalidatePath("/");
  revalidatePath(`/projects/${projectId}`);
  revalidatePath(`/client/projects/${projectId}`);
  revalidatePath("/dashboard");
  revalidatePath("/tasks");
  revalidatePath("/calendar");
  revalidatePath("/reports");
  revalidatePath("/requests");
  revalidatePath("/client");
}

export async function createTask(
  projectId: string,
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  try {
    const user = await requireUser();
    const access = await requireProjectAccess(projectId, user);
    if (!access.can("manageTasks")) {
      return { ok: false, error: "دسترسی ثبت وظیفه را ندارید." };
    }
    const pausedErr = await ensureNotPaused(projectId);
    if (pausedErr) return { ok: false, error: pausedErr };

    // تیم مالک وظیفه (v1.6.7): عضو عادی همیشه تیم اصلی خودش؛ مدیر پروژه می‌تواند انتخاب کند.
    const myMembership = await db.projectMember.findUnique({
      where: { projectId_userId: { projectId, userId: user.id } },
      select: { teamId: true, role: true },
    });
    const isProjectManager = access.role === "PROJECT_MANAGER";
    let owningTeamId: string | null = null;
    if (isProjectManager) {
      const requestedTeamId = String(formData.get("owningTeamId") || "");
      if (requestedTeamId) {
        const team = await db.projectTeam.findFirst({
          where: { id: requestedTeamId, projectId, isActive: true },
          select: { id: true },
        });
        owningTeamId = team?.id ?? null;
      }
      if (!owningTeamId) {
        const fallbackTeam = myMembership?.teamId
          ? await db.projectTeam.findFirst({ where: { id: myMembership.teamId, projectId }, select: { id: true } })
          : null;
        owningTeamId =
          fallbackTeam?.id ??
          (
            await db.projectTeam.findFirst({
              where: { projectId, isActive: true },
              orderBy: [{ position: "asc" }, { createdAt: "asc" }],
              select: { id: true },
            })
          )?.id ??
          null;
      }
    } else {
      owningTeamId = myMembership?.teamId ?? null;
      if (!owningTeamId) {
        return {
          ok: false,
          error: "تیم شما در این پروژه تعیین نشده است؛ تا تعیین تیم توسط مدیر پروژه، ثبت وظیفه ممکن نیست.",
        };
      }
    }

    // در فرم ساخت، وضعیت همیشه شروع‌نشده است مگر صراحتاً BACKLOG ارسال شده باشد
    const requestedStatus = normalizeTaskStatus(String(formData.get("status") || "NOT_STARTED"));
    const initialStatus = requestedStatus === "BACKLOG" ? "BACKLOG" : "NOT_STARTED";
    const rawPriority = String(formData.get("priority") || "NORMAL");
    const rawType = String(formData.get("type") || "TASK");
    const rawEstimate = String(formData.get("estimateSize") || "");

    const parsed = taskSchema.safeParse({
      title: formData.get("title"),
      description: formData.get("description") ?? "",
      status: initialStatus,
      priority: VALID_PRIORITIES.includes(rawPriority as (typeof VALID_PRIORITIES)[number])
        ? rawPriority
        : "NORMAL",
      type: VALID_TYPES.includes(rawType as (typeof VALID_TYPES)[number]) ? rawType : "TASK",
      dueDate: String(formData.get("dueDate") || ""),
      startDate: String(formData.get("startDate") || ""),
      estimateSize: VALID_ESTIMATES.includes(rawEstimate as (typeof VALID_ESTIMATES)[number])
        ? rawEstimate
        : "",
      isPrivate: formData.get("isPrivate") === "on" || formData.get("isPrivate") === "true",
      documentId: String(formData.get("documentId") || ""),
      epicId: String(formData.get("epicId") || ""),
      targetReleaseId: String(formData.get("targetReleaseId") || ""),
      milestoneId: String(formData.get("milestoneId") || ""),
      parentTaskId: String(formData.get("parentTaskId") || ""),
      isBlocked: formData.get("isBlocked") === "on" || formData.get("isBlocked") === "true",
      blockedReason: String(formData.get("blockedReason") || ""),
    });

    if (!parsed.success) {
      return { ok: false, error: "عنوان وظیفه را درست وارد کنید." };
    }

    const [validDocumentId, validEpicId, validReleaseId, validMilestoneId] = await Promise.all([
      resolveValidDocumentId(projectId, parsed.data.documentId),
      resolveValidEpicId(projectId, parsed.data.epicId),
      resolveValidReleaseId(projectId, parsed.data.targetReleaseId),
      resolveValidMilestoneId(projectId, parsed.data.milestoneId),
    ]);

    const rawLabels = String(formData.get("labelsJson") || "[]");
    const safeLabels = JSON.stringify(parseLabelsJson(rawLabels).slice(0, 10));

    const validAssigneeId = access.can("assignTasks")
      ? await resolveValidAssigneeId(projectId, String(formData.get("assigneeId") || ""))
      : null;

    const rawChecklist = String(formData.get("checklistJson") || "[]");
    const safeChecklist = JSON.stringify(parseChecklistJson(rawChecklist).slice(0, 30));

    const maxPos = await db.task.aggregate({
      where: { projectId, status: initialStatus },
      _max: { position: true },
    });
    const nextPos = (maxPos._max.position ?? -1) + 1;
    const snapshot = await getActorSnapshot(user.id, projectId);

    const task = await db.task.create({
      data: {
        projectId,
        title: parsed.data.title,
        description: parsed.data.description,
        status: initialStatus,
        owningTeamId,
        priority: parsed.data.priority,
        type: parsed.data.type,
        position: nextPos,
        dueDate: parseOptionalDate(parsed.data.dueDate),
        startDate: parseOptionalDate(parsed.data.startDate),
        estimateSize: parsed.data.estimateSize,
        labelsJson: safeLabels,
        checklistJson: safeChecklist,
        isBlocked: parsed.data.isBlocked,
        blockedReason: parsed.data.isBlocked ? parsed.data.blockedReason : "",
        isPrivate: parsed.data.isPrivate,
        documentId: validDocumentId,
        epicId: parsed.data.type === "EPIC" ? null : validEpicId,
        targetReleaseId: validReleaseId,
        milestoneId: validMilestoneId,
        assigneeId: validAssigneeId,
        requesterId: user.id,
        createdByUserId: user.id,
      },
    });

    if (validAssigneeId && validAssigneeId !== user.id) {
      await notifyUser({
        userId: validAssigneeId,
        projectId,
        type: "TASK_ASSIGNED",
        title: `وظیفه «${task.title}» به شما واگذار شد`,
        link: `/projects/${projectId}?tab=tasks&task=${task.id}`,
      });
    }

    await logActivity({
      projectId,
      type: "TASK_CREATED",
      title: `وظیفه «${task.title}» ثبت شد`,
      actorId: user.id,
      actorName: snapshot.name,
      actorJobTitle: snapshot.jobTitle,
      actorProjectRole: snapshot.projectRole,
      entityType: "TASK",
      entityId: task.id,
      isPrivate: task.isPrivate,
      afterJson: JSON.stringify({ status: initialStatus, assigneeId: validAssigneeId }),
    });

    if (parsed.data.description) {
      await syncTaskMentionsAndNotify({
        projectId,
        taskId: task.id,
        taskTitle: task.title,
        text: parsed.data.description,
        actorId: user.id,
        actorName: snapshot.name,
        isPrivate: task.isPrivate,
        context: "TASK",
      });
    }

    revalidateTaskViews(projectId);
    return { ok: true, success: "وظیفه ثبت شد." };
  } catch {
    return { ok: false, error: "ذخیره وظیفه انجام نشد. لطفاً دوباره تلاش کنید." };
  }
}

export async function updateTaskStatus(
  projectId: string,
  taskId: string,
  rawStatus: string,
  options?: { position?: number; completeSubtasks?: boolean }
): Promise<{ ok: boolean; error?: string }> {
  try {
    const user = await requireUser();
    const access = await requireProjectAccess(projectId, user);
    if (!access.can("changeTaskStatus")) {
      return { ok: false, error: "دسترسی تغییر وضعیت وظیفه را ندارید." };
    }
    const pausedErr = await ensureNotPaused(projectId);
    if (pausedErr) return { ok: false, error: pausedErr };

    const status = normalizeTaskStatus(rawStatus);
    if (!CANONICAL_TASK_STATUSES.includes(status)) {
      return { ok: false, error: "وضعیت انتخاب‌شده معتبر نیست." };
    }

    const task = await db.task.findFirst({ where: { id: taskId, projectId } });
    if (!task) return { ok: false, error: "وظیفه پیدا نشد." };

    const currentStatus = normalizeTaskStatus(task.status);
    if (currentStatus === status && task.status === status && options?.position === undefined) {
      return { ok: true };
    }

    const snapshot = await getActorSnapshot(user.id, projectId);

    await db.$transaction(async (tx) => {
      await tx.task.update({
        where: { id: taskId },
        data: {
          status,
          ...(typeof options?.position === "number" ? { position: options.position } : {}),
        },
      });

      if (status === "COMPLETED" && options?.completeSubtasks) {
        await tx.task.updateMany({
          where: {
            projectId,
            parentTaskId: taskId,
            status: { notIn: ["COMPLETED", "DONE", "CANCELLED", "CANCELED"] },
          },
          data: { status: "COMPLETED" },
        });
      }

      if (currentStatus !== status) {
        const prevLabel = TASK_STATUS[currentStatus]?.label ?? currentStatus;
        const nextLabel = TASK_STATUS[status]?.label ?? status;

        await logActivity(
          {
            projectId,
            type: status === "COMPLETED" ? "TASK_COMPLETED" : "TASK_STATUS_CHANGED",
            title:
              status === "COMPLETED"
                ? `وظیفه «${task.title}» انجام شد`
                : `وضعیت وظیفه «${task.title}» از «${prevLabel}» به «${nextLabel}» تغییر کرد`,
            actorId: user.id,
            actorName: snapshot.name,
            actorJobTitle: snapshot.jobTitle,
            actorProjectRole: snapshot.projectRole,
            entityType: "TASK",
            entityId: task.id,
            isPrivate: task.isPrivate,
            beforeJson: JSON.stringify({ status: currentStatus }),
            afterJson: JSON.stringify({ status }),
          },
          tx
        );
      }
    });

    if (status === "COMPLETED" && currentStatus !== "COMPLETED") {
      await recordAutomationTrigger(projectId, "TASK_COMPLETED", `وظیفه «${task.title}» تکمیل شد`);
    }

    revalidateTaskViews(projectId);
    return { ok: true };
  } catch {
    return { ok: false, error: "تغییر وضعیت در دیتابیس ذخیره نشد." };
  }
}

export async function moveBacklogTaskToBoard(
  projectId: string,
  taskId: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    const user = await requireUser();
    const access = await requireProjectAccess(projectId, user);
    if (!access.can("changeTaskStatus")) {
      return { ok: false, error: "دسترسی انتقال وظیفه به برد را ندارید." };
    }
    const pausedErr = await ensureNotPaused(projectId);
    if (pausedErr) return { ok: false, error: pausedErr };

    const task = await db.task.findFirst({ where: { id: taskId, projectId } });
    if (!task) return { ok: false, error: "وظیفه پیدا نشد." };

    const snapshot = await getActorSnapshot(user.id, projectId);
    const maxPos = await db.task.aggregate({
      where: { projectId, status: "NOT_STARTED" },
      _max: { position: true },
    });
    const nextPos = (maxPos._max.position ?? -1) + 1;

    await db.$transaction(async (tx) => {
      await tx.task.update({
        where: { id: taskId },
        data: { status: "NOT_STARTED", position: nextPos },
      });

      await logActivity(
        {
          projectId,
          type: "TASK_MOVED_TO_BOARD",
          title: `وظیفه «${task.title}» از بک‌لاگ به برد منتقل شد`,
          actorId: user.id,
          actorName: snapshot.name,
          actorJobTitle: snapshot.jobTitle,
          actorProjectRole: snapshot.projectRole,
          entityType: "TASK",
          entityId: taskId,
          isPrivate: task.isPrivate,
          beforeJson: JSON.stringify({ status: task.status }),
          afterJson: JSON.stringify({ status: "NOT_STARTED" }),
        },
        tx
      );
    });

    revalidateTaskViews(projectId);
    return { ok: true };
  } catch {
    return { ok: false, error: "انتقال از بک‌لاگ به برد ناموفق بود." };
  }
}

export async function reorderTasks(
  projectId: string,
  updates: { id: string; status: string; position: number }[]
): Promise<{ ok: boolean; error?: string }> {
  try {
    const user = await requireUser();
    const access = await requireProjectAccess(projectId, user);
    if (!access.can("changeTaskStatus")) {
      return { ok: false, error: "دسترسی جابه‌جایی وظایف را ندارید." };
    }
    const pausedErr = await ensureNotPaused(projectId);
    if (pausedErr) return { ok: false, error: pausedErr };

    if (!Array.isArray(updates) || updates.length === 0) return { ok: true };

    const validUpdates = updates.map((u) => ({
      id: u.id,
      status: normalizeTaskStatus(u.status),
      position: u.position,
    }));

    const existingTasks = await db.task.findMany({
      where: { projectId, id: { in: validUpdates.map((u) => u.id) } },
      select: { id: true, title: true, status: true, isPrivate: true },
    });
    const byId = new Map(existingTasks.map((t) => [t.id, t]));
    const snapshot = await getActorSnapshot(user.id, projectId);

    await db.$transaction(async (tx) => {
      for (const u of validUpdates) {
        const prev = byId.get(u.id);
        if (!prev) continue;
        const prevStatus = normalizeTaskStatus(prev.status);
        await tx.task.update({
          where: { id: u.id },
          data: { status: u.status, position: Math.max(0, Math.round(u.position)) },
        });
        if (prevStatus !== u.status) {
          const prevLabel = TASK_STATUS[prevStatus]?.label ?? prevStatus;
          const nextLabel = TASK_STATUS[u.status]?.label ?? u.status;
          await logActivity(
            {
              projectId,
              type: u.status === "COMPLETED" ? "TASK_COMPLETED" : "TASK_STATUS_CHANGED",
              title:
                u.status === "COMPLETED"
                  ? `وظیفه «${prev.title}» انجام شد`
                  : `وضعیت وظیفه «${prev.title}» از «${prevLabel}» به «${nextLabel}» تغییر کرد`,
              actorId: user.id,
              actorName: snapshot.name,
              actorJobTitle: snapshot.jobTitle,
              actorProjectRole: snapshot.projectRole,
              entityType: "TASK",
              entityId: prev.id,
              isPrivate: prev.isPrivate,
              beforeJson: JSON.stringify({ status: prevStatus }),
              afterJson: JSON.stringify({ status: u.status }),
            },
            tx
          );
        }
      }
    });

    revalidateTaskViews(projectId);
    return { ok: true };
  } catch {
    return { ok: false, error: "ذخیره ترتیب وظایف ناموفق بود." };
  }
}

export async function updateTask(
  projectId: string,
  taskId: string,
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  try {
    const user = await requireUser();
    const access = await requireProjectAccess(projectId, user);
    if (!access.can("manageTasks")) {
      return { ok: false, error: "دسترسی ویرایش وظیفه را ندارید." };
    }
    const pausedErr = await ensureNotPaused(projectId);
    if (pausedErr) return { ok: false, error: pausedErr };

    const existing = await db.task.findFirst({ where: { id: taskId, projectId } });
    if (!existing) {
      return { ok: false, error: "وظیفه یافت نشد." };
    }

    const hasDocField = formData.has("documentId");
    const hasEpicField = formData.has("epicId");
    const hasReleaseField = formData.has("targetReleaseId");
    const hasMilestoneField = formData.has("milestoneId");
    const hasLabelsField = formData.has("labelsJson");

    const rawStatus = normalizeTaskStatus(String(formData.get("status") || existing.status));
    const rawPriority = String(formData.get("priority") || existing.priority);
    const rawType = String(formData.get("type") || existing.type);
    const rawEstimate = String(
      formData.has("estimateSize") ? formData.get("estimateSize") : existing.estimateSize
    );

    const parsed = taskSchema.safeParse({
      title: formData.get("title"),
      description: formData.get("description") ?? existing.description,
      status: rawStatus,
      priority: VALID_PRIORITIES.includes(rawPriority as (typeof VALID_PRIORITIES)[number])
        ? rawPriority
        : existing.priority,
      type: VALID_TYPES.includes(rawType as (typeof VALID_TYPES)[number]) ? rawType : existing.type,
      dueDate: formData.has("dueDate") ? String(formData.get("dueDate") || "") : "",
      startDate: formData.has("startDate") ? String(formData.get("startDate") || "") : "",
      estimateSize: VALID_ESTIMATES.includes(rawEstimate as (typeof VALID_ESTIMATES)[number])
        ? rawEstimate
        : "",
      isPrivate: formData.get("isPrivate") === "on" || formData.get("isPrivate") === "true",
      documentId: hasDocField
        ? String(formData.get("documentId") || "")
        : (existing.documentId ?? ""),
      epicId: hasEpicField ? String(formData.get("epicId") || "") : (existing.epicId ?? ""),
      targetReleaseId: hasReleaseField
        ? String(formData.get("targetReleaseId") || "")
        : (existing.targetReleaseId ?? ""),
      milestoneId: hasMilestoneField
        ? String(formData.get("milestoneId") || "")
        : (existing.milestoneId ?? ""),
      isBlocked: formData.has("isBlocked")
        ? formData.get("isBlocked") === "on" || formData.get("isBlocked") === "true"
        : existing.isBlocked,
      blockedReason: formData.has("blockedReason")
        ? String(formData.get("blockedReason") || "")
        : existing.blockedReason,
    });

    if (!parsed.success) {
      return { ok: false, error: "اطلاعات وظیفه معتبر نیست." };
    }

    const [validDocumentId, validEpicId, validReleaseId, validMilestoneId] = await Promise.all([
      hasDocField ? resolveValidDocumentId(projectId, parsed.data.documentId) : existing.documentId,
      hasEpicField
        ? resolveValidEpicId(projectId, parsed.data.epicId, taskId)
        : existing.epicId,
      hasReleaseField
        ? resolveValidReleaseId(projectId, parsed.data.targetReleaseId)
        : existing.targetReleaseId,
      hasMilestoneField
        ? resolveValidMilestoneId(projectId, parsed.data.milestoneId)
        : existing.milestoneId,
    ]);

    const labelsJson = hasLabelsField
      ? JSON.stringify(parseLabelsJson(String(formData.get("labelsJson") || "[]")).slice(0, 10))
      : existing.labelsJson;

    const nextAssigneeId =
      formData.has("assigneeId") && access.can("assignTasks")
        ? await resolveValidAssigneeId(projectId, String(formData.get("assigneeId") || ""))
        : existing.assigneeId;

    // تیم مالک وظیفه — فقط مدیر پروژه می‌تواند آن را تغییر دهد (v1.6.7).
    const isProjectManager = access.role === "PROJECT_MANAGER";
    let nextOwningTeamId = existing.owningTeamId;
    if (isProjectManager && formData.has("owningTeamId")) {
      const requestedTeamId = String(formData.get("owningTeamId") || "");
      if (requestedTeamId) {
        const team = await db.projectTeam.findFirst({
          where: { id: requestedTeamId, projectId, isActive: true },
          select: { id: true },
        });
        nextOwningTeamId = team?.id ?? existing.owningTeamId;
      } else {
        nextOwningTeamId = null;
      }
    }

    // سیاست ویرایش وظیفه (v1.6.7): مدیر پروژه همیشه؛ سازنده تا ۵ دقیقه پس از ثبت.
    const isCreator = existing.createdByUserId === user.id;
    const withinEditWindow =
      isCreator && Date.now() - existing.createdAt.getTime() <= 5 * 60 * 1000;
    const existingNormalizedStatus = normalizeTaskStatus(existing.status);

    // BDR-11: مسیر اصلاح پس از بازبینی — مجریِ وظیفهٔ برگشتی (CHANGES_REQUESTED)
    // می‌تواند فیلدهای اصلاح را خارج از قفل ۵ دقیقه‌ای ویرایش کند.
    // فیلدهای مالکیت و ساختار (مسئول، تیم، نوع، حریم خصوصی) از این مسیر باز نمی‌شوند
    // و مجوز مستقل می‌خواهند.
    const revisionByAssignee =
      existingNormalizedStatus === "CHANGES_REQUESTED" && existing.assigneeId === user.id;
    const revisionFieldsOnly = !isProjectManager && !withinEditWindow && revisionByAssignee;
    if (revisionFieldsOnly) {
      parsed.data.type = existing.type as typeof parsed.data.type;
      parsed.data.isPrivate = existing.isPrivate;
      parsed.data.status = existingNormalizedStatus;
    }
    const snapshot = await getActorSnapshot(user.id, projectId);

    const contentChanged =
      parsed.data.title !== existing.title ||
      parsed.data.description !== existing.description ||
      parsed.data.priority !== existing.priority ||
      parsed.data.type !== existing.type ||
      parsed.data.estimateSize !== existing.estimateSize ||
      parsed.data.isPrivate !== existing.isPrivate ||
      parsed.data.isBlocked !== existing.isBlocked ||
      parsed.data.blockedReason !== existing.blockedReason ||
      nextAssigneeId !== existing.assigneeId ||
      nextOwningTeamId !== existing.owningTeamId ||
      validDocumentId !== existing.documentId ||
      validEpicId !== existing.epicId ||
      validReleaseId !== existing.targetReleaseId ||
      validMilestoneId !== existing.milestoneId ||
      labelsJson !== existing.labelsJson ||
      (formData.has("dueDate")
        ? (parseOptionalDate(parsed.data.dueDate)?.getTime() ?? null)
        : existing.dueDate?.getTime() ?? null) !==
        (existing.dueDate?.getTime() ?? null) ||
      (formData.has("startDate")
        ? (parseOptionalDate(parsed.data.startDate)?.getTime() ?? null)
        : existing.startDate?.getTime() ?? null) !==
        (existing.startDate?.getTime() ?? null);

    if (!isProjectManager && !withinEditWindow && !revisionByAssignee && contentChanged) {
      return {
        ok: false,
        error: isCreator
          ? "مهلت ۵ دقیقه‌ای ویرایش وظیفه پایان یافته است؛ ویرایش مشخصات فقط توسط مدیر پروژه امکان‌پذیر است."
          : "ویرایش مشخصات وظیفه فقط توسط مدیر پروژه یا سازندهٔ وظیفه در ۵ دقیقهٔ اول امکان‌پذیر است.",
      };
    }

    await db.task.update({
      where: { id: taskId },
      data: {
        title: parsed.data.title,
        description: parsed.data.description,
        status: parsed.data.status,
        priority: parsed.data.priority,
        owningTeamId: nextOwningTeamId,
        type: existing.parentTaskId ? "SUBTASK" : parsed.data.type,
        dueDate: formData.has("dueDate")
          ? parseOptionalDate(parsed.data.dueDate)
          : existing.dueDate,
        startDate: formData.has("startDate")
          ? parseOptionalDate(parsed.data.startDate)
          : existing.startDate,
        estimateSize: parsed.data.estimateSize,
        isPrivate: parsed.data.isPrivate,
        documentId: validDocumentId,
        epicId: parsed.data.type === "EPIC" ? null : validEpicId,
        targetReleaseId: validReleaseId,
        milestoneId: validMilestoneId,
        labelsJson,
        isBlocked: parsed.data.isBlocked,
        blockedReason: parsed.data.isBlocked ? parsed.data.blockedReason : "",
        assigneeId: nextAssigneeId,
      },
    });

    if (nextAssigneeId && nextAssigneeId !== existing.assigneeId && nextAssigneeId !== user.id) {
      await notifyUser({
        userId: nextAssigneeId,
        projectId,
        type: "TASK_ASSIGNED",
        title: `وظیفه «${parsed.data.title}» به شما واگذار شد`,
        link: `/projects/${projectId}?tab=tasks&task=${taskId}`,
      });
    }

    if (existingNormalizedStatus !== parsed.data.status) {
      const nextLabel = TASK_STATUS[parsed.data.status as keyof typeof TASK_STATUS]?.label ?? parsed.data.status;
      await logActivity({
        projectId,
        type: parsed.data.status === "COMPLETED" ? "TASK_COMPLETED" : "TASK_STATUS_CHANGED",
        title: `وضعیت وظیفه «${parsed.data.title}» به «${nextLabel}» تغییر کرد`,
        actorId: user.id,
        actorName: snapshot.name,
        actorJobTitle: snapshot.jobTitle,
        actorProjectRole: snapshot.projectRole,
        entityType: "TASK",
        entityId: taskId,
        isPrivate: parsed.data.isPrivate,
        beforeJson: JSON.stringify({ status: existingNormalizedStatus }),
        afterJson: JSON.stringify({ status: parsed.data.status }),
      });

      if (parsed.data.status === "COMPLETED") {
        await recordAutomationTrigger(
          projectId,
          "TASK_COMPLETED",
          `وظیفه «${parsed.data.title}» تکمیل شد`
        );
      }
    } else {
      await logActivity({
        projectId,
        type: "TASK_UPDATED",
        title: `مشخصات وظیفه «${parsed.data.title}» به‌روزرسانی شد`,
        actorId: user.id,
        actorName: snapshot.name,
        actorJobTitle: snapshot.jobTitle,
        actorProjectRole: snapshot.projectRole,
        entityType: "TASK",
        entityId: taskId,
        isPrivate: parsed.data.isPrivate,
      });
    }

    if (parsed.data.description !== existing.description) {
      await syncTaskMentionsAndNotify({
        projectId,
        taskId,
        taskTitle: parsed.data.title,
        text: parsed.data.description,
        actorId: user.id,
        actorName: snapshot.name,
        isPrivate: parsed.data.isPrivate,
        context: "TASK",
        replaceExistingTaskMentions: true,
      });
    }

    revalidateTaskViews(projectId);
    return { ok: true, success: "تغییرات وظیفه ذخیره شد." };
  } catch {
    return { ok: false, error: "ذخیره وظیفه انجام نشد. لطفاً دوباره تلاش کنید." };
  }
}

export async function addTaskComment(
  projectId: string,
  taskId: string,
  body: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    const user = await requireUser();
    const access = await requireProjectAccess(projectId, user);
    const pausedErr = await ensureNotPaused(projectId);
    if (pausedErr) return { ok: false, error: pausedErr };

    const cleanBody = body.trim().slice(0, 2000);
    if (cleanBody.length < 2) {
      return { ok: false, error: "متن یادداشت باید حداقل ۲ نویسه باشد." };
    }

    const task = await db.task.findFirst({
      where: { id: taskId, projectId },
      select: { id: true, title: true, isPrivate: true, assigneeId: true, createdByUserId: true },
    });
    if (!task) return { ok: false, error: "وظیفه یافت نشد." };
    if (task.isPrivate && !access.can("viewPrivate")) {
      return { ok: false, error: "دسترسی به این وظیفه را ندارید." };
    }

    const snapshot = await getActorSnapshot(user.id, projectId);

    await logActivity({
      projectId,
      type: "TASK_COMMENT",
      title: `یادداشت جدید در وظیفه «${task.title}»`,
      detail: cleanBody,
      actorId: user.id,
      actorName: snapshot.name,
      actorJobTitle: snapshot.jobTitle,
      actorProjectRole: snapshot.projectRole,
      entityType: "TASK",
      entityId: taskId,
      isPrivate: task.isPrivate,
    });

    await syncTaskMentionsAndNotify({
      projectId,
      taskId,
      taskTitle: task.title,
      text: cleanBody,
      actorId: user.id,
      actorName: snapshot.name,
      isPrivate: task.isPrivate,
      context: "COMMENT",
    });

    revalidateTaskViews(projectId);
    return { ok: true };
  } catch {
    return { ok: false, error: "ثبت یادداشت ناموفق بود." };
  }
}

export async function updateTaskChecklist(
  projectId: string,
  taskId: string,
  items: ChecklistItem[]
): Promise<{ ok: boolean; error?: string }> {
  try {
    const user = await requireUser();
    const access = await requireProjectAccess(projectId, user);
    if (!access.can("manageTasks")) {
      return { ok: false, error: "دسترسی تغییر چک‌لیست را ندارید." };
    }
    const pausedErr = await ensureNotPaused(projectId);
    if (pausedErr) return { ok: false, error: pausedErr };

    const existing = await db.task.findFirst({
      where: { id: taskId, projectId },
      select: { id: true, title: true, isPrivate: true },
    });
    if (!existing) return { ok: false, error: "وظیفه یافت نشد." };

    const clean = items
      .map((item, i) => ({
        id: item.id || `chk-${Date.now()}-${i}`,
        text: item.text.trim().slice(0, 300),
        done: Boolean(item.done),
      }))
      .filter((x) => x.text.length > 0)
      .slice(0, 30);

    await db.task.update({
      where: { id: taskId },
      data: { checklistJson: JSON.stringify(clean) },
    });

    revalidateTaskViews(projectId);
    return { ok: true };
  } catch {
    return { ok: false, error: "به‌روزرسانی چک‌لیست انجام نشد." };
  }
}

export async function createSubtask(
  projectId: string,
  parentTaskId: string,
  title: string
): Promise<{ ok: boolean; error?: string; subtaskId?: string }> {
  try {
    const user = await requireUser();
    const access = await requireProjectAccess(projectId, user);
    if (!access.can("manageTasks")) {
      return { ok: false, error: "دسترسی ثبت زیروظیفه را ندارید." };
    }
    const pausedErr = await ensureNotPaused(projectId);
    if (pausedErr) return { ok: false, error: pausedErr };

    const cleanTitle = title.trim();
    if (cleanTitle.length < 2) {
      return { ok: false, error: "عنوان زیروظیفه باید حداقل ۲ نویسه باشد." };
    }

    const parent = await db.task.findFirst({
      where: { id: parentTaskId, projectId },
      select: { id: true, title: true, type: true, parentTaskId: true, isPrivate: true, epicId: true },
    });
    if (!parent) return { ok: false, error: "وظیفه اصلی یافت نشد." };
    if (parent.type === "SUBTASK" || parent.parentTaskId) {
      return { ok: false, error: "زیروظیفه نمی‌تواند زیروظیفه دیگری داشته باشد (حداکثر یک سطح مجاز است)." };
    }
    if (parent.type === "EPIC") {
      return { ok: false, error: "برای بخش بزرگ (Epic) از وظیفه عادی متصل استفاده کنید." };
    }

    const snapshot = await getActorSnapshot(user.id, projectId);
    const created = await db.task.create({
      data: {
        projectId,
        parentTaskId: parent.id,
        epicId: parent.epicId,
        title: cleanTitle,
        status: "NOT_STARTED",
        type: "SUBTASK",
        priority: "NORMAL",
        isPrivate: parent.isPrivate,
        createdByUserId: user.id,
      },
    });

    await logActivity({
      projectId,
      type: "TASK_CREATED",
      title: `زیروظیفه «${cleanTitle}» در «${parent.title}» ثبت شد`,
      actorId: user.id,
      actorName: snapshot.name,
      actorJobTitle: snapshot.jobTitle,
      actorProjectRole: snapshot.projectRole,
      entityType: "TASK",
      entityId: parent.id,
      isPrivate: parent.isPrivate,
    });

    revalidateTaskViews(projectId);
    return { ok: true, subtaskId: created.id };
  } catch {
    return { ok: false, error: "ثبت زیروظیفه انجام نشد." };
  }
}

export async function toggleTaskBlocked(
  projectId: string,
  taskId: string,
  isBlocked: boolean,
  blockedReason: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    const user = await requireUser();
    const access = await requireProjectAccess(projectId, user);
    if (!access.can("manageTasks")) {
      return { ok: false, error: "دسترسی تغییر انسداد وظیفه را ندارید." };
    }
    const pausedErr = await ensureNotPaused(projectId);
    if (pausedErr) return { ok: false, error: pausedErr };

    const task = await db.task.findFirst({
      where: { id: taskId, projectId },
      select: { id: true, title: true, isPrivate: true },
    });
    if (!task) return { ok: false, error: "وظیفه یافت نشد." };

    const snapshot = await getActorSnapshot(user.id, projectId);

    await db.task.update({
      where: { id: taskId },
      data: {
        isBlocked,
        blockedReason: isBlocked ? blockedReason.trim().slice(0, 500) : "",
      },
    });

    await logActivity({
      projectId,
      type: "TASK_STATUS_CHANGED",
      title: isBlocked
        ? `وظیفه «${task.title}» مسدود علامت‌گذاری شد`
        : `انسداد وظیفه «${task.title}» برطرف شد`,
      detail: isBlocked ? blockedReason.trim().slice(0, 500) : "",
      actorId: user.id,
      actorName: snapshot.name,
      actorJobTitle: snapshot.jobTitle,
      actorProjectRole: snapshot.projectRole,
      entityType: "TASK",
      entityId: taskId,
      isPrivate: task.isPrivate,
    });

    revalidateTaskViews(projectId);
    return { ok: true };
  } catch {
    return { ok: false, error: "ثبت وضعیت انسداد انجام نشد." };
  }
}

export async function addTaskTimeLog(
  projectId: string,
  taskId: string,
  entry: { minutes: number; note: string; date: string }
): Promise<{ ok: boolean; error?: string }> {
  try {
    const user = await requireUser();
    const access = await requireProjectAccess(projectId, user);
    if (!access.can("manageTasks")) {
      return { ok: false, error: "دسترسی ثبت زمان را ندارید." };
    }

    const task = await db.task.findFirst({
      where: { id: taskId, projectId },
      select: { id: true, timeLogJson: true },
    });
    if (!task) return { ok: false, error: "وظیفه یافت نشد." };

    const mins = Math.round(Number(entry.minutes));
    if (!Number.isFinite(mins) || mins <= 0 || mins > 24 * 60) {
      return { ok: false, error: "مدت زمان باید بین ۱ تا ۱۴۴۰ دقیقه باشد." };
    }

    const existing = parseTimeLogJson(task.timeLogJson);
    const nextItem: TimeLogEntry = {
      id: `tl-${Date.now()}`,
      minutes: mins,
      note: entry.note.trim().slice(0, 200),
      date: entry.date.trim(),
      createdAt: new Date().toISOString(),
    };
    const nextList = [nextItem, ...existing].slice(0, 100);
    const total = nextList.reduce((sum, x) => sum + x.minutes, 0);

    await db.task.update({
      where: { id: taskId },
      data: {
        timeLogJson: JSON.stringify(nextList),
        timeSpentMinutes: total,
      },
    });

    revalidateTaskViews(projectId);
    return { ok: true };
  } catch {
    return { ok: false, error: "ثبت زمان انجام نشد." };
  }
}

export async function deleteTaskTimeLog(
  projectId: string,
  taskId: string,
  entryId: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    const user = await requireUser();
    const access = await requireProjectAccess(projectId, user);
    if (!access.can("manageTasks")) {
      return { ok: false, error: "دسترسی حذف زمان را ندارید." };
    }

    const task = await db.task.findFirst({
      where: { id: taskId, projectId },
      select: { id: true, timeLogJson: true },
    });
    if (!task) return { ok: false, error: "وظیفه یافت نشد." };

    const nextList = parseTimeLogJson(task.timeLogJson).filter((x) => x.id !== entryId);
    const total = nextList.reduce((sum, x) => sum + x.minutes, 0);

    await db.task.update({
      where: { id: taskId },
      data: {
        timeLogJson: JSON.stringify(nextList),
        timeSpentMinutes: total,
      },
    });

    revalidateTaskViews(projectId);
    return { ok: true };
  } catch {
    return { ok: false, error: "حذف رکورد زمان انجام نشد." };
  }
}

export async function toggleTaskTimeClientVisibility(
  projectId: string,
  taskId: string,
  visible: boolean
): Promise<{ ok: boolean; error?: string }> {
  try {
    const user = await requireUser();
    const access = await requireProjectAccess(projectId, user);
    if (!access.can("manageTasks")) {
      return { ok: false, error: "دسترسی تغییر نمایش زمان را ندارید." };
    }

    const task = await db.task.findFirst({ where: { id: taskId, projectId }, select: { id: true } });
    if (!task) return { ok: false, error: "وظیفه یافت نشد." };

    await db.task.update({
      where: { id: taskId },
      data: { timeVisibleClient: visible },
    });

    revalidateTaskViews(projectId);
    return { ok: true };
  } catch {
    return { ok: false, error: "ذخیره تنظیم نمایش زمان انجام نشد." };
  }
}

export async function bulkUpdateTasks(
  projectId: string,
  taskIds: string[],
  patch: { status?: string; priority?: string; addLabel?: string }
): Promise<{ ok: boolean; error?: string }> {
  try {
    const user = await requireUser();
    const access = await requireProjectAccess(projectId, user);
    if (!access.can("manageTasks")) {
      return { ok: false, error: "دسترسی ویرایش گروهی را ندارید." };
    }
    const pausedErr = await ensureNotPaused(projectId);
    if (pausedErr) return { ok: false, error: pausedErr };

    if (!Array.isArray(taskIds) || taskIds.length === 0) {
      return { ok: false, error: "هیچ وظیفه‌ای انتخاب نشده است." };
    }

    const normalizedPatchStatus = patch.status ? normalizeTaskStatus(patch.status) : undefined;
    if (patch.priority && !VALID_PRIORITIES.includes(patch.priority as (typeof VALID_PRIORITIES)[number])) {
      return { ok: false, error: "اولویت معتبر نیست." };
    }

    const targets = await db.task.findMany({
      where: { projectId, id: { in: taskIds } },
      select: { id: true, labelsJson: true },
    });
    if (targets.length === 0) return { ok: false, error: "وظایف انتخاب‌شده یافت نشدند." };

    const snapshot = await getActorSnapshot(user.id, projectId);

    await db.$transaction(async (tx) => {
      for (const t of targets) {
        const data: { status?: string; priority?: string; labelsJson?: string } = {};
        if (normalizedPatchStatus) data.status = normalizedPatchStatus;
        if (patch.priority) data.priority = patch.priority;
        if (patch.addLabel) {
          const labels = parseLabelsJson(t.labelsJson);
          if (!labels.includes(patch.addLabel)) {
            data.labelsJson = JSON.stringify([...labels, patch.addLabel].slice(0, 10));
          }
        }
        if (Object.keys(data).length > 0) {
          await tx.task.update({ where: { id: t.id }, data });
        }
      }
      await logActivity(
        {
          projectId,
          type: "TASK_STATUS_CHANGED",
          title: `به‌روزرسانی گروهی روی ${targets.length.toLocaleString("fa-IR")} وظیفه انجام شد`,
          actorId: user.id,
          actorName: snapshot.name,
          actorJobTitle: snapshot.jobTitle,
          actorProjectRole: snapshot.projectRole,
          entityType: "TASK",
          isPrivate: true,
        },
        tx
      );
    });

    revalidateTaskViews(projectId);
    return { ok: true };
  } catch {
    return { ok: false, error: "تغییر گروهی انجام نشد." };
  }
}

export async function updateProjectLabels(
  projectId: string,
  labels: string[]
): Promise<{ ok: boolean; error?: string }> {
  try {
    const user = await requireUser();
    const access = await requireProjectAccess(projectId, user);
    if (!access.can("manageTasks")) {
      return { ok: false, error: "دسترسی مدیریت برچسب‌ها را ندارید." };
    }
    const clean = Array.from(
      new Set(labels.map((l) => l.trim()).filter((l) => l.length > 0 && l.length <= 32))
    ).slice(0, 20);
    await db.project.update({
      where: { id: projectId },
      data: { labelsJson: JSON.stringify(clean) },
    });
    revalidateTaskViews(projectId);
    return { ok: true };
  } catch {
    return { ok: false, error: "ذخیره برچسب‌های پروژه انجام نشد." };
  }
}

export async function deleteTask(
  projectId: string,
  taskId: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    const user = await requireUser();
    const access = await requireProjectAccess(projectId, user);
    if (!access.can("manageTasks")) {
      return { ok: false, error: "دسترسی حذف وظیفه را ندارید." };
    }
    const pausedErr = await ensureNotPaused(projectId);
    if (pausedErr) return { ok: false, error: pausedErr };

    const task = await db.task.findFirst({ where: { id: taskId, projectId } });
    if (!task) return { ok: false, error: "وظیفه یافت نشد." };

    const snapshot = await getActorSnapshot(user.id, projectId);
    await db.task.delete({ where: { id: taskId } });
    await logActivity({
      projectId,
      type: "TASK_DELETED",
      title: `وظیفه «${task.title}» حذف شد`,
      actorId: user.id,
      actorName: snapshot.name,
      actorJobTitle: snapshot.jobTitle,
      actorProjectRole: snapshot.projectRole,
      entityType: "TASK",
      entityId: taskId,
      isPrivate: true,
    });
    revalidateTaskViews(projectId);
    return { ok: true };
  } catch {
    return { ok: false, error: "حذف وظیفه انجام نشد." };
  }
}
