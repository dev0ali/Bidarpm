"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser, type SessionUser } from "@/lib/session";
import { requireProjectAccess, requireProjectObserver } from "@/lib/access";
import { normalizeTaskStatus } from "@/lib/dashboard-helpers";
import { normalizeProjectRole } from "@/lib/project-roles";
import { taskInViewScope } from "@/lib/team-scope";
import { logActivity, getActorSnapshot, notifyProjectMembers, notifyUser } from "@/lib/notify";
import { parseChecklistJson, type ChecklistItem } from "@/lib/workflow-helpers";

export type ReviewActionResult = { ok: boolean; error?: string };

const REVIEW_DECISIONS = ["APPROVED", "REJECTED", "QUESTION"] as const;
export type ReviewDecision = (typeof REVIEW_DECISIONS)[number];

function revalidateProjectViews(projectId: string) {
  revalidatePath(`/projects/${projectId}`);
  revalidatePath(`/client/projects/${projectId}`);
  revalidatePath("/tasks");
  revalidatePath("/requests");
  revalidatePath("/dashboard");
  revalidatePath("/");
  revalidatePath("/notifications");
  revalidatePath("/calendar");
}

/** پروژهٔ متوقف‌شده اجازهٔ تغییر اجرایی نمی‌دهد (قفل سمت سرور). */
export async function assertProjectNotSuspended(
  projectId: string,
  prisma: typeof db = db
): Promise<void> {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { status: true, suspensionReason: true },
  });
  if (project?.status === "PAUSED") {
    throw new Error(
      `این پروژه متوقف موقت است و عملیات اجرایی در آن قفل است.${project.suspensionReason ? ` دلیل: ${project.suspensionReason}` : ""}`
    );
  }
}

/**
 * ارسال وظیفه برای بررسی ناظر — مسئول وظیفه، مدیر پروژه یا مجری می‌تواند ارسال کند.
 */
export async function submitTaskForReview(
  projectId: string,
  taskId: string
): Promise<ReviewActionResult> {
  try {
    const user = await requireUser();
    const access = await requireProjectAccess(projectId, user);
    const task = await db.task.findFirst({
      where: { id: taskId, projectId },
      select: {
        id: true,
        title: true,
        status: true,
        assigneeId: true,
        createdByUserId: true,
        isPrivate: true,
        project: { select: { status: true, name: true } },
      },
    });
    if (!task) return { ok: false, error: "وظیفه پیدا نشد." };
    if (task.project.status === "PAUSED") {
      return { ok: false, error: "پروژه متوقف موقت است؛ تا ازسرگیری، ارسال برای بررسی ممکن نیست." };
    }

    const isAssignee = task.assigneeId === user.id;
    const isCreator = task.createdByUserId === user.id;
    if (!access.can("submitForReview") || (!isAssignee && !isCreator && !access.can("manageTasks"))) {
      return { ok: false, error: "فقط مسئول وظیفه یا مدیر پروژه می‌تواند آن را برای بررسی ارسال کند." };
    }

    const normalizedStatus = normalizeTaskStatus(task.status);
    const allowedFrom = [
      "NOT_STARTED",
      "IN_PROGRESS",
      "WAITING_FOR_DATA",
      "CHANGES_REQUESTED",
      "BACKLOG",
    ];
    if (!allowedFrom.includes(normalizedStatus)) {
      return { ok: false, error: "این وظیفه در وضعیت قابل ارسال برای بررسی نیست." };
    }

    const snapshot = await getActorSnapshot(user.id, projectId);
    const round = (await db.taskReview.count({ where: { taskId } })) + 1;

    await db.$transaction(async (tx) => {
      await tx.taskReview.create({
        data: {
          taskId,
          projectId,
          round,
          status: "OPEN",
        },
      });
      await tx.task.update({ where: { id: taskId }, data: { status: "IN_REVIEW" } });
      await logActivity(
        {
          projectId,
          type: "TASK_SUBMITTED_FOR_REVIEW",
          title: `وظیفه «${task.title}» برای بررسی ناظر ارسال شد (دور ${round})`,
          actorId: user.id,
          actorName: snapshot.name,
          actorJobTitle: snapshot.jobTitle,
          actorProjectRole: snapshot.projectRole,
          isPrivate: task.isPrivate,
          entityType: "TASK",
          entityId: taskId,
          reviewRoundId: String(round),
        },
        tx
      );
    });

    const members = await db.projectMember.findMany({
      where: { projectId, isActive: true },
      select: { userId: true, role: true },
    });
    for (const member of members) {
      if (member.userId === user.id) continue;
      const role = normalizeProjectRole(member.role);
      if (role !== "OBSERVER" && role !== "PROJECT_MANAGER") continue;
      if (task.isPrivate && role === "OBSERVER") continue;
      await notifyUser({
        userId: member.userId,
        type: "TASK_SUBMITTED_FOR_REVIEW",
        title: `وظیفه «${task.title}» منتظر بررسی شماست`,
        body: `در پروژه «${task.project.name}» برای بررسی ارسال شده است.`,
        link: `/projects/${projectId}?tab=tasks&task=${taskId}`,
        projectId,
        dedupeKey: `review:${taskId}:${round}:${member.userId}`,
      });
    }

    revalidateProjectViews(projectId);
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "ارسال برای بررسی ناموفق بود." };
  }
}

/**
 * تصمیم ناظر روی یک دور بررسی:
 * - APPROVED => COMPLETED
 * - REJECTED => CHANGES_REQUESTED (دلیل اجباری)
 * - QUESTION => WAITING_FOR_DATA
 */
export async function decideTaskReview(
  projectId: string,
  taskId: string,
  reviewId: string,
  decision: string,
  reason: string,
  note: string = ""
): Promise<ReviewActionResult> {
  try {
    const user = await requireUser();
    const access = await requireProjectObserver(projectId, user);
    if (!REVIEW_DECISIONS.includes(decision as ReviewDecision)) {
      return { ok: false, error: "تصمیم انتخاب‌شده معتبر نیست." };
    }
    const cleanReason = reason.trim().slice(0, 2_000);
    const cleanNote = note.trim().slice(0, 2_000);
    if (decision === "REJECTED" && cleanReason.length < 5) {
      return { ok: false, error: "رد وظیفه بدون ثبت دلیل (حداقل ۵ نویسه) ممکن نیست." };
    }
    if (decision === "QUESTION" && cleanNote.length < 3 && cleanReason.length < 3) {
      return { ok: false, error: "متن پرسش ناظر را وارد کنید." };
    }

    const project = await db.project.findUnique({
      where: { id: projectId },
      select: { status: true, name: true },
    });
    if (!project) return { ok: false, error: "پروژه پیدا نشد." };
    if (project.status === "PAUSED") {
      return { ok: false, error: "پروژه متوقف موقت است؛ ابتدا پروژه را ازسرگیری کنید." };
    }

    const task = await db.task.findFirst({
      where: { id: taskId, projectId },
      select: {
        id: true,
        title: true,
        assigneeId: true,
        createdByUserId: true,
        isPrivate: true,
        owningTeamId: true,
      },
    });
    if (!task) return { ok: false, error: "وظیفه پیدا نشد." };

    // BDR-04: اختیار تصمیم به‌تنهایی کافی نیست؛ وظیفه باید در محدودهٔ دید هم باشد.
    if (!taskInViewScope(access.teamScope, task, access.can("viewPrivate"))) {
      return {
        ok: false,
        error: "این وظیفه در محدودهٔ دید شما نیست؛ تصمیم روی آن ثبت نمی‌شود. برای دسترسی، از مدیر پروژه مجوز بگیرید.",
      };
    }

    if (task.assigneeId === user.id || task.createdByUserId === user.id) {
      return {
        ok: false,
        error:
          "تأیید خودی مجاز نیست؛ این وظیفه به شما واگذار شده یا توسط شما ثبت شده است. بررسی باید توسط ناظر دیگری انجام شود.",
      };
    }

    const review = await db.taskReview.findFirst({
      where: { id: reviewId, taskId, projectId },
      select: { id: true, round: true, status: true },
    });
    if (!review) return { ok: false, error: "دور بررسی پیدا نشد." };
    if (review.status !== "OPEN") {
      return { ok: false, error: "این دور بررسی قبلاً توسط ناظر دیگری بسته شده است." };
    }

    const snapshot = await getActorSnapshot(user.id, projectId);
    const decidedAt = new Date();
    let nextStatus = "IN_REVIEW";
    if (decision === "APPROVED") nextStatus = "COMPLETED";
    if (decision === "REJECTED") nextStatus = "CHANGES_REQUESTED";
    if (decision === "QUESTION") nextStatus = "WAITING_FOR_DATA";

    const result = await db.$transaction(async (tx) => {
      const closed = await tx.taskReview.updateMany({
        where: { id: review.id, status: "OPEN" },
        data: {
          status: decision,
          reviewerId: user.id,
          reviewerName: snapshot.name,
          reviewerJobTitle: snapshot.jobTitle,
          reviewerProjectRole: snapshot.projectRole,
          reason: cleanReason,
          note: cleanNote,
          decidedAt,
        },
      });
      if (closed.count === 0) return null;

      await tx.task.update({ where: { id: taskId }, data: { status: nextStatus } });

      const labels: Record<string, string> = {
        APPROVED: "تأیید شد",
        REJECTED: "برای اصلاح برگردانده شد",
        QUESTION: "نیازمند دریافت اطلاعات بیشتر است",
      };
      await logActivity(
        {
          projectId,
          type:
            decision === "APPROVED"
              ? "TASK_REVIEW_APPROVED"
              : decision === "REJECTED"
                ? "TASK_REVIEW_REJECTED"
                : "TASK_REVIEW_QUESTION",
          title: `وظیفه «${task.title}» ${labels[decision] ?? "بررسی شد"}`,
          actorId: user.id,
          actorName: snapshot.name,
          actorJobTitle: snapshot.jobTitle,
          actorProjectRole: snapshot.projectRole,
          isPrivate: task.isPrivate,
          entityType: "TASK",
          entityId: taskId,
          reason: cleanReason || cleanNote,
          reviewRoundId: String(review.round),
        },
        tx
      );
      return { round: review.round };
    });

    if (!result) {
      return { ok: false, error: "این دور بررسی هم‌زمان توسط ناظر دیگری بسته شده است." };
    }

    const recipientIds = [task.assigneeId, task.createdByUserId].filter(
      (id, index, arr): id is string => Boolean(id) && arr.indexOf(id) === index
    );
    for (const recipientId of recipientIds) {
      if (recipientId === user.id) continue;
      await notifyUser({
        userId: recipientId,
        type: "TASK_REVIEW_DECIDED",
        title:
          decision === "APPROVED"
            ? `وظیفه «${task.title}» تأیید شد`
            : decision === "REJECTED"
              ? `وظیفه «${task.title}» برای اصلاح برگردانده شد`
              : `ناظر دربارهٔ وظیفه «${task.title}» توضیح خواست`,
        body: cleanReason || cleanNote,
        link: `/projects/${projectId}?tab=tasks&task=${taskId}`,
        projectId,
        dedupeKey: `review-decision:${review.id}:${recipientId}`,
      });
    }

    revalidateProjectViews(projectId);
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "ثبت تصمیم ناموفق بود." };
  }
}

export async function applyObserverTaskRevision(
  projectId: string,
  taskId: string,
  patch: { title?: string; description?: string; priority?: string; dueDate?: string },
  reason: string
): Promise<ReviewActionResult> {
  try {
    const user = await requireUser();
    const access = await requireProjectObserver(projectId, user);
    const cleanReason = reason.trim().slice(0, 2_000);
    if (cleanReason.length < 5) {
      return { ok: false, error: "دلیل اصلاح (حداقل ۵ نویسه) اجباری است." };
    }
    if (
      (patch.title !== undefined && (typeof patch.title !== "string" || patch.title.length > 250)) ||
      (patch.description !== undefined && (typeof patch.description !== "string" || patch.description.length > 4_000)) ||
      (patch.dueDate !== undefined &&
        (typeof patch.dueDate !== "string" ||
          (patch.dueDate !== "" && !Number.isFinite(Date.parse(patch.dueDate)))))
    ) {
      return { ok: false, error: "عنوان، توضیحات یا تاریخ بیش از حد مجاز یا نامعتبر است." };
    }
    const project = await db.project.findUnique({ where: { id: projectId }, select: { status: true } });
    if (project?.status === "PAUSED") {
      return { ok: false, error: "پروژه متوقف موقت است؛ اصلاح وظیفه ممکن نیست." };
    }

    const task = await db.task.findFirst({
      where: { id: taskId, projectId },
      select: {
        id: true,
        title: true,
        description: true,
        priority: true,
        dueDate: true,
        isPrivate: true,
        owningTeamId: true,
      },
    });
    if (!task) return { ok: false, error: "وظیفه پیدا نشد." };

    // BDR-04: اصلاح ناظر هم فقط روی وظیفهٔ در محدودهٔ دید او ممکن است.
    if (!taskInViewScope(access.teamScope, task, access.can("viewPrivate"))) {
      return {
        ok: false,
        error: "این وظیفه در محدودهٔ دید شما نیست؛ اصلاح آن ممکن نیست. برای دسترسی، از مدیر پروژه مجوز بگیرید.",
      };
    }

    const before: Record<string, unknown> = {
      title: task.title,
      description: task.description,
      priority: task.priority,
      dueDate: task.dueDate?.toISOString() ?? "",
    };
    const after: Record<string, unknown> = { ...before };
    if (typeof patch.title === "string" && patch.title.trim().length >= 2) after.title = patch.title.trim();
    if (typeof patch.description === "string") after.description = patch.description;
    if (patch.priority && ["NORMAL", "IMPORTANT", "URGENT"].includes(patch.priority)) after.priority = patch.priority;
    if (typeof patch.dueDate === "string") after.dueDate = patch.dueDate;

    if (JSON.stringify(before) === JSON.stringify(after)) {
      return { ok: false, error: "تغییری برای ثبت نسخهٔ جدید وجود ندارد." };
    }

    const snapshot = await getActorSnapshot(user.id, projectId);
    const round = await db.taskReview.count({ where: { taskId } });

    await db.$transaction(async (tx) => {
      await tx.task.update({
        where: { id: taskId },
        data: {
          ...(typeof after.title === "string" ? { title: after.title } : {}),
          ...(typeof after.description === "string" ? { description: after.description } : {}),
          ...(typeof after.priority === "string" ? { priority: after.priority } : {}),
          ...(after.dueDate
            ? { dueDate: new Date(String(after.dueDate)) }
            : { dueDate: null }),
        },
      });
      await tx.taskRevision.create({
        data: {
          taskId,
          projectId,
          round,
          actorId: user.id,
          actorName: snapshot.name,
          actorJobTitle: snapshot.jobTitle,
          actorProjectRole: snapshot.projectRole,
          field: "task-details",
          beforeJson: JSON.stringify(before),
          afterJson: JSON.stringify(after),
          reason: cleanReason,
        },
      });
      await logActivity(
        {
          projectId,
          type: "TASK_REVISED_BY_OBSERVER",
          title: `مشخصات وظیفه «${task.title}» توسط ناظر اصلاح شد`,
          actorId: user.id,
          actorName: snapshot.name,
          actorJobTitle: snapshot.jobTitle,
          actorProjectRole: snapshot.projectRole,
          isPrivate: task.isPrivate,
          entityType: "TASK",
          entityId: taskId,
          detail: cleanReason,
          reason: cleanReason,
          beforeJson: JSON.stringify(before),
          afterJson: JSON.stringify(after),
          reviewRoundId: String(round),
        },
        tx
      );
    });

    revalidateProjectViews(projectId);
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "ثبت اصلاح ناموفق بود." };
  }
}

export async function reviseTaskChecklist(
  projectId: string,
  taskId: string,
  items: ChecklistItem[],
  reason: string
): Promise<ReviewActionResult> {
  try {
    const user = await requireUser();
    const access = await requireProjectObserver(projectId, user);
    const cleanReason = reason.trim().slice(0, 2_000);
    if (cleanReason.length < 5) {
      return { ok: false, error: "دلیل اصلاح معیارها (حداقل ۵ نویسه) اجباری است." };
    }
    if (!Array.isArray(items) || items.length > 100) {
      return { ok: false, error: "چک‌لیست نمی‌تواند بیش از ۱۰۰ مورد داشته باشد." };
    }
    const cleanItems: ChecklistItem[] = items
      .filter((item): item is ChecklistItem => Boolean(item) && typeof item.text === "string")
      .map((item, idx) => ({
        id: typeof item.id === "string" && item.id.trim() ? item.id.trim() : `chk-${idx}`,
        text: item.text.trim().slice(0, 300),
        done: Boolean(item.done),
      }))
      .filter((item) => item.text.length > 0);
    if (cleanItems.length !== items.length || new Set(cleanItems.map((item) => item.text)).size !== cleanItems.length) {
      return { ok: false, error: "موارد چک‌لیست باید متن معتبر و یکتا داشته باشند." };
    }
    const project = await db.project.findUnique({ where: { id: projectId }, select: { status: true } });
    if (project?.status === "PAUSED") {
      return { ok: false, error: "پروژه متوقف موقت است؛ اصلاح معیارها ممکن نیست." };
    }

    const task = await db.task.findFirst({
      where: { id: taskId, projectId },
      select: {
        id: true,
        title: true,
        status: true,
        checklistJson: true,
        isPrivate: true,
        owningTeamId: true,
      },
    });
    if (!task) return { ok: false, error: "وظیفه پیدا نشد." };

    // BDR-04: اصلاح معیارهای پذیرش فقط روی وظیفهٔ در محدودهٔ دید ناظر ممکن است.
    if (!taskInViewScope(access.teamScope, task, access.can("viewPrivate"))) {
      return {
        ok: false,
        error: "این وظیفه در محدودهٔ دید شما نیست؛ اصلاح معیارها ممکن نیست. برای دسترسی، از مدیر پروژه مجوز بگیرید.",
      };
    }
    const beforeItems = parseChecklistJson(task.checklistJson);
    const before = beforeItems.map((i) => ({ text: i.text, done: i.done }));
    const after = cleanItems.map((i) => ({ text: i.text, done: i.done }));
    if (JSON.stringify(before) === JSON.stringify(after)) {
      return { ok: false, error: "تغییری در معیارهای پذیرش وجود ندارد." };
    }

    const snapshot = await getActorSnapshot(user.id, projectId);
    const round = await db.taskReview.count({ where: { taskId } });
    const curr = normalizeTaskStatus(task.status);
    const nextStatus =
      curr === "IN_REVIEW" || curr === "AWAITING_SUPERVISOR_APPROVAL" || curr === "COMPLETED"
        ? "IN_PROGRESS"
        : task.status;

    await db.$transaction(async (tx) => {
      await tx.task.update({
        where: { id: taskId },
        data: {
          checklistJson: JSON.stringify(cleanItems),
          status: nextStatus,
        },
      });
      await tx.taskRevision.create({
        data: {
          taskId,
          projectId,
          round,
          actorId: user.id,
          actorName: snapshot.name,
          actorJobTitle: snapshot.jobTitle,
          actorProjectRole: snapshot.projectRole,
          field: "acceptance-criteria",
          beforeJson: JSON.stringify(before),
          afterJson: JSON.stringify(after),
          reason: cleanReason,
        },
      });
      await tx.taskReview.updateMany({
        where: { taskId, status: "OPEN" },
        data: { status: "SUPERSEDED", reason: "معیارهای پذیرش توسط ناظر تغییر کرد.", decidedAt: new Date() },
      });
      await logActivity(
        {
          projectId,
          type: "TASK_CHECKLIST_REVISED_BY_OBSERVER",
          title: `معیارهای پذیرش وظیفه «${task.title}» توسط ناظر اصلاح شد`,
          actorId: user.id,
          actorName: snapshot.name,
          actorJobTitle: snapshot.jobTitle,
          actorProjectRole: snapshot.projectRole,
          isPrivate: task.isPrivate,
          entityType: "TASK",
          entityId: taskId,
          detail: cleanReason,
          reason: cleanReason,
          beforeJson: JSON.stringify(before),
          afterJson: JSON.stringify(after),
          reviewRoundId: String(round),
        },
        tx
      );
    });

    await syncChecklistItems(projectId, taskId, cleanItems, user, snapshot);
    revalidateProjectViews(projectId);
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "ثبت اصلاح معیارها ناموفق بود." };
  }
}

async function syncChecklistItems(
  projectId: string,
  taskId: string,
  items: ChecklistItem[],
  user: SessionUser,
  snapshot: { name: string; jobTitle: string; projectRole: string }
) {
  const existing = await db.checklistItem.findMany({ where: { taskId }, orderBy: { position: "asc" } });
  const existingByText = new Map(existing.map((e) => [e.title, e]));
  for (let index = 0; index < items.length; index += 1) {
    const item = items[index];
    const found = existingByText.get(item.text);
    if (found) {
      if (found.isDone !== item.done) {
        await db.checklistItem.update({
          where: { id: found.id },
          data: {
            isDone: item.done,
            doneById: item.done ? user.id : null,
            doneByLabel: item.done ? snapshot.name : "",
            doneAt: item.done ? new Date() : null,
            lastActionById: user.id,
            lastActionByLabel: snapshot.name,
            lastActionAt: new Date(),
            position: index,
          },
        });
        await db.checklistItemEvent.create({
          data: {
            itemId: found.id,
            action: item.done ? "COMPLETED" : "REOPENED",
            actorId: user.id,
            actorLabel: snapshot.name,
            actorJobTitle: snapshot.jobTitle,
            actorProjectRole: snapshot.projectRole,
          },
        });
      }
      existingByText.delete(item.text);
      continue;
    }
    const created = await db.checklistItem.create({
      data: {
        taskId,
        projectId,
        title: item.text,
        isDone: item.done,
        position: index,
        createdById: user.id,
        createdByLabel: snapshot.name,
        doneById: item.done ? user.id : null,
        doneByLabel: item.done ? snapshot.name : "",
        doneAt: item.done ? new Date() : null,
      },
    });
    await db.checklistItemEvent.create({
      data: {
        itemId: created.id,
        action: "CREATED",
        actorId: user.id,
        actorLabel: snapshot.name,
        actorJobTitle: snapshot.jobTitle,
        actorProjectRole: snapshot.projectRole,
      },
    });
  }
  for (const removed of existingByText.values()) {
    await db.checklistItem.delete({ where: { id: removed.id } });
  }
}

/** توقف موقت پروژه — ناظر یا مدیر پروژه؛ دلیل اجباری. */
export async function suspendProject(
  projectId: string,
  reason: string
): Promise<ReviewActionResult> {
  try {
    const user = await requireUser();
    await requireProjectObserver(projectId, user);
    const cleanReason = reason.trim().slice(0, 2_000);
    if (cleanReason.length < 5) {
      return { ok: false, error: "دلیل توقف (حداقل ۵ نویسه) اجباری است." };
    }
    const project = await db.project.findUnique({
      where: { id: projectId },
      select: { id: true, name: true, status: true },
    });
    if (!project) return { ok: false, error: "پروژه پیدا نشد." };
    if (project.status === "PAUSED") return { ok: false, error: "پروژه از قبل متوقف شده است." };

    const snapshot = await getActorSnapshot(user.id, projectId);
    await db.$transaction(async (tx) => {
      await tx.project.update({
        where: { id: projectId },
        data: {
          status: "PAUSED",
          suspendedAt: new Date(),
          suspendedById: user.id,
          suspensionReason: cleanReason,
        },
      });
      await logActivity(
        {
          projectId,
          type: "PROJECT_SUSPENDED",
          title: `پروژه متوقف موقت شد — دلیل: ${cleanReason}`,
          actorId: user.id,
          actorName: snapshot.name,
          actorJobTitle: snapshot.jobTitle,
          actorProjectRole: snapshot.projectRole,
          entityType: "PROJECT",
          entityId: projectId,
          detail: cleanReason,
          reason: cleanReason,
        },
        tx
      );
    });

    await notifyProjectMembers({
      projectId,
      actorId: user.id,
      type: "PROJECT_SUSPENDED",
      title: `پروژه «${project.name}» متوقف موقت شد`,
      body: `دلیل: ${cleanReason}`,
      link: `/projects/${projectId}`,
      dedupeKey: `project-suspended:${projectId}`,
    });

    revalidateProjectViews(projectId);
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "توقف پروژه ناموفق بود." };
  }
}

/** ازسرگیری پروژه — ناظر یا مدیر پروژه؛ ثبت توضیح. */
export async function resumeProject(
  projectId: string,
  note: string
): Promise<ReviewActionResult> {
  try {
    const user = await requireUser();
    await requireProjectObserver(projectId, user);
    const cleanNote = note.trim().slice(0, 2_000);
    if (cleanNote.length < 3) {
      return { ok: false, error: "توضیح ازسرگیری (حداقل ۳ نویسه) اجباری است." };
    }
    const project = await db.project.findUnique({
      where: { id: projectId },
      select: { id: true, name: true, status: true },
    });
    if (!project) return { ok: false, error: "پروژه پیدا نشد." };
    if (project.status !== "PAUSED") return { ok: false, error: "پروژه در وضعیت توقف موقت نیست." };

    const snapshot = await getActorSnapshot(user.id, projectId);
    await db.$transaction(async (tx) => {
      await tx.project.update({
        where: { id: projectId },
        data: {
          status: "ACTIVE",
          resumeNote: cleanNote,
          resumedAt: new Date(),
          resumedById: user.id,
        },
      });
      await logActivity(
        {
          projectId,
          type: "PROJECT_RESUMED",
          title: `پروژه از سر گرفته شد — توضیح: ${cleanNote}`,
          actorId: user.id,
          actorName: snapshot.name,
          actorJobTitle: snapshot.jobTitle,
          actorProjectRole: snapshot.projectRole,
          entityType: "PROJECT",
          entityId: projectId,
          detail: cleanNote,
        },
        tx
      );
    });

    await notifyProjectMembers({
      projectId,
      actorId: user.id,
      type: "PROJECT_RESUMED",
      title: `پروژه «${project.name}» از سر گرفته شد`,
      body: cleanNote,
      link: `/projects/${projectId}`,
      dedupeKey: `project-resumed:${projectId}:${Date.now()}`,
    });

    revalidateProjectViews(projectId);
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "ازسرگیری پروژه ناموفق بود." };
  }
}
