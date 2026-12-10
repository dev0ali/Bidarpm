"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { requireProjectAccess, requireProjectOwner } from "@/lib/access";
import { getActorSnapshot, logActivity, notifyProjectMembers } from "@/lib/notify";
import { isAutomationRuleEnabled, recordAutomationTrigger } from "@/lib/automation-engine";
import { normalizeProjectRole } from "@/lib/project-roles";
import { isoToDate } from "@/lib/format";
import type { ActionState } from "@/lib/actions/auth";

async function assertMember(projectId: string) {
  const user = await requireUser();
  const access = await requireProjectAccess(projectId, user);
  return { user, role: access.role, access };
}

export async function createConversation(
  projectId: string,
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const { user, role, access } = await assertMember(projectId);
  const title = String(formData.get("title") || "").trim();
  const body = String(formData.get("body") || "").trim();
  const type = String(formData.get("type") || "QUESTION");
  const approvalReason = String(formData.get("approvalReason") || "").trim();
  const approvalDecisionNeeded = String(formData.get("approvalDecisionNeeded") || "").trim();
  const dueDateRaw = String(formData.get("dueDate") || "").trim();
  const rawTaskId = String(formData.get("taskId") || "").trim();

  if (title.length < 3) return { ok: false, error: "عنوان موضوع را وارد کنید." };
  if (body.length < 3) return { ok: false, error: "توضیح موضوع را بنویسید." };
  if (!["QUESTION", "NEED_OPINION", "NEED_APPROVAL"].includes(type)) {
    return { ok: false, error: "نوع موضوع معتبر نیست." };
  }

  let composedBody = body;
  if (type === "NEED_APPROVAL") {
    const sections = [`مورد نیاز به تأیید:\n${body}`];
    if (approvalReason) sections.push(`چرا تأیید لازم است؟\n${approvalReason}`);
    if (approvalDecisionNeeded) sections.push(`تصمیم مورد نیاز ناظر / مدیر:\n${approvalDecisionNeeded}`);
    composedBody = sections.join("\n\n");
  }

  let validTaskId: string | null = null;
  if (rawTaskId && rawTaskId !== "NONE") {
    const linkedTask = await db.task.findFirst({
      where: {
        id: rawTaskId,
        projectId,
        ...(!access.can("viewPrivate") ? { isPrivate: false } : {}),
      },
      select: { id: true },
    });
    if (linkedTask) validTaskId = linkedTask.id;
  }

  const dueDate = isoToDate(dueDateRaw);
  const isObserver = normalizeProjectRole(role) === "OBSERVER";
  const status = isObserver ? "OPEN" : "WAITING_CLIENT";
  const snapshot = await getActorSnapshot(user.id, projectId);

  const conversation = await db.conversation.create({
    data: {
      projectId,
      title,
      body: composedBody,
      type,
      status,
      dueDate,
      taskId: validTaskId,
      createdById: user.id,
      messages: { create: { authorId: user.id, body: composedBody } },
    },
  });

  await logActivity({
    projectId,
    type: "CONVERSATION_CREATED",
    title:
      type === "NEED_APPROVAL"
        ? `درخواست تأیید «${title}» ثبت شد`
        : `موضوع «${title}» ثبت شد`,
    actorId: user.id,
    actorName: snapshot.name,
    actorJobTitle: snapshot.jobTitle,
    actorProjectRole: snapshot.projectRole,
    entityType: "CONVERSATION",
    entityId: conversation.id,
  });
  await notifyProjectMembers({
    projectId,
    actorId: user.id,
    type: type === "NEED_APPROVAL" ? "APPROVAL_REQUESTED" : "CONVERSATION_CREATED",
    title: isObserver
      ? `پیام جدید از ناظر: ${title}`
      : type === "NEED_APPROVAL"
        ? `درخواست تأیید: ${title}`
        : `سؤال جدید: ${title}`,
    body: composedBody,
    link: `/projects/${projectId}?tab=conversations&c=${conversation.id}`,
    clientLink: `/client/projects/${projectId}?tab=conversations&c=${conversation.id}`,
  });

  revalidatePath(`/projects/${projectId}`);
  revalidatePath(`/client/projects/${projectId}`);
  revalidatePath("/dashboard");
  revalidatePath("/");
  revalidatePath("/requests");
  revalidatePath("/client");
  return { ok: true, success: "موضوع ثبت شد." };
}

export async function replyMessage(
  projectId: string,
  conversationId: string,
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const { user, role } = await assertMember(projectId);
  const body = String(formData.get("body") || "").trim();
  if (body.length < 2) return { ok: false, error: "متن پیام را بنویسید." };

  const conversation = await db.conversation.findFirst({
    where: { id: conversationId, projectId },
  });
  if (!conversation) return { ok: false, error: "موضوع یافت نشد." };
  if (conversation.status === "CLOSED") {
    return { ok: false, error: "این موضوع بسته شده است." };
  }

  const isViewerSide = normalizeProjectRole(role) === "OBSERVER";
  const nextStatus = isViewerSide ? "OPEN" : "WAITING_CLIENT";
  const snapshot = await getActorSnapshot(user.id, projectId);

  await db.$transaction([
    db.message.create({ data: { conversationId, authorId: user.id, body } }),
    db.conversation.update({
      where: { id: conversationId },
      data: { status: nextStatus },
    }),
  ]);

  await logActivity({
    projectId,
    type: "MESSAGE_SENT",
    title: `پاسخ جدید در «${conversation.title}»`,
    actorId: user.id,
    actorName: snapshot.name,
    actorJobTitle: snapshot.jobTitle,
    actorProjectRole: snapshot.projectRole,
    entityType: "CONVERSATION",
    entityId: conversationId,
  });

  const shouldNotify =
    !isViewerSide || (await isAutomationRuleEnabled(projectId, "CLIENT_REPLIED"));
  if (shouldNotify) {
    await notifyProjectMembers({
      projectId,
      actorId: user.id,
      type: isViewerSide ? "CLIENT_REPLIED" : "MESSAGE_SENT",
      title: `پاسخ جدید در «${conversation.title}»`,
      link: `/projects/${projectId}?tab=conversations&c=${conversationId}`,
      clientLink: `/client/projects/${projectId}?tab=conversations&c=${conversationId}`,
    });
    if (isViewerSide) {
      await recordAutomationTrigger(
        projectId,
        "CLIENT_REPLIED",
        `پاسخ در گفت‌وگوی «${conversation.title}»`
      );
    }
  }

  revalidatePath(`/projects/${projectId}`);
  revalidatePath(`/client/projects/${projectId}`);
  revalidatePath("/dashboard");
  revalidatePath("/");
  revalidatePath("/requests");
  revalidatePath("/client");
  return { ok: true, success: "پاسخ ارسال شد." };
}

const APPROVAL_LABELS: Record<string, string> = {
  APPROVED: "تأیید می‌کنم",
  NEEDS_CHANGES: "نیاز به اصلاح دارد",
  HAS_QUESTION: "سؤال دارم",
};

export async function submitApprovalDecision(
  projectId: string,
  conversationId: string,
  decision: "APPROVED" | "NEEDS_CHANGES" | "HAS_QUESTION",
  note?: string
): Promise<ActionState> {
  const { user } = await assertMember(projectId);
  if (!APPROVAL_LABELS[decision]) {
    return { ok: false, error: "گزینهٔ تصمیم معتبر نیست." };
  }

  const conversation = await db.conversation.findFirst({
    where: { id: conversationId, projectId },
  });
  if (!conversation) return { ok: false, error: "موضوع یافت نشد." };
  if (conversation.status === "CLOSED") {
    return { ok: false, error: "این موضوع بسته شده است." };
  }

  const cleanNote = (note || "").trim();
  const label = APPROVAL_LABELS[decision];
  const msgBody = cleanNote ? `تصمیم: ${label}\n\nتوضیح: ${cleanNote}` : `تصمیم: ${label}`;
  const nextStatus = decision === "APPROVED" ? "ANSWERED" : "OPEN";
  const snapshot = await getActorSnapshot(user.id, projectId);

  await db.$transaction([
    db.message.create({
      data: { conversationId, authorId: user.id, body: msgBody },
    }),
    db.conversation.update({
      where: { id: conversationId },
      data: {
        decision,
        decisionByName: snapshot.name,
        decidedAt: new Date(),
        status: nextStatus,
      },
    }),
  ]);

  await logActivity({
    projectId,
    type: "APPROVAL_DECIDED",
    title: `نتیجهٔ بررسی «${conversation.title}»: ${label}`,
    actorId: user.id,
    actorName: snapshot.name,
    actorJobTitle: snapshot.jobTitle,
    actorProjectRole: snapshot.projectRole,
    entityType: "CONVERSATION",
    entityId: conversationId,
    reason: cleanNote,
  });

  await notifyProjectMembers({
    projectId,
    actorId: user.id,
    type: "APPROVAL_DECIDED",
    title: `${snapshot.name} برای «${conversation.title}» گزینهٔ «${label}» را ثبت کرد`,
    body: cleanNote,
    link: `/projects/${projectId}?tab=conversations&c=${conversationId}`,
    clientLink: `/client/projects/${projectId}?tab=conversations&c=${conversationId}`,
  });
  await recordAutomationTrigger(
    projectId,
    "CLIENT_REPLIED",
    `ثبت تصمیم «${label}» در «${conversation.title}»`
  );

  revalidatePath(`/projects/${projectId}`);
  revalidatePath(`/client/projects/${projectId}`);
  revalidatePath("/dashboard");
  revalidatePath("/");
  revalidatePath("/requests");
  revalidatePath("/client");
  return { ok: true, success: `پاسخ «${label}» ثبت شد.` };
}

export async function closeConversation(
  projectId: string,
  conversationId: string
): Promise<void> {
  const user = await requireUser();
  await requireProjectOwner(projectId, user);
  await db.conversation.updateMany({
    where: { id: conversationId, projectId },
    data: { status: "CLOSED" },
  });
  revalidatePath(`/projects/${projectId}`);
  revalidatePath(`/client/projects/${projectId}`);
  revalidatePath("/dashboard");
  revalidatePath("/");
  revalidatePath("/client");
}

export async function reopenConversation(
  projectId: string,
  conversationId: string
): Promise<void> {
  const user = await requireUser();
  await requireProjectOwner(projectId, user);
  await db.conversation.updateMany({
    where: { id: conversationId, projectId },
    data: { status: "OPEN" },
  });
  revalidatePath(`/projects/${projectId}`);
  revalidatePath(`/client/projects/${projectId}`);
  revalidatePath("/dashboard");
  revalidatePath("/");
  revalidatePath("/client");
}
