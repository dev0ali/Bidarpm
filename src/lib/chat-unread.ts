import { db } from "@/lib/db";

/**
 * شمارش پیام‌های خوانده‌نشدهٔ کاربر در پیام‌های خصوصی دونفره.
 */
export async function countUnreadMessages(userId: string): Promise<number> {
  const parts = await db.chatParticipant.findMany({
    where: { userId, chatRoom: { type: "DIRECT", projectId: null } },
    select: { chatRoomId: true, lastReadAt: true },
  });
  if (parts.length === 0) return 0;

  let total = 0;
  for (const p of parts) {
    total += await db.chatMessage.count({
      where: {
        chatRoomId: p.chatRoomId,
        senderId: { not: userId },
        deletedAt: null,
        ...(p.lastReadAt ? { createdAt: { gt: p.lastReadAt } } : {}),
      },
    });
  }
  return total;
}
