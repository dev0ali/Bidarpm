"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { requireProjectAccess, requireProjectOwner } from "@/lib/access";
import { getActorSnapshot, logActivity, notifyProjectMembers } from "@/lib/notify";
import { isAutomationRuleEnabled, recordAutomationTrigger } from "@/lib/automation-engine";
import { normalizeProjectRole } from "@/lib/project-roles";
import { REQUEST_TYPE, IDEA_STATUS } from "@/lib/constants";
import type { ActionState } from "@/lib/actions/auth";

const VALID_REQUEST_TYPES = ["BUG", "FEATURE", "CHANGE", "OTHER"] as const;
const VALID_IDEA_STATUSES = [
  "NEW",
  "REVIEWING",
  "NEEDS_INFO",
  "ACCEPTED",
  "DEFERRED",
  "REJECTED",
  "CONVERTED",
] as const;

const detailsSchema = z.object({
  pageOrSection: z.string().trim().max(200).optional().default(""),
  currentBehavior: z.string().trim().max(1000).optional().default(""),
  expectedBehavior: z.string().trim().max(1000).optional().default(""),
  desiredOutcome: z.string().trim().max(1000).optional().default(""),
  urgency: z.enum(["LOW", "MEDIUM", "HIGH"]).optional().default("MEDIUM"),
  neededByDate: z.string().trim().max(30).optional().default(""),
});

function revalidateRequestViews(projectId: string) {
  revalidatePath(`/projects/${projectId}`);
  revalidatePath(`/client/projects/${projectId}`);
  revalidatePath("/dashboard");
  revalidatePath("/");
  revalidatePath("/requests");
  revalidatePath("/client");
}

export async function createIdea(
  projectId: string,
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const user = await requireUser();
  const access = await requireProjectAccess(projectId, user);
  const title = String(formData.get("title") || "").trim();
  const body = String(formData.get("body") || "").trim();
  const rawType = String(formData.get("requestType") || "FEATURE");
  if (rawType === "QUESTION") {
    return {
      ok: false,
      error: "برای سؤال یا هماهنگی، از بخش «گفت‌وگوهای رسمی و تأییدها» استفاده کنید.",
    };
  }
  if (!VALID_REQUEST_TYPES.includes(rawType as (typeof VALID_REQUEST_TYPES)[number])) {
    return { ok: false, error: "نوع درخواست معتبر نیست." };
  }
  const requestType = rawType;

  if (title.length < 3) return { ok: false, error: "عنوان درخواست را وارد کنید (حداقل ۳ نویسه)." };

  let parsedDetails = detailsSchema.parse({});
  const rawDetails = String(formData.get("detailsJson") || "{}");
  try {
    const obj = JSON.parse(rawDetails);
    const check = detailsSchema.safeParse(obj);
    if (check.success) parsedDetails = check.data;
  } catch {
    // keep default empty details
  }

  const myMembership = await db.projectMember.findUnique({
    where: { projectId_userId: { projectId, userId: user.id } },
    select: { teamId: true },
  });

  const createdIdea = await db.idea.create({
    data: {
      projectId,
      title,
      body,
      requestType,
      sourceTeamId: myMembership?.teamId ?? null,
      visibilityScope: "PROJECT",
      detailsJson: JSON.stringify(parsedDetails),
      isChangeRequest: false,
      createdById: user.id,
    },
  });

  const typeLabel =
    REQUEST_TYPE[requestType as keyof typeof REQUEST_TYPE]?.short ?? "درخواست";
  const snapshot = await getActorSnapshot(user.id, projectId);

  await logActivity({
    projectId,
    type: "IDEA_CREATED",
    title: `${typeLabel} جدید «${title}» ثبت شد`,
    actorId: user.id,
    actorName: snapshot.name,
    actorJobTitle: snapshot.jobTitle,
    actorProjectRole: snapshot.projectRole,
    entityType: "IDEA",
    entityId: createdIdea.id,
  });
  if (await isAutomationRuleEnabled(projectId, "NEW_CLIENT_REQUEST")) {
    await notifyProjectMembers({
      projectId,
      actorId: user.id,
      type: "IDEA_CREATED",
      title: `${typeLabel} جدید: ${title}`,
      link: `/projects/${projectId}?tab=conversations&section=ideas&idea=${createdIdea.id}`,
      clientLink: `/client/projects/${projectId}?tab=conversations&section=ideas&idea=${createdIdea.id}`,
    });
    await recordAutomationTrigger(
      projectId,
      "NEW_CLIENT_REQUEST",
      `اعلان درخواست جدید: ${title}`
    );
  }

  revalidateRequestViews(projectId);
  return {
    ok: true,
    success:
      normalizeProjectRole(access.role) === "OBSERVER"
        ? `درخواست شما با کد پیگیری ${createdIdea.id.slice(-8).toUpperCase()} ثبت شد. وضعیت فعلی: «جدید» — پس از بررسی اولیهٔ تیم، نتیجه در همین مرکز درخواست‌ها و گفت‌وگوی مرتبط اعلام می‌شود.`
        : `درخواست با کد پیگیری ${createdIdea.id.slice(-8).toUpperCase()} ثبت شد.`,
  };
}

export async function updateIdeaStatus(
  projectId: string,
  ideaId: string,
  status: string,
  developerNote?: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    const user = await requireUser();
    await requireProjectOwner(projectId, user);
    if (!VALID_IDEA_STATUSES.includes(status as (typeof VALID_IDEA_STATUSES)[number])) {
      return { ok: false, error: "وضعیت معتبر نیست." };
    }

    const existing = await db.idea.findFirst({ where: { id: ideaId, projectId } });
    if (!existing) return { ok: false, error: "درخواست یافت نشد." };
    if (existing.status === "CONVERTED" && status !== "CONVERTED") {
      return { ok: false, error: "این درخواست قبلاً به وظیفه تبدیل شده است." };
    }

    const cleanNote =
      developerNote !== undefined ? developerNote.trim().slice(0, 1500) : existing.developerNote;
    const snapshot = await getActorSnapshot(user.id, projectId);

    await db.idea.update({
      where: { id: ideaId },
      data: {
        status,
        developerNote: cleanNote,
      },
    });

    const statusLabel = IDEA_STATUS[status as keyof typeof IDEA_STATUS]?.label ?? status;
    await logActivity({
      projectId,
      type: "IDEA_UPDATED",
      title: `وضعیت درخواست «${existing.title}» به «${statusLabel}» تغییر کرد`,
      actorId: user.id,
      actorName: snapshot.name,
      actorJobTitle: snapshot.jobTitle,
      actorProjectRole: snapshot.projectRole,
      entityType: "IDEA",
      entityId: ideaId,
    });

    if (
      status === "NEEDS_INFO" ||
      status === "DEFERRED" ||
      status === "REJECTED" ||
      status === "ACCEPTED"
    ) {
      await notifyProjectMembers({
        projectId,
        actorId: user.id,
        type: "IDEA_UPDATED",
        title:
          status === "NEEDS_INFO"
            ? `درخواست «${existing.title}» نیاز به توضیح بیشتر شما دارد`
            : `وضعیت درخواست «${existing.title}» به «${statusLabel}» به‌روزرسانی شد`,
        link: `/projects/${projectId}?tab=conversations&section=ideas&idea=${existing.id}`,
        clientLink: `/client/projects/${projectId}?tab=conversations&section=ideas&idea=${existing.id}`,
      });
    }

    revalidateRequestViews(projectId);
    return { ok: true };
  } catch {
    return { ok: false, error: "تغییر وضعیت انجام نشد." };
  }
}

export async function submitIdeaClientReply(
  projectId: string,
  ideaId: string,
  replyText: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    const user = await requireUser();
    await requireProjectAccess(projectId, user);

    const clean = replyText.trim().slice(0, 2000);
    if (clean.length < 2) {
      return { ok: false, error: "توضیح تکمیلی را بنویسید." };
    }

    const existing = await db.idea.findFirst({ where: { id: ideaId, projectId } });
    if (!existing) return { ok: false, error: "درخواست یافت نشد." };

    const snapshot = await getActorSnapshot(user.id, projectId);

    await db.idea.update({
      where: { id: ideaId },
      data: {
        clientReply: clean,
        status: existing.status === "NEEDS_INFO" ? "REVIEWING" : existing.status,
      },
    });

    await logActivity({
      projectId,
      type: "IDEA_UPDATED",
      title: `توضیح تکمیلی برای درخواست «${existing.title}» ارسال شد`,
      actorId: user.id,
      actorName: snapshot.name,
      actorJobTitle: snapshot.jobTitle,
      actorProjectRole: snapshot.projectRole,
      entityType: "IDEA",
      entityId: ideaId,
    });

    if (await isAutomationRuleEnabled(projectId, "CLIENT_REPLIED")) {
      await notifyProjectMembers({
        projectId,
        actorId: user.id,
        type: "CLIENT_REPLIED",
        title: `پاسخ جدید روی درخواست «${existing.title}»`,
        link: `/projects/${projectId}?tab=conversations&section=ideas&idea=${existing.id}`,
        clientLink: `/client/projects/${projectId}?tab=conversations&section=ideas&idea=${existing.id}`,
      });
      await recordAutomationTrigger(
        projectId,
        "CLIENT_REPLIED",
        `پاسخ ناظر روی درخواست «${existing.title}»`
      );
    }

    revalidateRequestViews(projectId);
    return { ok: true };
  } catch {
    return { ok: false, error: "ارسال توضیح انجام نشد." };
  }
}

export async function updateIdeaDetails(
  projectId: string,
  ideaId: string,
  input: { isChangeRequest: boolean; estimateNote: string; developerNote?: string }
): Promise<{ ok: boolean; error?: string }> {
  try {
    const user = await requireUser();
    await requireProjectOwner(projectId, user);

    await db.idea.updateMany({
      where: { id: ideaId, projectId },
      data: {
        isChangeRequest: input.isChangeRequest,
        estimateNote: input.estimateNote.trim().slice(0, 200),
        ...(input.developerNote !== undefined
          ? { developerNote: input.developerNote.trim().slice(0, 1500) }
          : {}),
      },
    });

    revalidateRequestViews(projectId);
    return { ok: true };
  } catch {
    return { ok: false, error: "ذخیره جزئیات انجام نشد." };
  }
}

/**
 * ویرایش درخواست (v1.6.7): سازنده تا ۵ دقیقه پس از ثبت و مدیر پروژه همیشه.
 * پس از تبدیل به وظیفه، متن اصلی حفظ می‌شود و تغییرات اجرایی از طریق وظیفه انجام می‌گیرد.
 */
export async function editIdea(
  projectId: string,
  ideaId: string,
  input: { title: string; body: string; requestType?: string }
): Promise<{ ok: boolean; error?: string }> {
  try {
    const user = await requireUser();
    const access = await requireProjectAccess(projectId, user);

    const existing = await db.idea.findFirst({ where: { id: ideaId, projectId } });
    if (!existing) return { ok: false, error: "درخواست یافت نشد." };

    const isPm = access.role === "PROJECT_MANAGER";
    const isCreator = existing.createdById === user.id;
    const withinWindow = isCreator && Date.now() - existing.createdAt.getTime() <= 5 * 60 * 1000;
    if (!isPm && !withinWindow) {
      return {
        ok: false,
        error: isCreator
          ? "مهلت ۵ دقیقه‌ای ویرایش درخواست پایان یافته است؛ ویرایش فقط توسط مدیر پروژه ممکن است."
          : "ویرایش درخواست فقط توسط مدیر پروژه یا ثبت‌کنندهٔ درخواست در ۵ دقیقهٔ اول امکان‌پذیر است.",
      };
    }

    const title = input.title.trim().slice(0, 250);
    const body = input.body.trim().slice(0, 4000);
    if (title.length < 3) return { ok: false, error: "عنوان درخواست را وارد کنید (حداقل ۳ نویسه)." };

    let requestType = existing.requestType;
    if (input.requestType) {
      const candidate = input.requestType.trim().toUpperCase();
      if (candidate === "QUESTION") {
        return { ok: false, error: "برای سؤال از گفت‌وگوی رسمی استفاده کنید." };
      }
      if (VALID_REQUEST_TYPES.includes(candidate as (typeof VALID_REQUEST_TYPES)[number])) {
        requestType = candidate;
      }
    }

    const snapshot = await getActorSnapshot(user.id, projectId);
    await db.idea.update({
      where: { id: ideaId },
      data: { title, body, requestType },
    });

    await logActivity({
      projectId,
      type: "IDEA_EDITED",
      title: `درخواست «${title}» ویرایش شد`,
      actorId: user.id,
      actorName: snapshot.name,
      actorJobTitle: snapshot.jobTitle,
      actorProjectRole: snapshot.projectRole,
      teamId: snapshot.teamId,
      entityType: "IDEA",
      entityId: ideaId,
      beforeJson: JSON.stringify({ title: existing.title, body: existing.body, requestType: existing.requestType }),
      afterJson: JSON.stringify({ title, body, requestType }),
    });

    revalidateRequestViews(projectId);
    return { ok: true };
  } catch {
    return { ok: false, error: "ویرایش درخواست انجام نشد." };
  }
}

/** تبدیل درخواست به وظیفه — فقط مدیر پروژه با انتخاب اجباری تیم مقصد (v1.6.7) */
export async function convertIdeaToTask(
  projectId: string,
  ideaId: string,
  options?: {
    title?: string;
    description?: string;
    type?: "FEATURE" | "BUG" | "TASK";
    priority?: "NORMAL" | "IMPORTANT" | "URGENT";
    targetTeamId?: string;
  }
): Promise<{ ok: boolean; error?: string; taskId?: string }> {
  try {
    const user = await requireUser();
    const access = await requireProjectAccess(projectId, user);
    // تبدیل درخواست به وظیفه فقط توسط مدیر پروژه (v1.6.7)
    if (access.role !== "PROJECT_MANAGER") {
      return { ok: false, error: "تبدیل درخواست به وظیفه فقط توسط مدیر پروژه امکان‌پذیر است." };
    }

    const idea = await db.idea.findFirst({ where: { id: ideaId, projectId } });
    if (!idea) return { ok: false, error: "درخواست یافت نشد." };
    if (idea.status === "CONVERTED" || idea.convertedTaskId) {
      // BDR-14: اگر قبلاً تبدیل شده، همان وظیفهٔ پیوندشده را برگردان تا کاربر به همان مورد برود.
      return {
        ok: false,
        error: "این درخواست قبلاً به وظیفه تبدیل شده است.",
        taskId: idea.convertedTaskId ?? undefined,
      };
    }

    // انتخاب تیم مقصد اجباری است
    const targetTeamId = (options?.targetTeamId || "").trim();
    if (!targetTeamId) {
      return { ok: false, error: "انتخاب تیم مقصد برای تبدیل درخواست اجباری است." };
    }
    const targetTeam = await db.projectTeam.findFirst({
      where: { id: targetTeamId, projectId, isActive: true },
      select: { id: true, name: true },
    });
    if (!targetTeam) return { ok: false, error: "تیم مقصد معتبر نیست." };

    const taskTitle =
      (options?.title || "").trim().length >= 2 ? options!.title!.trim() : idea.title;
    const baseDesc = (options?.description ?? idea.body).trim();
    const extraEstimate = idea.estimateNote ? `\n\nبرآورد زمانی: ${idea.estimateNote}` : "";

    const taskType =
      options?.type === "BUG" || options?.type === "FEATURE" || options?.type === "TASK"
        ? options.type
        : idea.requestType === "BUG"
          ? "BUG"
          : idea.requestType === "FEATURE"
            ? "FEATURE"
            : "TASK";

    const taskPriority =
      options?.priority === "URGENT" || options?.priority === "IMPORTANT"
        ? options.priority
        : "NORMAL";
    const snapshot = await getActorSnapshot(user.id, projectId);

    const createdTask = await db.$transaction(async (tx) => {
      // BDR-14: رزرو اتمیک — دو کلیک یا دو تب فقط یک وظیفهٔ پیوندشده می‌سازند.
      const claimed = await tx.idea.updateMany({
        where: { id: ideaId, convertedTaskId: null, status: { not: "CONVERTED" } },
        data: { status: "CONVERTED", targetTeamId: targetTeam.id },
      });
      if (claimed.count !== 1) {
        throw new Error("IDEA_ALREADY_CONVERTED");
      }
      const task = await tx.task.create({
        data: {
          projectId,
          title: taskTitle,
          description: `${baseDesc}${extraEstimate}`.trim(),
          status: "NOT_STARTED",
          owningTeamId: targetTeam.id,
          type: taskType,
          priority: taskPriority,
          requesterId: idea.createdById,
          createdByUserId: user.id,
        },
      });
      await tx.idea.update({
        where: { id: ideaId },
        data: { convertedTaskId: task.id },
      });
      return task;
    });

    await logActivity({
      projectId,
      teamId: targetTeam.id,
      type: "IDEA_CONVERTED",
      title: `درخواست «${idea.title}» به وظیفه در تیم «${targetTeam.name}» تبدیل شد`,
      actorId: user.id,
      actorName: snapshot.name,
      actorJobTitle: snapshot.jobTitle,
      actorProjectRole: snapshot.projectRole,
      entityType: "TASK",
      entityId: createdTask.id,
    });

    await notifyProjectMembers({
      projectId,
      actorId: user.id,
      type: "IDEA_UPDATED",
      title: `درخواست «${idea.title}» پذیرفته و به وظیفه پروژه تبدیل شد`,
      link: `/projects/${projectId}?tab=tasks&task=${createdTask.id}`,
      clientLink: `/client/projects/${projectId}?tab=tasks&task=${createdTask.id}`,
    });

    revalidateRequestViews(projectId);
    revalidatePath("/tasks");
    return { ok: true, taskId: createdTask.id };
  } catch (error) {
    if (error instanceof Error && error.message === "IDEA_ALREADY_CONVERTED") {
      return {
        ok: false,
        error: "این درخواست همین حالا توسط شما یا همکارتان به وظیفه تبدیل شد؛ وظیفهٔ پیوندشده را باز کنید.",
      };
    }
    return { ok: false, error: "تبدیل درخواست به وظیفه انجام نشد." };
  }
}
