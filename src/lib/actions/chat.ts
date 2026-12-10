"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { notifyUser } from "@/lib/notify";
import { rateLimit } from "@/lib/rate-limit";

/**
 * پیام خصوصی یک‌به‌یک.
 *
 * قواعد سند:
 *  - فقط دو شرکت‌کنندهٔ DM محتوای آن را می‌بینند؛ مدیر سامانه دسترسی به متن DM ندارد.
 *  - چت غیررسمی گروهی پروژه در محصول فعال نیست؛ گفت‌وگوی پروژه از Conversations استفاده می‌کند.
 *  - منشن واقعی (@username) اعتبارسنجی و ثبت می‌شود؛ صرف متن کافی نیست.
 *  - ویرایش پیام تا ۱۵ دقیقه؛ حذف نرم با برچسب «حذف‌شده».
 */

export type ChatRoomSummary = {
  roomId: string;
  type: "DIRECT";
  title: string;
  subtitle: string;
  /** BDR-169-53 §6: سمت طرف مقابل برای نمایش زیر نام */
  peerJobTitle: string | null;
  link: string;
  lastMessage: string;
  lastAt: string | null;
  unread: number;
  muted: boolean;
  avatarUrl?: string | null;
};

export type ChatMessageView = {
  id: string;
  body: string;
  createdAt: string;
  editedAt: string | null;
  deletedAt: string | null;
  pinnedAt: string | null;
  taskId: string | null;
  sender: { id: string; name: string };
  replyTo: { id: string; body: string; senderName: string } | null;
};

function pairKey(a: string, b: string): string {
  return [a, b].sort().join(":");
}

async function ensureDirectRoom(userA: string, userB: string): Promise<string> {
  const key = pairKey(userA, userB);
  const existing = await db.chatRoom.findUnique({ where: { directPairKey: key } });
  if (existing) {
    await ensureDirectParticipants(existing.id, userA, userB);
    return existing.id;
  }

  try {
    const roomId = await db.$transaction(async (tx) => {
      const room = await tx.chatRoom.create({
        data: { type: "DIRECT", directPairKey: key, createdById: userA },
        select: { id: true },
      });
      await tx.chatParticipant.createMany({
        data: [
          { chatRoomId: room.id, userId: userA },
          { chatRoomId: room.id, userId: userB },
        ],
      });
      return room.id;
    });
    return roomId;
  } catch (error) {
    // Two simultaneous "message" clicks can race on the unique pair key.
    const raced = await db.chatRoom.findUnique({ where: { directPairKey: key } });
    if (!raced) throw error;
    await ensureDirectParticipants(raced.id, userA, userB);
    return raced.id;
  }
}

async function ensureDirectParticipants(
  roomId: string,
  userA: string,
  userB: string
): Promise<void> {
  for (const userId of [userA, userB]) {
    await db.chatParticipant.upsert({
      where: { chatRoomId_userId: { chatRoomId: roomId, userId } },
      update: {},
      create: { chatRoomId: roomId, userId },
    });
  }
}

/** شروع یا باز کردن گفت‌وگوی خصوصی با کاربر — از صفحهٔ افراد یا دکمهٔ «پیام جدید». */
export async function openDirectChat(
  otherUserId: string
): Promise<{ ok: boolean; roomId?: string; error?: string }> {
  const user = await requireUser();
  if (otherUserId === user.id) {
    return { ok: false, error: "پیام خصوصی با خودتان ممکن نیست." };
  }
  const other = await db.user.findUnique({
    where: { id: otherUserId, accountStatus: "ACTIVE" },
    select: { id: true },
  });
  if (!other) return { ok: false, error: "کاربر فعال یافت نشد." };
  // BDR-169-53: مرز دسترسی سمت سرور — کاربر باید در محدودهٔ مجاز پیام باشد.
  const allowed = await canMessageUser(user, otherUserId);
  if (!allowed) {
    return { ok: false, error: "شما به پیام خصوصی این کاربر دسترسی ندارید." };
  }

  const roomId = await ensureDirectRoom(user.id, otherUserId);
  return { ok: true, roomId };
}

/**
 * BDR-169-53: آیا کاربر جاری مجاز به پیام‌دادن به این کاربر است؟
 *  - مدیر سامانه: هر کاربر فعالی.
 *  - سایر اعضا: فقط کاربرانی که یک پروژهٔ مشترک فعال دارند.
 *  - ذی‌نفع (CLIENT): به پیام خصوصی سایر اعضا دسترسی ندارد (راهنما، فصل ۱۵).
 */
async function canMessageUser(
  viewer: { id: string; role: string; globalRole: string },
  otherUserId: string
): Promise<boolean> {
  if (viewer.role === "CLIENT") return false;
  // BDR-169-70 (v1.6.9.8): ذی‌نفع (CLIENT) گیرندهٔ پیام خصوصی نیست — برای هیچ فرستنده‌ای.
  const other = await db.user.findUnique({
    where: { id: otherUserId },
    select: { role: true, accountStatus: true },
  });
  if (!other || other.accountStatus !== "ACTIVE" || other.role === "CLIENT") return false;
  if (viewer.globalRole === "SITE_ADMIN") return true;
  const shared = await db.projectMember.findFirst({
    where: {
      projectId: {
        in: (
          await db.projectMember.findMany({
            where: { userId: viewer.id, isActive: true },
            select: { projectId: true },
          })
        ).map((m) => m.projectId),
      },
      userId: otherUserId,
      isActive: true,
    },
    select: { id: true },
  });
  return Boolean(shared);
}

export type MessageableUser = {
  id: string;
  name: string;
  jobTitle: string | null;
  avatarUrl: string | null;
};

/**
 * BDR-169-53: فهرست کاربرانی که کاربر جاری می‌تواند با آن‌ها گفت‌وگوی خصوصی شروع کند.
 * فهرست را سرور برمی‌گرداند؛ رابط هیچ کاربری خارج از مجوز نشان نمی‌دهد.
 */
export async function listMessageableUsers(): Promise<{
  ok: boolean;
  users?: MessageableUser[];
  error?: string;
}> {
  const user = await requireUser();
  if (user.role === "CLIENT") return { ok: true, users: [] };

  // BDR-169-70 (v1.6.9.8): مرز کامل کاربران مجاز —
  //  حساب تعلیق‌شده، خود کاربر، کاربران بدون پروژهٔ مشترک فعال و
  //  کاربران نقش کارفرما (ذی‌نفع) از فهرست پیام خصوصی حذف می‌شوند.
  let where: Record<string, unknown> = {
    accountStatus: "ACTIVE",
    role: { not: "CLIENT" },
    id: { not: user.id },
  };
  if (user.globalRole !== "SITE_ADMIN") {
    const myProjects = await db.projectMember.findMany({
      where: { userId: user.id, isActive: true },
      select: { projectId: true },
    });
    const projectIds = myProjects.map((m) => m.projectId);
    if (projectIds.length === 0) return { ok: true, users: [] };
    where = {
      ...where,
      memberships: { some: { projectId: { in: projectIds }, isActive: true } },
    };
  }

  const rows = await db.user.findMany({
    where,
    select: {
      id: true,
      name: true,
      displayName: true,
      jobTitle: true,
      avatarFile: { select: { id: true, deletedAt: true } },
    },
    orderBy: [{ jobTitle: "asc" }, { name: "asc" }],
    take: 100,
  });

  return {
    ok: true,
    users: rows.map((u) => ({
      id: u.id,
      name: u.displayName || u.name,
      jobTitle: u.jobTitle,
      avatarUrl:
        u.avatarFile && !u.avatarFile.deletedAt ? `/api/files/${u.avatarFile.id}` : null,
    })),
  };
}

async function assertRoomAccess(
  roomId: string,
  userId: string
): Promise<{ room: { id: string; type: string; projectId: string | null }; ok: true } | { ok: false }> {
  const room = await db.chatRoom.findUnique({
    where: { id: roomId },
    select: { id: true, type: true, projectId: true },
  });
  if (!room) return { ok: false };

  // Legacy PROJECT rooms remain stored for history preservation, but are no
  // longer part of the product. Formal project discussion lives in Conversation.
  if (room.type !== "DIRECT" || room.projectId) return { ok: false };
  const part = await db.chatParticipant.findUnique({
    where: { chatRoomId_userId: { chatRoomId: roomId, userId } },
    select: { id: true },
  });
  return part ? { room, ok: true } : { ok: false };
}

/** فهرست پیام‌های خصوصی یک‌به‌یک کاربر. */
export async function listMyConversations(): Promise<ChatRoomSummary[]> {
  const user = await requireUser();

  const parts = await db.chatParticipant.findMany({
    where: { userId: user.id, chatRoom: { type: "DIRECT", projectId: null } },
    include: {
      chatRoom: {
        include: {
          participants: {
            where: { userId: { not: user.id } },
            include: {
              user: {
                select: {
                  id: true,
                  name: true,
                  displayName: true,
                  jobTitle: true,
                  accountStatus: true,
                  avatarFile: { select: { id: true, deletedAt: true } },
                },
              },
            },
          },
          messages: {
            where: { deletedAt: null },
            orderBy: { createdAt: "desc" },
            take: 1,
            select: { body: true, createdAt: true, senderId: true },
          },
          project: { select: { id: true, name: true } },
        },
      },
    },
    orderBy: { chatRoom: { lastActivityAt: "desc" } },
  });

  const summaries: ChatRoomSummary[] = [];
  for (const p of parts) {
    const room = p.chatRoom;
    const last = room.messages[0];

    let unread = 0;
    if (p.lastReadAt && last) {
      unread = await db.chatMessage.count({
        where: {
          chatRoomId: room.id,
          createdAt: { gt: p.lastReadAt },
          senderId: { not: user.id },
          deletedAt: null,
        },
      });
    } else if (!p.lastReadAt) {
      unread = await db.chatMessage.count({
        where: {
          chatRoomId: room.id,
          senderId: { not: user.id },
          deletedAt: null,
        },
      });
    }

    const other = room.participants[0]?.user;
    summaries.push({
      roomId: room.id,
      type: "DIRECT",
      title: other ? other.displayName || other.name : "کاربر حذف‌شده",
      subtitle: "پیام خصوصی · دونفره",
      peerJobTitle: other?.jobTitle ?? null,
      link: `/messages?room=${room.id}`,
      lastMessage: last ? last.body.slice(0, 80) : "گفت‌وگو را شروع کنید",
      lastAt: last ? last.createdAt.toISOString() : null,
      unread,
      muted: Boolean(p.mutedAt),
      avatarUrl:
        other?.avatarFile && !other.avatarFile.deletedAt
          ? `/api/files/${other.avatarFile.id}`
          : null,
    });
  }
  return summaries;
}

/** پیام‌های یک اتاق — فقط شرکت‌کنندگان مجاز. */
export async function getRoomMessages(
  roomId: string,
  limit = 100
): Promise<ChatMessageView[] | null> {
  const user = await requireUser();
  const access = await assertRoomAccess(roomId, user.id);
  if (!access.ok) return null;

  const messages = await db.chatMessage.findMany({
    where: { chatRoomId: roomId },
    orderBy: { createdAt: "desc" },
    take: limit,
    include: {
      sender: { select: { id: true, name: true, displayName: true } },
      replyTo: {
        include: { sender: { select: { name: true, displayName: true } } },
      },
    },
  });

  return messages.reverse().map((m) => ({
    id: m.id,
    body: m.deletedAt ? "" : m.body,
    createdAt: m.createdAt.toISOString(),
    editedAt: m.editedAt ? m.editedAt.toISOString() : null,
    deletedAt: m.deletedAt ? m.deletedAt.toISOString() : null,
    pinnedAt: m.pinnedAt ? m.pinnedAt.toISOString() : null,
    taskId: m.taskId,
    sender: { id: m.sender.id, name: m.sender.displayName || m.sender.name },
      replyTo: m.replyTo
        && m.replyTo.chatRoomId === m.chatRoomId
        ? {
          id: m.replyTo.id,
          body: m.replyTo.deletedAt ? "پیام حذف‌شده" : m.replyTo.body.slice(0, 120),
          senderName:
            m.replyTo.sender.displayName || m.replyTo.sender.name,
        }
      : null,
  }));
}

/** ارسال پیام — Reply، منشن و اعلان. */
export async function sendChatMessage(
  roomId: string,
  body: string,
  replyToMessageId?: string | null
): Promise<{ ok: boolean; error?: string; messageId?: string }> {
  try {
    const user = await requireUser();
    const text = body.trim();
    if (text.length < 1 || text.length > 4000) {
      return { ok: false, error: "متن پیام معتبر نیست." };
    }
    const limit = await rateLimit(`chat-send:${user.id}`, 60, 60 * 1000);
    if (!limit.ok) return { ok: false, error: "تعداد پیام‌ها زیاد بوده؛ کمی صبر کنید." };

    const access = await assertRoomAccess(roomId, user.id);
    if (!access.ok) return { ok: false, error: "دسترسی به این پیام خصوصی ندارید." };

    if (replyToMessageId) {
      const replyTarget = await db.chatMessage.findFirst({
        where: {
          id: replyToMessageId,
          chatRoomId: roomId,
          deletedAt: null,
        },
        select: { id: true },
      });
      if (!replyTarget) {
        return { ok: false, error: "پیامی که می‌خواهید به آن پاسخ دهید در این گفت‌وگو نیست." };
      }
    }

    const message = await db.chatMessage.create({
      data: {
        chatRoomId: roomId,
        senderId: user.id,
        body: text,
        replyToMessageId: replyToMessageId || null,
      },
    });

    await db.chatRoom.update({
      where: { id: roomId },
      data: { lastActivityAt: new Date() },
    });

    // منشن در DM فقط برای همان دو شرکت‌کننده معتبر است.
    const mentionPattern = /@([a-zA-Z0-9._-]{3,30})/g;
    const usernames = new Set<string>();
    let match: RegExpExecArray | null;
    while ((match = mentionPattern.exec(text)) !== null) {
      usernames.add(match[1].toLowerCase());
    }

    if (usernames.size > 0) {
      const mentionedUsers = await db.user.findMany({
        where: { username: { in: [...usernames] }, accountStatus: "ACTIVE" },
        select: { id: true, username: true },
      });
      for (const mu of mentionedUsers) {
        if (mu.id === user.id) continue;
        const isParticipant = await db.chatParticipant.findUnique({
          where: { chatRoomId_userId: { chatRoomId: roomId, userId: mu.id } },
          select: { id: true },
        });
        if (!isParticipant) continue;
        await db.messageMention.upsert({
          where: {
            chatMessageId_mentionedUserId: {
              chatMessageId: message.id,
              mentionedUserId: mu.id,
            },
          },
          update: {},
          create: { chatMessageId: message.id, mentionedUserId: mu.id },
        });
        await notifyUser({
          userId: mu.id,
          projectId: undefined,
          type: "MENTIONED",
          title: `${user.name} به شما اشاره کرد`,
          body: "در یک گفت‌وگو به شما منشن شد.",
          link: `/messages?room=${roomId}`,
        });
      }
    }

    // اعلان پیام جدید برای دیگران
    const others = await db.chatParticipant.findMany({
      where: { chatRoomId: roomId, userId: { not: user.id } },
      select: { userId: true, mutedAt: true },
    });
    for (const o of others) {
      if (o.mutedAt) continue; // بی‌صدا
      if (o.userId === user.id) continue;
      await notifyUser({
        userId: o.userId,
        projectId: undefined,
        type: "DM_RECEIVED",
        title: `پیام جدید از ${user.name}`,
        link: `/messages?room=${roomId}`,
      });
    }

    revalidatePath("/messages");
    return { ok: true, messageId: message.id };
  } catch {
    return { ok: false, error: "ارسال پیام انجام نشد." };
  }
}

/** ثبت خوانده‌شدن اتاق. */
export async function markRoomRead(roomId: string): Promise<void> {
  const user = await requireUser();
  const access = await assertRoomAccess(roomId, user.id);
  if (!access.ok) return;
  await db.chatParticipant.updateMany({
    where: { chatRoomId: roomId, userId: user.id },
    data: { lastReadAt: new Date() },
  });
}

/** بی‌صدا/باصدا کردن اتاق برای خود کاربر. */
export async function toggleRoomMute(roomId: string): Promise<{ ok: boolean }> {
  const user = await requireUser();
  const access = await assertRoomAccess(roomId, user.id);
  if (!access.ok) return { ok: false };
  const p = await db.chatParticipant.findUnique({
    where: { chatRoomId_userId: { chatRoomId: roomId, userId: user.id } },
    select: { mutedAt: true },
  });
  await db.chatParticipant.updateMany({
    where: { chatRoomId: roomId, userId: user.id },
    data: { mutedAt: p?.mutedAt ? null : new Date() },
  });
  revalidatePath("/messages");
  return { ok: true };
}

/** ویرایش پیام خودِ کاربر — فقط تا ۱۵ دقیقه پس از ارسال. */
export async function editChatMessage(
  messageId: string,
  body: string
): Promise<{ ok: boolean; error?: string }> {
  const user = await requireUser();
  const text = body.trim();
  if (text.length < 1 || text.length > 4000) {
    return { ok: false, error: "متن پیام معتبر نیست." };
  }
  const msg = await db.chatMessage.findUnique({ where: { id: messageId } });
  if (!msg || msg.senderId !== user.id || msg.deletedAt) {
    return { ok: false, error: "امکان ویرایش این پیام نیست." };
  }
  const access = await assertRoomAccess(msg.chatRoomId, user.id);
  if (!access.ok) return { ok: false, error: "دسترسی به این پیام خصوصی ندارید." };
  const ageMs = Date.now() - msg.createdAt.getTime();
  if (ageMs > 15 * 60 * 1000) {
    return { ok: false, error: "مهلت ویرایش (۱۵ دقیقه) به پایان رسیده است." };
  }
  await db.chatMessage.update({
    where: { id: messageId },
    data: { body: text, editedAt: new Date() },
  });
  revalidatePath("/messages");
  return { ok: true };
}

/** حذف نرم پیام خودِ کاربر. */
export async function deleteChatMessage(
  messageId: string
): Promise<{ ok: boolean; error?: string }> {
  const user = await requireUser();
  const msg = await db.chatMessage.findUnique({ where: { id: messageId } });
  if (!msg || msg.senderId !== user.id || msg.deletedAt) {
    return { ok: false, error: "امکان حذف این پیام نیست." };
  }
  const access = await assertRoomAccess(msg.chatRoomId, user.id);
  if (!access.ok) return { ok: false, error: "دسترسی به این پیام خصوصی ندارید." };
  await db.chatMessage.update({
    where: { id: messageId },
    data: { deletedAt: new Date() },
  });
  revalidatePath("/messages");
  return { ok: true };
}
