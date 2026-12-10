"use server";

/**
 * پیوست‌های امن پروژه — v1.6.9
 * بارگذاری، حذف نرم، فهرست و دانلود فایل با بررسی دسترسی سمت سرور.
 * BDR-169-04: دانلود فایل وظیفه علاوه بر عضویت، در محدودهٔ دید تیمی کاربر هم بررسی می‌شود.
 */

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { requireProjectAccess } from "@/lib/access";
import { fileLimits } from "@/lib/settings";
import {
  isAttachmentsAvailable,
  storeFile,
  deleteStoredFile,
  validateFile,
  isImageMime,
} from "@/lib/attachments";
import { can } from "@/lib/project-roles";
import { resolveTeamScope, taskInViewScope } from "@/lib/team-scope";

export type UploadTarget =
  | { kind: "chatMessage"; chatMessageId: string }
  | { kind: "task"; taskId: string }
  | { kind: "idea"; ideaId: string }
  | { kind: "document"; documentId: string }
  | { kind: "avatar" };

export type UploadResult = {
  ok: boolean;
  error?: string;
  file?: { id: string; originalName: string; sizeBytes: number; mimeType: string };
};

/**
 * بارگذاری امن پیوست — v1.5 (بخش ۲۹ و ۴۹ سند).
 * حجم/فرمت واقعی بررسی می‌شود؛ ذخیره در فضای خصوصی؛ نتیجهٔ موفق فقط پس از ثبت Metadata.
 */
export async function uploadAttachment(
  target: UploadTarget,
  file: File
): Promise<UploadResult> {
  let storedKey: string | null = null;
  let createdFileId: string | null = null;
  try {
    const user = await requireUser();
    if (!isAttachmentsAvailable()) {
      return {
        ok: false,
        error: "فضای ذخیره‌سازی پیوست در دسترس نیست؛ با مدیر سامانه هماهنگ کنید.",
      };
    }
    if (!file || typeof file.arrayBuffer !== "function") {
      return { ok: false, error: "فایلی انتخاب نشده است." };
    }

    const limits = await fileLimits();
    const originalName = (file.name || "file").slice(0, 200);
    const ext = (originalName.split(".").pop() || "").toLowerCase();
    const maxMb = ["zip", "rar"].includes(ext) ? limits.maxArchiveMb : limits.maxFileMb;
    if (!Number.isFinite(file.size) || file.size <= 0) {
      return { ok: false, error: "فایل خالی یا نامعتبر است." };
    }
    if (file.size > maxMb * 1024 * 1024) {
      return { ok: false, error: `حجم فایل بیش از ${maxMb} مگابایت مجاز نیست.` };
    }

    // Reject oversized requests before allocating the entire file in memory.
    const buffer = Buffer.from(await file.arrayBuffer());
    if (buffer.length === 0 || buffer.length > maxMb * 1024 * 1024 || buffer.length !== file.size) {
      return { ok: false, error: "اندازهٔ محتوای فایل با مشخصات فایل سازگار نیست." };
    }

    const validation = validateFile(originalName, file.type || "", buffer);
    if (!validation.ok) return { ok: false, error: (validation as { error: string }).error };
    if (target.kind === "avatar" && !isImageMime(validation.mimeType)) {
      return { ok: false, error: "برای تصویر پروفایل فقط فایل تصویری مجاز است." };
    }

    // اعتبارسنجی دسترسی به مقصد پیش از ذخیره
    let projectId: string | undefined;
    if (target.kind === "chatMessage") {
      const msg = await db.chatMessage.findUnique({
        where: { id: target.chatMessageId },
        select: { chatRoomId: true, senderId: true, deletedAt: true },
      });
      if (!msg) return { ok: false, error: "پیام یافت نشد." };
      if (msg.senderId !== user.id || msg.deletedAt) {
        return { ok: false, error: "فایل فقط به پیام جدید خودتان وصل می‌شود." };
      }
      const room = await db.chatRoom.findUnique({
        where: { id: msg.chatRoomId },
        select: { type: true, projectId: true },
      });
      if (!room) return { ok: false, error: "گفت‌وگو یافت نشد." };
      if (room.type === "DIRECT") {
        const part = await db.chatParticipant.findUnique({
          where: { chatRoomId_userId: { chatRoomId: msg.chatRoomId, userId: user.id } },
          select: { id: true },
        });
        if (!part) return { ok: false, error: "دسترسی به این گفت‌وگو ندارید." };
      } else {
        return { ok: false, error: "ارسال فایل به چت گروهی پروژه در دسترس نیست." };
      }
    } else if (target.kind === "task") {
      const task = await db.task.findUnique({
        where: { id: target.taskId },
        select: { projectId: true, isPrivate: true },
      });
      if (!task) return { ok: false, error: "کار یافت نشد." };
      const access = await requireProjectAccess(task.projectId, user);
      if (!access.can("sendFiles")) {
        return { ok: false, error: "دسترسی ارسال فایل به این وظیفه را ندارید." };
      }
      if (task.isPrivate && !access.can("viewPrivate")) {
        return { ok: false, error: "به پیوست‌های این وظیفه دسترسی ندارید." };
      }
      projectId = task.projectId;
    } else if (target.kind === "idea") {
      const idea = await db.idea.findUnique({
        where: { id: target.ideaId },
        select: { projectId: true },
      });
      if (!idea) return { ok: false, error: "درخواست یافت نشد." };
      const access = await requireProjectAccess(idea.projectId, user);
      if (!access.can("createRequests")) {
        return { ok: false, error: "دسترسی لازم را ندارید." };
      }
      projectId = idea.projectId;
    } else if (target.kind === "document") {
      const doc = await db.document.findUnique({
        where: { id: target.documentId },
        select: { projectId: true, isPublished: true },
      });
      if (!doc) return { ok: false, error: "سند یافت نشد." };
      const access = await requireProjectAccess(doc.projectId, user);
      if (!access.can("managePrd")) {
        return { ok: false, error: "دسترسی لازم را ندارید." };
      }
      if (!doc.isPublished && !access.can("viewPrivate")) {
        return { ok: false, error: "به پیش‌نویس این سند دسترسی ندارید." };
      }
      projectId = doc.projectId;
    }

    const stored = storeFile(buffer);
    if (!stored) {
      return { ok: false, error: "ذخیرهٔ فایل انجام نشد." };
    }
    storedKey = stored.storageKey;

    const record = await db.fileAttachment.create({
      data: {
        uploadedById: user.id,
        storageKey: stored.storageKey,
        originalName,
        mimeType: validation.mimeType,
        extension: validation.extension,
        sizeBytes: stored.sizeBytes,
        checksum: stored.checksum,
        ...(target.kind === "chatMessage" ? { chatMessageId: target.chatMessageId } : {}),
        ...(target.kind === "task" ? { taskId: target.taskId } : {}),
        ...(target.kind === "idea" ? { ideaId: target.ideaId } : {}),
        ...(target.kind === "document" ? { documentId: target.documentId } : {}),
        // Keep the unique avatar slot free until the old file is detached.
        ...(target.kind === "avatar" ? {} : {}),
      },
      select: { id: true, originalName: true, sizeBytes: true, mimeType: true },
    });
    createdFileId = record.id;

    // آواتار: کلید ذخیره در پروفایل کاربر ثبت می‌شود
    if (target.kind === "avatar") {
      await db.$transaction(async (tx) => {
        await tx.fileAttachment.updateMany({
          where: { userId: user.id, deletedAt: null },
          data: { deletedAt: new Date(), userId: null },
        });
        await tx.fileAttachment.update({
          where: { id: record.id },
          data: { userId: user.id },
        });
      });
      revalidatePath("/profile");
      revalidatePath("/people");
    }

    if (projectId) {
      revalidatePath(`/projects/${projectId}`);
    }
    revalidatePath("/messages");

    return { ok: true, file: record };
  } catch (err) {
    if (createdFileId) {
      await db.fileAttachment
        .updateMany({
          where: { id: createdFileId, deletedAt: null },
          data: { deletedAt: new Date(), userId: null },
        })
        .catch(() => undefined);
    }
    if (storedKey) deleteStoredFile(storedKey);
    console.error("[upload]", err);
    return { ok: false, error: "بارگذاری فایل انجام نشد." };
  }
}

/** حذف نرم پیوست — مالک فایل یا مدیر مجاز همان پروژه. */
export async function deleteAttachment(fileId: string): Promise<{ ok: boolean; error?: string }> {
  const user = await requireUser();
  const file = await db.fileAttachment.findUnique({
    where: { id: fileId },
    include: {
      documentVersions: {
        select: { document: { select: { projectId: true, isPublished: true } } },
        take: 1,
      },
    },
  });
  if (!file || file.deletedAt) return { ok: false, error: "فایل یافت نشد." };

  // آواتار فقط توسط صاحب همان حساب قابل حذف است؛ مدیر سامانه حق حذف از راه دور ندارد.
  if (file.userId) {
    if (file.userId !== user.id || file.uploadedById !== user.id) {
      return { ok: false, error: "دسترسی حذف این تصویر را ندارید." };
    }
    await db.fileAttachment.update({
      where: { id: fileId },
      data: { deletedAt: new Date(), userId: null },
    });
    revalidatePath("/profile");
    revalidatePath("/people");
    return { ok: true };
  }

  // پیوست گفت‌وگوی مستقیم: فقط بارگذارِ حاضر در همان گفت‌وگو.
  if (file.chatMessageId) {
    const message = await db.chatMessage.findUnique({
      where: { id: file.chatMessageId },
      select: { chatRoomId: true, senderId: true },
    });
    if (!message || message.senderId !== user.id || file.uploadedById !== user.id) {
      return { ok: false, error: "دسترسی حذف این پیوست را ندارید." };
    }
    const participant = await db.chatParticipant.findUnique({
      where: { chatRoomId_userId: { chatRoomId: message.chatRoomId, userId: user.id } },
      select: { id: true },
    });
    if (!participant) return { ok: false, error: "دسترسی به این گفت‌وگو ندارید." };
    await db.fileAttachment.update({ where: { id: fileId }, data: { deletedAt: new Date() } });
    revalidatePath("/messages");
    return { ok: true };
  }

  let projectId: string | null = null;
  let privateTask = false;
  let unpublishedDocument = false;
  if (file.taskId) {
    const task = await db.task.findUnique({
      where: { id: file.taskId },
      select: { projectId: true, isPrivate: true },
    });
    projectId = task?.projectId ?? null;
    privateTask = Boolean(task?.isPrivate);
  } else if (file.ideaId) {
    const idea = await db.idea.findUnique({
      where: { id: file.ideaId },
      select: { projectId: true },
    });
    projectId = idea?.projectId ?? null;
  } else if (file.documentId) {
    const document = await db.document.findUnique({
      where: { id: file.documentId },
      select: { projectId: true, isPublished: true },
    });
    projectId = document?.projectId ?? null;
    unpublishedDocument = document ? !document.isPublished : false;
  } else if (file.documentVersions[0]?.document) {
    projectId = file.documentVersions[0].document.projectId;
    unpublishedDocument = !file.documentVersions[0].document.isPublished;
  }
  if (!projectId) return { ok: false, error: "دسترسی حذف این فایل را ندارید." };

  const access = await requireProjectAccess(projectId, user);
  if (privateTask && !access.can("viewPrivate")) {
    return { ok: false, error: "دسترسی حذف این فایل را ندارید." };
  }
  if (unpublishedDocument && !access.can("viewPrivate") && !access.can("managePrd")) {
    return { ok: false, error: "دسترسی حذف این فایل را ندارید." };
  }
  const isProjectManager = access.role === "PROJECT_MANAGER" || access.role === "OBSERVER";
  if (file.uploadedById !== user.id && !isProjectManager) {
    return { ok: false, error: "فقط بارگذار یا مدیر مجاز همان پروژه می‌تواند فایل را حذف کند." };
  }

  await db.fileAttachment.update({ where: { id: fileId }, data: { deletedAt: new Date() } });
  revalidatePath(`/projects/${projectId}`);
  return { ok: true };
}

export type ProjectFileView = {
  id: string;
  originalName: string;
  mimeType: string;
  extension: string;
  sizeBytes: number;
  createdAt: string;
  uploadedByName: string;
  kind: string;
  link: string;
};

/** فهرست فایل‌های پروژه — صفحهٔ «فایل‌ها» (بخش ۳۳ سند). */
export async function listProjectFiles(projectId: string): Promise<ProjectFileView[] | null> {
  const user = await requireUser();
  const access = await requireProjectAccess(projectId, user);

  const files = await db.fileAttachment.findMany({
    where: {
      deletedAt: null,
      OR: [
        { task: { projectId } },
        { idea: { projectId } },
        { document: { projectId } },
        { documentVersions: { some: { document: { projectId } } } },
      ],
    },
    include: {
      uploadedBy: { select: { name: true, displayName: true } },
      task: { select: { isPrivate: true } },
      document: { select: { id: true, isPublished: true } },
      documentVersions: {
        select: { document: { select: { id: true, isPublished: true } } },
        take: 1,
      },
    },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  const projectPath = access.can("manageContent")
    ? `/projects/${projectId}`
    : `/client/projects/${projectId}`;

  const visibleFiles = files.filter((file) => {
    if (file.task?.isPrivate && !access.can("viewPrivate")) return false;
    const doc = file.document ?? file.documentVersions[0]?.document ?? null;
    if (
      doc &&
      !doc.isPublished &&
      !access.can("viewPrivate") &&
      !access.can("managePrd")
    ) {
      return false;
    }
    return true;
  });

  return visibleFiles.map((f) => {
    const docId = f.documentId ?? f.documentVersions[0]?.document.id ?? null;
    let kind = "پروژه";
    let link = projectPath;
    if (f.taskId) {
      kind = "کار";
      link = `${projectPath}?tab=tasks`;
    } else if (f.ideaId) {
      kind = "درخواست";
      link = `${projectPath}?tab=conversations&section=ideas`;
    } else if (docId) {
      kind = "سند";
      link = `${projectPath}?tab=documents&doc=${docId}`;
    }
    return {
      id: f.id,
      originalName: f.originalName,
      mimeType: f.mimeType,
      extension: f.extension,
      sizeBytes: f.sizeBytes,
      createdAt: f.createdAt.toISOString(),
      uploadedByName: f.uploadedBy ? f.uploadedBy.displayName || f.uploadedBy.name : "—",
      kind,
      link,
    };
  });
}

/** بررسی دسترسی دانلود فایل (برای Route امن دانلود). */
export async function canDownloadFile(
  fileId: string,
  userId: string
): Promise<{
  ok: boolean;
  isAvatar?: boolean;
  file?: { storageKey: string; originalName: string; mimeType: string };
}> {
  const activeUser = await db.user.findUnique({
    where: { id: userId },
    select: { accountStatus: true },
  });
  if (!activeUser || activeUser.accountStatus !== "ACTIVE") return { ok: false };

  const file = await db.fileAttachment.findUnique({
    where: { id: fileId },
    include: {
      documentVersions: {
        select: { document: { select: { projectId: true, isPublished: true } } },
        take: 1,
      },
    },
  });
  if (!file || file.deletedAt) return { ok: false };

  // آواتار: هر کاربر فعال سازمان می‌تواند ببیند
  if (file.userId) {
    return {
      ok: true,
      isAvatar: true,
      file: { storageKey: file.storageKey, originalName: file.originalName, mimeType: file.mimeType },
    };
  }

  // پیام خصوصی فقط برای دو شرکت‌کننده در دسترس است. چت گروهی قدیمی غیرفعال است.
  if (file.chatMessageId) {
    const msg = await db.chatMessage.findUnique({
      where: { id: file.chatMessageId },
      select: { chatRoomId: true },
    });
    if (!msg) return { ok: false };
    const room = await db.chatRoom.findUnique({
      where: { id: msg.chatRoomId },
      select: { type: true, projectId: true },
    });
    if (!room) return { ok: false };
    if (room.type !== "DIRECT" || room.projectId) return { ok: false };
    const part = await db.chatParticipant.findUnique({
      where: { chatRoomId_userId: { chatRoomId: msg.chatRoomId, userId } },
      select: { id: true },
    });
    if (!part) return { ok: false };
    return {
      ok: true,
      file: { storageKey: file.storageKey, originalName: file.originalName, mimeType: file.mimeType },
    };
  }

  // فایل‌های متصل به موجودیت‌های پروژه: عضویت فعال و نقش معتبر لازم است (غیرعضو حتی ادمین => ۴۰۴)
  let projectId: string | null = null;
  let taskIsPrivate = false;
  let taskOwningTeamId: string | null = null;
  let documentIsPublished = true;
  if (file.taskId) {
    const t = await db.task.findUnique({
      where: { id: file.taskId },
      select: { projectId: true, isPrivate: true, owningTeamId: true },
    });
    projectId = t?.projectId ?? null;
    taskIsPrivate = Boolean(t?.isPrivate);
    taskOwningTeamId = t?.owningTeamId ?? null;
  } else if (file.ideaId) {
    const i = await db.idea.findUnique({ where: { id: file.ideaId }, select: { projectId: true } });
    projectId = i?.projectId ?? null;
  } else if (file.documentId) {
    const d = await db.document.findUnique({
      where: { id: file.documentId },
      select: { projectId: true, isPublished: true },
    });
    projectId = d?.projectId ?? null;
    documentIsPublished = Boolean(d?.isPublished);
  } else if (file.documentVersions[0]?.document) {
    projectId = file.documentVersions[0].document.projectId;
    documentIsPublished = Boolean(file.documentVersions[0].document.isPublished);
  }
  if (!projectId) return { ok: false };

  const member = await db.projectMember.findFirst({
    where: { projectId, userId, isActive: true },
    select: { id: true, role: true },
  });
  if (!member) return { ok: false };
  if (!can(member.role, "viewProject")) return { ok: false };
  if (taskIsPrivate && !can(member.role, "viewPrivate")) return { ok: false };

  // BDR-169-04 (v1.6.9): دانلود فایل وظیفه علاوه بر عضویت، باید در محدودهٔ دید
  // تیمی کاربر هم باشد؛ فایل وظیفهٔ تیم دیگر حتی با URL مستقیم رد می‌شود.
  if (file.taskId) {
    const scope = await resolveTeamScope(userId, projectId);
    if (
      !taskInViewScope(
        scope,
        { owningTeamId: taskOwningTeamId, isPrivate: taskIsPrivate },
        can(member.role, "viewPrivate")
      )
    ) {
      return { ok: false };
    }
  }

  if (
    !documentIsPublished &&
    !can(member.role, "viewPrivate") &&
    !can(member.role, "managePrd")
  ) {
    return { ok: false };
  }

  return {
    ok: true,
    isAvatar: false,
    file: { storageKey: file.storageKey, originalName: file.originalName, mimeType: file.mimeType },
  };
}

/** ارسال فایل در گفت‌وگو: پیام نشانه‌دار + پیوست متصل (v1.5). */
export async function uploadChatFile(roomId: string, file: File): Promise<UploadResult> {
  const user = await requireUser();
  if (!file || typeof file.arrayBuffer !== "function") {
    return { ok: false, error: "فایلی انتخاب نشده است." };
  }
  if (!isAttachmentsAvailable()) {
    return {
      ok: false,
      error: "فضای ذخیره‌سازی پیوست در دسترس نیست؛ با مدیر سامانه هماهنگ کنید.",
    };
  }

  // Verify destination and membership before consuming the upload body.
  const room = await db.chatRoom.findFirst({
    where: {
      id: roomId,
      type: "DIRECT",
      projectId: null,
      participants: { some: { userId: user.id } },
    },
    select: { id: true },
  });
  if (!room) return { ok: false, error: "دسترسی به این گفت‌وگو ندارید." };

  const limits = await fileLimits();
  const name = (file.name || "فایل").slice(0, 120);
  const ext = (name.split(".").pop() || "").toLowerCase();
  const maxMb = ["zip", "rar"].includes(ext) ? limits.maxArchiveMb : limits.maxFileMb;
  if (!Number.isFinite(file.size) || file.size <= 0) {
    return { ok: false, error: "فایل خالی یا نامعتبر است." };
  }
  if (file.size > maxMb * 1024 * 1024) {
    return { ok: false, error: `حجم فایل بیش از ${maxMb} مگابایت مجاز نیست.` };
  }
  const buffer = Buffer.from(await file.arrayBuffer());
  if (buffer.length === 0 || buffer.length > maxMb * 1024 * 1024 || buffer.length !== file.size) {
    return { ok: false, error: "اندازهٔ محتوای فایل با مشخصات فایل سازگار نیست." };
  }
  const validation = validateFile(name, file.type || "", buffer);
  if (!validation.ok) {
    return { ok: false, error: (validation as { error: string }).error };
  }

  const { sendChatMessage } = await import("@/lib/actions/chat");
  const sent = await sendChatMessage(roomId, `📎 ${name}`);
  if (!sent.ok || !sent.messageId) {
    return { ok: false, error: sent.error ?? "ارسال پیام فایل انجام نشد." };
  }

  const result = await uploadAttachment(
    { kind: "chatMessage", chatMessageId: sent.messageId },
    file
  );
  if (!result.ok) {
    const { deleteChatMessage } = await import("@/lib/actions/chat");
    await deleteChatMessage(sent.messageId);
  }
  return result;
}

/** فهرست پیوست‌های یک کار. */
export async function listTaskFiles(
  taskId: string
): Promise<{ id: string; originalName: string; mimeType: string; sizeBytes: number }[] | null> {
  const user = await requireUser();
  const task = await db.task.findUnique({
    where: { id: taskId },
    select: { projectId: true, isPrivate: true },
  });
  if (!task) return null;
  const access = await requireProjectAccess(task.projectId, user);
  if (task.isPrivate && !access.can("viewPrivate")) return [];
  const files = await db.fileAttachment.findMany({
    where: { taskId, deletedAt: null },
    orderBy: { createdAt: "desc" },
    select: { id: true, originalName: true, mimeType: true, sizeBytes: true },
  });
  return files;
}
