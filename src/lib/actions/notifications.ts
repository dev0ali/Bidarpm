"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";

export async function markNotificationRead(id: string): Promise<void> {
  const user = await requireUser();
  await db.notification.updateMany({
    where: { id, userId: user.id },
    data: { isRead: true },
  });
  revalidatePath("/notifications");
  revalidatePath("/dashboard");
  revalidatePath("/client");
}

/**
 * BDR-169-33: «خواندن همه» شناسهٔ ردیف‌هایی را که تازه خوانده‌شده علامت خورده‌اند
 * برمی‌گرداند تا دکمهٔ «بازگردانی» بتواند وضعیت خوانده‌نشدهٔ همان موارد را برگرداند.
 */
export async function markAllNotificationsRead(): Promise<string[]> {
  const user = await requireUser();
  const unread = await db.notification.findMany({
    where: { userId: user.id, isRead: false },
    select: { id: true },
  });
  await db.notification.updateMany({
    where: { userId: user.id, isRead: false },
    data: { isRead: true },
  });
  revalidatePath("/notifications");
  revalidatePath("/dashboard");
  revalidatePath("/client");
  return unread.map((n) => n.id);
}

/** BDR-169-33: بازگردانی وضعیت خوانده‌نشده برای مواردی که همین حالا «خوانده» شده‌اند */
export async function undoMarkAllNotificationsRead(ids: string[]): Promise<void> {
  const user = await requireUser();
  if (!Array.isArray(ids) || ids.length === 0) return;
  await db.notification.updateMany({
    where: { id: { in: ids }, userId: user.id },
    data: { isRead: false },
  });
  revalidatePath("/notifications");
  revalidatePath("/dashboard");
  revalidatePath("/client");
}
