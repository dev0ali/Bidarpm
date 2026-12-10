"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireDeveloper } from "@/lib/session";
import { requireProjectOwner } from "@/lib/access";
import { logActivity, notifyProjectMembers } from "@/lib/notify";
import { isoToDate } from "@/lib/format";
import type { ActionState } from "@/lib/actions/auth";

const VALID_RELEASE_STATUSES = ["DRAFT", "READY", "PUBLISHED"] as const;

const releaseSchema = z.object({
  version: z
    .string()
    .trim()
    .regex(/^\d+\.\d+\.\d+$/, "شمارهٔ نسخه باید مثل 1.0.0 باشد"),
  title: z.string().trim().max(200).optional().default(""),
  notes: z.string().trim().max(5000).optional().default(""),
  clientSummary: z.string().trim().max(5000).optional().default(""),
  knownIssues: z.string().trim().max(2000).optional().default(""),
  url: z.union([z.url("لینک معتبر نیست"), z.literal("")]).optional().default(""),
  publishedAt: z.string().optional().default(""),
  targetDate: z.string().optional().default(""),
  status: z.enum(VALID_RELEASE_STATUSES).optional().default("DRAFT"),
});

async function assertOwner(projectId: string) {
  const user = await requireDeveloper();
  await requireProjectOwner(projectId, user);
  return user;
}

function revalidateReleaseViews(projectId: string) {
  revalidatePath(`/projects/${projectId}`);
  revalidatePath(`/client/projects/${projectId}`);
  revalidatePath("/client");
  revalidatePath("/calendar");
  revalidatePath("/reports");
}

export async function createRelease(
  projectId: string,
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const user = await assertOwner(projectId);
  const rawStatus = String(formData.get("status") || "DRAFT");
  const parsed = releaseSchema.safeParse({
    version: formData.get("version"),
    title: formData.get("title") || "",
    notes: formData.get("notes") || "",
    clientSummary: formData.get("clientSummary") || "",
    knownIssues: formData.get("knownIssues") || "",
    url: formData.get("url") || "",
    publishedAt: formData.get("publishedAt") || "",
    targetDate: formData.get("targetDate") || "",
    status: rawStatus === "READY" ? "READY" : "DRAFT",
  });
  if (!parsed.success) {
    return { ok: false, error: "شمارهٔ نسخه را به شکل 1.0.0 وارد کنید." };
  }

  const existing = await db.release.findFirst({
    where: { projectId, version: parsed.data.version },
  });
  if (existing) return { ok: false, error: "این شمارهٔ نسخه قبلاً ثبت شده است." };

  const date = isoToDate(parsed.data.publishedAt);
  const targetDate = isoToDate(parsed.data.targetDate);

  await db.release.create({
    data: {
      projectId,
      version: parsed.data.version,
      title: parsed.data.title,
      notes: parsed.data.notes,
      clientSummary: parsed.data.clientSummary,
      knownIssues: parsed.data.knownIssues,
      url: parsed.data.url,
      publishedAt: date,
      targetDate,
      status: parsed.data.status,
      createdById: user.id,
    },
  });

  await logActivity({
    projectId,
    type: "RELEASE_CREATED",
    title: `نسخهٔ ${parsed.data.version} ثبت شد`,
    actorId: user.id,
    isPrivate: true,
  });

  revalidateReleaseViews(projectId);
  return { ok: true, success: "نسخه ذخیره شد." };
}

export async function updateReleaseStatus(
  projectId: string,
  releaseId: string,
  status: "DRAFT" | "READY" | "PUBLISHED"
): Promise<{ ok: boolean; error?: string }> {
  try {
    const user = await assertOwner(projectId);
    const release = await db.release.findFirst({ where: { id: releaseId, projectId } });
    if (!release) return { ok: false, error: "نسخه یافت نشد." };

    if (status === "PUBLISHED") {
      await publishRelease(projectId, releaseId);
      return { ok: true };
    }

    await db.release.update({
      where: { id: release.id },
      data: { status },
    });

    await logActivity({
      projectId,
      type: "RELEASE_UPDATED",
      title:
        status === "READY"
          ? `نسخهٔ ${release.version} در وضعیت «آماده انتشار» قرار گرفت`
          : `نسخهٔ ${release.version} به پیش‌نویس بازگشت`,
      actorId: user.id,
      isPrivate: true,
    });

    revalidateReleaseViews(projectId);
    return { ok: true };
  } catch {
    return { ok: false, error: "تغییر وضعیت نسخه انجام نشد." };
  }
}

export async function publishRelease(
  projectId: string,
  releaseId: string
): Promise<void> {
  const user = await assertOwner(projectId);
  const release = await db.release.findFirst({ where: { id: releaseId, projectId } });
  if (!release) return;

  await db.release.update({
    where: { id: release.id },
    data: { status: "PUBLISHED", publishedAt: release.publishedAt ?? new Date() },
  });

  await logActivity({
    projectId,
    type: "RELEASE_PUBLISHED",
    title: `نسخهٔ ${release.version} منتشر شد`,
    actorId: user.id,
  });
  await notifyProjectMembers({
    projectId,
    actorId: user.id,
    type: "RELEASE_PUBLISHED",
    title: `نسخهٔ جدید ${release.version} منتشر شد`,
    link: `/projects/${projectId}?tab=roadmap`,
    clientLink: `/client/projects/${projectId}?tab=logs`,
  });

  revalidateReleaseViews(projectId);
}

export async function updateRelease(
  projectId: string,
  releaseId: string,
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  await assertOwner(projectId);
  const rawStatus = String(formData.get("status") || "DRAFT");
  const parsed = releaseSchema.safeParse({
    version: formData.get("version"),
    title: formData.get("title") || "",
    notes: formData.get("notes") || "",
    clientSummary: formData.get("clientSummary") || "",
    knownIssues: formData.get("knownIssues") || "",
    url: formData.get("url") || "",
    publishedAt: formData.get("publishedAt") || "",
    targetDate: formData.get("targetDate") || "",
    status: VALID_RELEASE_STATUSES.includes(rawStatus as (typeof VALID_RELEASE_STATUSES)[number])
      ? rawStatus
      : "DRAFT",
  });
  if (!parsed.success) {
    return { ok: false, error: "شمارهٔ نسخه را به شکل 1.0.0 وارد کنید." };
  }

  const date = isoToDate(parsed.data.publishedAt);
  const targetDate = isoToDate(parsed.data.targetDate);
  await db.release.updateMany({
    where: { id: releaseId, projectId },
    data: {
      version: parsed.data.version,
      title: parsed.data.title,
      notes: parsed.data.notes,
      clientSummary: parsed.data.clientSummary,
      knownIssues: parsed.data.knownIssues,
      url: parsed.data.url,
      publishedAt: date,
      targetDate,
    },
  });

  revalidateReleaseViews(projectId);
  return { ok: true, success: "اطلاعات نسخه ذخیره شد." };
}
