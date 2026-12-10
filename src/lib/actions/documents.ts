"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { requireProjectAccess } from "@/lib/access";
import { logActivity, notifyProjectMembers } from "@/lib/notify";
import { fileLimits } from "@/lib/settings";
import {
  deleteStoredFile,
  isAttachmentsAvailable,
  storeFile,
  validateFile,
} from "@/lib/attachments";
import { isValidVersionNumber, suggestNextVersion } from "@/lib/workflow-helpers";
import type { DocumentCategoryKey } from "@/lib/constants";

function normalizeDocumentCategory(raw: string | null | undefined): DocumentCategoryKey {
  switch ((raw ?? "").toUpperCase()) {
    case "TECHNICAL":
    case "CODE_STRUCTURE":
      return "TECHNICAL";
    case "PRODUCT":
    case "BLUEPRINT":
      return "PRODUCT";
    case "PRD":
    default:
      return "PRD";
  }
}

function revalidateDocViews(projectId: string) {
  revalidatePath(`/projects/${projectId}`);
  revalidatePath(`/client/projects/${projectId}`);
  revalidatePath("/reports");
}

async function assertDocEditor(projectId: string) {
  const user = await requireUser();
  const access = await requireProjectAccess(projectId, user);
  if (!access.can("managePrd") && !access.can("uploadDocuments")) {
    throw new Error("FORBIDDEN");
  }
  const project = await db.project.findUnique({
    where: { id: projectId },
    select: { status: true, suspensionReason: true },
  });
  if (project?.status === "PAUSED") {
    throw new Error(
      `PAUSED:${project.suspensionReason || "این پروژه متوقف موقت است."}`
    );
  }
  return { user, access };
}

function handleActionError(err: unknown, fallback: string) {
  if (err instanceof Error) {
    if (err.message === "FORBIDDEN") {
      return { ok: false, message: "دسترسی ثبت یا ویرایش اسناد را ندارید." };
    }
    if (err.message.startsWith("PAUSED:")) {
      return { ok: false, message: err.message.slice(7) };
    }
  }
  return { ok: false, message: fallback };
}

type PreparedFile = {
  storageKey: string;
  originalName: string;
  mimeType: string;
  extension: string;
  sizeBytes: number;
  checksum: string;
};

async function prepareUploadedDocFile(
  fileEntry: FormDataEntryValue | null
): Promise<{ ok: true; file: PreparedFile | null } | { ok: false; message: string }> {
  if (!fileEntry || !(fileEntry instanceof File) || fileEntry.size === 0) {
    return { ok: true, file: null };
  }
  if (!isAttachmentsAvailable()) {
    return {
      ok: false,
      message: "فضای ذخیره‌سازی پیوست در دسترس نیست؛ با مدیر سامانه هماهنگ کنید.",
    };
  }
  const limits = await fileLimits();
  const buffer = Buffer.from(await fileEntry.arrayBuffer());
  const originalName = (fileEntry.name || "document").slice(0, 200);
  const validation = validateFile(originalName, fileEntry.type || "", buffer);
  if (!validation.ok) {
    return { ok: false, message: (validation as { error: string }).error };
  }
  const isArchive = ["zip", "rar"].includes(validation.extension);
  const maxMb = isArchive ? limits.maxArchiveMb : limits.maxFileMb;
  if (buffer.length > maxMb * 1024 * 1024) {
    return { ok: false, message: `حجم فایل بیش از ${maxMb} مگابایت مجاز نیست.` };
  }

  const stored = storeFile(buffer);
  if (!stored) {
    return { ok: false, message: "ذخیرهٔ فایل روی سرور انجام نشد." };
  }
  return {
    ok: true,
    file: {
      storageKey: stored.storageKey,
      originalName,
      mimeType: validation.mimeType,
      extension: validation.extension,
      sizeBytes: stored.sizeBytes,
      checksum: stored.checksum,
    },
  };
}

function nextUnusedVersion(
  baseVersion: string,
  existingVersions: { versionNumber: string }[]
): string {
  const taken = new Set(existingVersions.map((v) => v.versionNumber.trim()));
  let candidate = suggestNextVersion(baseVersion);
  let guard = 0;
  while (taken.has(candidate) && guard < 50) {
    candidate = suggestNextVersion(candidate);
    guard += 1;
  }
  return candidate;
}

/** بارگذاری یا ایجاد سند جدید در کتابخانه اسناد پروژه (بدون محدودیت ۱ سند در هر دسته). */
export async function createDocument(
  projectId: string,
  formData: FormData
): Promise<{ ok: boolean; message: string; id?: string }> {
  let storedKey: string | null = null;
  try {
    const { user } = await assertDocEditor(projectId);

    const title = String(formData.get("title") ?? "").trim();
    const category = normalizeDocumentCategory(String(formData.get("category") ?? "PRD"));
    const description = String(formData.get("description") ?? "").trim().slice(0, 1000);
    const versionNumberRaw = String(formData.get("versionNumber") ?? "1.0").trim() || "1.0";
    const changeSummary =
      String(formData.get("changeSummary") ?? "").trim().slice(0, 500) || "ثبت نسخه اولیه سند";
    const content = String(formData.get("content") ?? "");
    const isPublished =
      formData.get("isPublished") === "true" || formData.get("isPublished") === "on";

    if (title.length < 2) {
      return { ok: false, message: "عنوان سند باید حداقل ۲ نویسه باشد." };
    }
    if (!isValidVersionNumber(versionNumberRaw)) {
      return { ok: false, message: "قالب شماره نسخه باید مانند 1.0 یا 1.2.0 باشد." };
    }

    const prepared = await prepareUploadedDocFile(formData.get("file"));
    if ("message" in prepared) {
      return { ok: false, message: prepared.message };
    }
    const fileInfo = prepared.file;
    if (fileInfo) storedKey = fileInfo.storageKey;

    if (!fileInfo && content.trim().length === 0) {
      return { ok: false, message: "لطفاً متن سند را بنویسید یا یک فایل بارگذاری کنید." };
    }

    const createdDoc = await db.$transaction(async (tx) => {
      const doc = await tx.document.create({
        data: {
          projectId,
          type: category,
          category,
          title: title.slice(0, 200),
          description,
          content,
          currentVersionNumber: versionNumberRaw,
          status: "CURRENT",
          createdById: user.id,
          updatedById: user.id,
          isUploaded: Boolean(fileInfo),
          isPublished,
        },
      });

      let fileAttachmentId: string | null = null;
      if (fileInfo) {
        const attachment = await tx.fileAttachment.create({
          data: {
            uploadedById: user.id,
            storageKey: fileInfo.storageKey,
            originalName: fileInfo.originalName,
            mimeType: fileInfo.mimeType,
            extension: fileInfo.extension,
            sizeBytes: fileInfo.sizeBytes,
            checksum: fileInfo.checksum,
            documentId: doc.id,
          },
        });
        fileAttachmentId = attachment.id;
      }

      await tx.documentVersion.create({
        data: {
          documentId: doc.id,
          title: doc.title,
          content,
          versionNumber: versionNumberRaw,
          changeSummary,
          fileAttachmentId,
          isCurrent: true,
          createdByUserId: user.id,
        },
      });

      return doc;
    });

    await logActivity({
      projectId,
      type: "DOCUMENT_CREATED",
      entityType: "DOCUMENT",
      entityId: createdDoc.id,
      title: `سند «${createdDoc.title}» (نسخه ${versionNumberRaw}) ثبت شد`,
      actorId: user.id,
      isPrivate: !isPublished,
    });

    if (isPublished) {
      await notifyProjectMembers({
        projectId,
        actorId: user.id,
        type: "DOCUMENT_PUBLISHED",
        title: `سند «${createdDoc.title}» منتشر شد`,
        link: `/projects/${projectId}?tab=documents&doc=${createdDoc.id}`,
        clientLink: `/client/projects/${projectId}?tab=documents&doc=${createdDoc.id}`,
      });
    }

    revalidateDocViews(projectId);
    return { ok: true, id: createdDoc.id, message: "سند جدید با موفقیت ثبت شد." };
  } catch (err) {
    if (storedKey) deleteStoredFile(storedKey);
    return handleActionError(err, "ثبت سند انجام نشد.");
  }
}

/** ثبت نسخه جدید (Immutable) برای سند موجود همراه با فایل جدید یا متن به‌روز. */
export async function createDocumentVersion(
  projectId: string,
  documentId: string,
  formData: FormData
): Promise<{ ok: boolean; message: string; versionNumber?: string }> {
  let storedKey: string | null = null;
  try {
    const { user } = await assertDocEditor(projectId);

    const doc = await db.document.findFirst({
      where: { id: documentId, projectId },
      include: {
        versions: {
          select: { id: true, versionNumber: true, fileAttachmentId: true },
          orderBy: { createdAt: "desc" },
        },
      },
    });
    if (!doc) return { ok: false, message: "سند یافت نشد." };

    const versionNumber = String(formData.get("versionNumber") ?? "").trim();
    const changeSummary =
      String(formData.get("changeSummary") ?? "").trim().slice(0, 500) ||
      "ثبت نسخه جدید";
    const contentRaw = formData.get("content");
    const nextContent =
      typeof contentRaw === "string" ? contentRaw : doc.content;

    if (!isValidVersionNumber(versionNumber)) {
      return { ok: false, message: "قالب شماره نسخه باید مانند 1.1 یا 2.0.0 باشد." };
    }
    if (doc.versions.some((v) => v.versionNumber.trim() === versionNumber)) {
      return {
        ok: false,
        message: `نسخهٔ ${versionNumber} قبلاً ثبت شده است؛ شماره نسخه جدیدتری وارد کنید.`,
      };
    }

    const prepared = await prepareUploadedDocFile(formData.get("file"));
    if ("message" in prepared) {
      return { ok: false, message: prepared.message };
    }
    const fileInfo = prepared.file;
    if (fileInfo) storedKey = fileInfo.storageKey;

    const latestFileId = doc.versions[0]?.fileAttachmentId ?? null;
    const isPublishedField = formData.get("isPublished");
    const nextPublished =
      isPublishedField === "true" || isPublishedField === "on"
        ? true
        : isPublishedField === "false"
          ? false
          : undefined;

    await db.$transaction(async (tx) => {
      if (doc.versions.length === 0 && doc.content.trim()) {
        await tx.documentVersion.create({
          data: {
            documentId: doc.id,
            title: doc.title,
            content: doc.content,
            versionNumber: doc.currentVersionNumber || "1.0",
            changeSummary: "نسخه پایه پیشین",
            isCurrent: false,
            createdByUserId: doc.createdById ?? user.id,
          },
        });
      }

      await tx.documentVersion.updateMany({
        where: { documentId: doc.id, isCurrent: true },
        data: { isCurrent: false },
      });

      let fileAttachmentId: string | null = latestFileId;
      if (fileInfo) {
        const attachment = await tx.fileAttachment.create({
          data: {
            uploadedById: user.id,
            storageKey: fileInfo.storageKey,
            originalName: fileInfo.originalName,
            mimeType: fileInfo.mimeType,
            extension: fileInfo.extension,
            sizeBytes: fileInfo.sizeBytes,
            checksum: fileInfo.checksum,
            documentId: doc.id,
          },
        });
        fileAttachmentId = attachment.id;
      }

      await tx.documentVersion.create({
        data: {
          documentId: doc.id,
          title: doc.title,
          content: nextContent,
          versionNumber,
          changeSummary,
          fileAttachmentId,
          isCurrent: true,
          createdByUserId: user.id,
        },
      });

      await tx.document.update({
        where: { id: doc.id },
        data: {
          content: nextContent,
          currentVersionNumber: versionNumber,
          updatedById: user.id,
          status: "CURRENT",
          ...(fileInfo ? { isUploaded: true } : {}),
          ...(typeof nextPublished === "boolean" ? { isPublished: nextPublished } : {}),
        },
      });
    });

    await logActivity({
      projectId,
      type: "DOCUMENT_VERSION_CREATED",
      entityType: "DOCUMENT",
      entityId: doc.id,
      title: `نسخهٔ ${versionNumber} برای سند «${doc.title}» ثبت شد`,
      detail: changeSummary,
      actorId: user.id,
      isPrivate: !(nextPublished ?? doc.isPublished),
    });

    if (nextPublished ?? doc.isPublished) {
      await notifyProjectMembers({
        projectId,
        actorId: user.id,
        type: "DOCUMENT_PUBLISHED",
        title: `نسخهٔ ${versionNumber} سند «${doc.title}» ثبت شد`,
        link: `/projects/${projectId}?tab=documents&doc=${doc.id}`,
        clientLink: `/client/projects/${projectId}?tab=documents&doc=${doc.id}`,
      });
    }

    revalidateDocViews(projectId);
    return {
      ok: true,
      versionNumber,
      message: `نسخهٔ ${versionNumber} با موفقیت ثبت شد.`,
    };
  } catch (err) {
    if (storedKey) deleteStoredFile(storedKey);
    return handleActionError(err, "ثبت نسخه جدید انجام نشد.");
  }
}

/** ذخیرهٔ پیش‌نویس ویرایشگر Markdown و ثبت نسخه جدید تغییرناپذیر. */
export async function saveDocument(
  projectId: string,
  documentId: string,
  content: string
): Promise<{ ok: boolean; message: string; versionNumber?: string }> {
  try {
    const { user } = await assertDocEditor(projectId);

    const doc = await db.document.findFirst({
      where: { id: documentId, projectId },
      include: {
        versions: {
          select: { id: true, versionNumber: true, fileAttachmentId: true },
          orderBy: { createdAt: "desc" },
        },
      },
    });
    if (!doc) return { ok: false, message: "سند یافت نشد." };

    if (doc.content === content) {
      return { ok: true, message: "تغییری برای ذخیره وجود ندارد.", versionNumber: doc.currentVersionNumber };
    }

    const nextVer = nextUnusedVersion(doc.currentVersionNumber || "1.0", doc.versions);
    const latestFileId = doc.versions[0]?.fileAttachmentId ?? null;

    await db.$transaction(async (tx) => {
      if (doc.versions.length === 0 && doc.content.trim()) {
        await tx.documentVersion.create({
          data: {
            documentId: doc.id,
            title: doc.title,
            content: doc.content,
            versionNumber: doc.currentVersionNumber || "1.0",
            changeSummary: "نسخه پایه پیشین",
            isCurrent: false,
            createdByUserId: doc.createdById ?? user.id,
          },
        });
      }

      await tx.documentVersion.updateMany({
        where: { documentId: doc.id, isCurrent: true },
        data: { isCurrent: false },
      });

      await tx.documentVersion.create({
        data: {
          documentId: doc.id,
          title: doc.title,
          content,
          versionNumber: nextVer,
          changeSummary: "ذخیره نسخه جدید در ویرایشگر",
          fileAttachmentId: latestFileId,
          isCurrent: true,
          createdByUserId: user.id,
        },
      });

      await tx.document.update({
        where: { id: doc.id },
        data: {
          content,
          currentVersionNumber: nextVer,
          updatedById: user.id,
          status: "CURRENT",
          isPublished: false,
        },
      });
    });

    await logActivity({
      projectId,
      type: "DOCUMENT_VERSION_CREATED",
      entityType: "DOCUMENT",
      entityId: doc.id,
      title: `نسخهٔ ${nextVer} سند «${doc.title}» ذخیره شد`,
      actorId: user.id,
      isPrivate: true,
    });

    revalidateDocViews(projectId);
    return {
      ok: true,
      versionNumber: nextVer,
      message: `پیش‌نویس در نسخهٔ ${nextVer} ذخیره شد.`,
    };
  } catch (err) {
    return handleActionError(err, "ذخیرهٔ پیش‌نویس انجام نشد.");
  }
}

/** بازگرداندن یک نسخهٔ قدیمی به‌صورت نسخه جدید تغییرناپذیر (بدون دستکاری نسخه‌های قبلی). */
export async function restoreDocumentVersion(
  projectId: string,
  documentId: string,
  versionId: string
): Promise<{ ok: boolean; message: string; content?: string; versionNumber?: string }> {
  try {
    const { user } = await assertDocEditor(projectId);

    const doc = await db.document.findFirst({
      where: { id: documentId, projectId },
      include: {
        versions: {
          select: { id: true, versionNumber: true },
        },
      },
    });
    if (!doc) return { ok: false, message: "سند یافت نشد." };

    const version = await db.documentVersion.findFirst({
      where: { id: versionId, documentId: doc.id },
    });
    if (!version) return { ok: false, message: "نسخهٔ مورد نظر یافت نشد." };

    const nextVer = nextUnusedVersion(doc.currentVersionNumber || "1.0", doc.versions);

    await db.$transaction(async (tx) => {
      if (doc.versions.length === 0 && doc.content.trim()) {
        await tx.documentVersion.create({
          data: {
            documentId: doc.id,
            title: doc.title,
            content: doc.content,
            versionNumber: doc.currentVersionNumber || "1.0",
            changeSummary: "نسخه پیشین",
            isCurrent: false,
            createdByUserId: doc.createdById ?? user.id,
          },
        });
      }

      await tx.documentVersion.updateMany({
        where: { documentId: doc.id, isCurrent: true },
        data: { isCurrent: false },
      });

      await tx.documentVersion.create({
        data: {
          documentId: doc.id,
          title: version.title || doc.title,
          content: version.content,
          versionNumber: nextVer,
          changeSummary: `بازگردانی از نسخه ${version.versionNumber}`,
          fileAttachmentId: version.fileAttachmentId,
          isCurrent: true,
          createdByUserId: user.id,
        },
      });

      await tx.document.update({
        where: { id: doc.id },
        data: {
          content: version.content,
          currentVersionNumber: nextVer,
          updatedById: user.id,
          status: "CURRENT",
        },
      });
    });

    await logActivity({
      projectId,
      type: "DOCUMENT_RESTORED",
      entityType: "DOCUMENT",
      entityId: doc.id,
      title: `نسخهٔ ${version.versionNumber} سند «${doc.title}» به‌عنوان نسخهٔ ${nextVer} بازیابی شد`,
      actorId: user.id,
      isPrivate: !doc.isPublished,
    });

    revalidateDocViews(projectId);
    return {
      ok: true,
      message: `نسخهٔ ${version.versionNumber} به‌صورت نسخهٔ جدید ${nextVer} بازگردانی شد.`,
      content: version.content,
      versionNumber: nextVer,
    };
  } catch (err) {
    return handleActionError(err, "بازگرداندن نسخه انجام نشد.");
  }
}

export async function setDocumentArchiveStatus(
  projectId: string,
  documentId: string,
  status: "CURRENT" | "ARCHIVED"
): Promise<{ ok: boolean; message: string }> {
  try {
    const { user } = await assertDocEditor(projectId);
    const doc = await db.document.findFirst({ where: { id: documentId, projectId } });
    if (!doc) return { ok: false, message: "سند یافت نشد." };

    await db.document.update({
      where: { id: doc.id },
      data: { status, updatedById: user.id },
    });

    await logActivity({
      projectId,
      type: status === "ARCHIVED" ? "DOCUMENT_ARCHIVED" : "DOCUMENT_RESTORED",
      entityType: "DOCUMENT",
      entityId: doc.id,
      title:
        status === "ARCHIVED"
          ? `سند «${doc.title}» آرشیو شد`
          : `سند «${doc.title}» از آرشیو خارج شد`,
      actorId: user.id,
      isPrivate: !doc.isPublished,
    });

    revalidateDocViews(projectId);
    return {
      ok: true,
      message: status === "ARCHIVED" ? "سند آرشیو شد." : "سند به وضعیت جاری برگشت.",
    };
  } catch (err) {
    return handleActionError(err, "تغییر وضعیت آرشیو سند انجام نشد.");
  }
}

export async function publishDocument(
  projectId: string,
  documentId: string
): Promise<void> {
  const { user } = await assertDocEditor(projectId);
  const doc = await db.document.findFirst({ where: { id: documentId, projectId } });
  if (!doc) return;

  // BDR-15: انتشار روی «نسخهٔ فعلی» ثبت می‌شود؛ نسخه‌های پیش‌نویس جدید
  // تا انتشار بعدی برای کارفرما دیده نمی‌شوند.
  await db.$transaction(async (tx) => {
    await tx.documentVersion.updateMany({
      where: { documentId: doc.id, isCurrent: true },
      data: { publishedAt: new Date(), publishedById: user.id },
    });
    // اگر هنوز نسخه‌ای ثبت نشده، خودِ محتوای فعلی به‌عنوان نسخهٔ منتشرشده ثبت می‌شود.
    const versionCount = await tx.documentVersion.count({ where: { documentId: doc.id } });
    if (versionCount === 0) {
      await tx.documentVersion.create({
        data: {
          documentId: doc.id,
          title: doc.title,
          content: doc.content,
          versionNumber: doc.currentVersionNumber || "1.0",
          changeSummary: "انتشار نسخهٔ جاری",
          isCurrent: true,
          createdByUserId: doc.createdById ?? user.id,
          publishedAt: new Date(),
          publishedById: user.id,
        },
      });
    }
    await tx.document.update({
      where: { id: doc.id },
      data: { isPublished: true, updatedById: user.id },
    });
  });

  await logActivity({
    projectId,
    type: "DOCUMENT_PUBLISHED",
    entityType: "DOCUMENT",
    entityId: doc.id,
    title: `نسخهٔ ${doc.currentVersionNumber || "1.0"} سند «${doc.title}» برای کارفرما منتشر شد`,
    actorId: user.id,
  });
  await notifyProjectMembers({
    projectId,
    actorId: user.id,
    type: "DOCUMENT_PUBLISHED",
    title: `نسخهٔ ${doc.currentVersionNumber || "1.0"} سند «${doc.title}» منتشر شد`,
    link: `/projects/${projectId}?tab=documents&doc=${doc.id}`,
    clientLink: `/client/projects/${projectId}?tab=documents&doc=${doc.id}`,
  });

  revalidateDocViews(projectId);
}

export async function unpublishDocument(
  projectId: string,
  documentId: string
): Promise<void> {
  const { user } = await assertDocEditor(projectId);
  const doc = await db.document.findFirst({ where: { id: documentId, projectId } });
  if (!doc) return;

  await db.document.update({
    where: { id: doc.id },
    data: { isPublished: false, updatedById: user.id },
  });

  await logActivity({
    projectId,
    type: "DOCUMENT_UNPUBLISHED",
    entityType: "DOCUMENT",
    entityId: doc.id,
    title: `انتشار سند «${doc.title}» لغو شد`,
    actorId: user.id,
    isPrivate: true,
  });

  revalidateDocViews(projectId);
}
