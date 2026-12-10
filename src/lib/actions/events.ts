"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireDeveloper } from "@/lib/session";
import { requireProjectOwner } from "@/lib/access";
import { isoToDate } from "@/lib/format";
import type { ActionState } from "@/lib/actions/auth";

async function assertOwner(projectId: string) {
  const user = await requireDeveloper();
  await requireProjectOwner(projectId, user);
  return user;
}

export async function addEvent(
  projectId: string,
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  await assertOwner(projectId);
  const title = String(formData.get("title") || "").trim();
  const eventDate = String(formData.get("eventDate") || "");
  // BDR-18: ساعت اختیاری برای رویداد زمان‌دار — قالب HH:MM.
  const rawTime = String(formData.get("eventTime") || "").trim();
  const eventTime = /^([01]?\d|2[0-3]):[0-5]\d$/.test(rawTime) ? rawTime : null;

  if (title.length < 2) return { ok: false, error: "عنوان رویداد را وارد کنید." };
  const date = isoToDate(eventDate);
  if (!date) return { ok: false, error: "تاریخ معتبر وارد کنید." };

  await db.projectEvent.create({
    data: { projectId, title, eventDate: date, eventTime },
  });

  revalidatePath(`/projects/${projectId}`);
  revalidatePath(`/client/projects/${projectId}`);
  return {
    ok: true,
    success: eventTime
      ? `رویداد زمان‌دار ساعت ${eventTime} (منطقهٔ زمانی تهران) ثبت شد.`
      : "رویداد تمام‌روز ثبت شد.",
  };
}

export async function deleteEvent(
  projectId: string,
  eventId: string
): Promise<void> {
  await assertOwner(projectId);
  await db.projectEvent.deleteMany({ where: { id: eventId, projectId } });
  revalidatePath(`/projects/${projectId}`);
  revalidatePath(`/client/projects/${projectId}`);
}
