import Link from "next/link";
import { PenSquare } from "lucide-react";
import { db } from "@/lib/db";
import { listMyConversations, getRoomMessages } from "@/lib/actions/chat";
import { ChatPane } from "@/components/app/chat/chat-pane";
import { UserIdentity } from "@/components/app/user-identity";
import { ProjectChatDisabledNotice } from "@/components/app/project/project-chat-disabled-notice";
import { NewConversationDialog } from "@/components/app/chat/new-conversation-dialog";
import { faNum } from "@/lib/format";

/**
 * BDR-169-52: تب «پیام خصوصی» در مقصد واحد «صندوق و پیام‌ها».
 * محتوای همان /messages است — دادهٔ پیام خصوصی از درخواست رسمی جدا می‌ماند.
 * BDR-169-53: دکمهٔ «پیام جدید» انتخاب‌گر کاربران مجاز را باز می‌کند.
 */
export async function MessagesPanel({
  userId,
  roomId,
}: {
  userId: string;
  roomId?: string;
}) {
  const conversations = await listMyConversations();

  let activeRoomId: string | null = null;
  let activeTitle = "";
  let activeSubtitle = "";
  let messages: Awaited<ReturnType<typeof getRoomMessages>> = null;
  let otherUser: { id: string; name: string; avatarUrl?: string | null } | null = null;
  let legacyProjectChat = false;
  let legacyProjectId = null as string | null;

  if (roomId) {
    const [room, roomMessages] = await Promise.all([
      db.chatRoom.findUnique({
        where: { id: roomId },
        select: { id: true, type: true, project: { select: { id: true, name: true } } },
      }),
      getRoomMessages(roomId),
    ]);

    if (room?.type === "PROJECT") {
      legacyProjectChat = true;
      legacyProjectId = room.project?.id ?? null;
    } else if (room && roomMessages) {
      activeRoomId = room.id;
      const other = await db.chatParticipant.findFirst({
        where: { chatRoomId: room.id, userId: { not: userId } },
        include: {
          user: {
            select: {
              id: true,
              name: true,
              displayName: true,
              jobTitle: true,
              avatarFile: { select: { id: true, deletedAt: true } },
            },
          },
        },
      });
      otherUser = other
        ? {
            id: other.user.id,
            name: other.user.displayName || other.user.name,
            avatarUrl:
              other.user.avatarFile && !other.user.avatarFile.deletedAt
                ? `/api/files/${other.user.avatarFile.id}`
                : null,
          }
        : null;
      activeTitle = otherUser?.name ?? "پیام خصوصی";
      activeSubtitle = "گفت‌وگوی خصوصی دونفره";
      messages = roomMessages;
    }
  }
  const activeSummary = conversations.find((c) => c.roomId === activeRoomId);

  return (
    <div className="grid gap-4 lg:grid-cols-[300px_1fr]">
      {/* ستون فهرست گفت‌وگوها */}
      <div className="min-w-0 rounded-xl border bg-card">
        <div className="flex items-center justify-between gap-2 border-b p-3">
          <p className="text-xs font-medium text-muted-foreground">پیام‌های خصوصی</p>
          <NewConversationDialog />
        </div>
        <ul className="max-h-[70vh] overflow-y-auto p-2">
          {conversations.length === 0 && (
            <li className="p-4 text-center text-xs leading-6 text-muted-foreground">
              هنوز پیام خصوصی ندارید. از دکمهٔ «پیام جدید» یک گفت‌وگو شروع کنید.
            </li>
          )}
          {conversations.map((c) => {
            const active = c.roomId === activeRoomId;
            return (
              <li key={c.roomId}>
                <a
                  href={`/requests?tab=messages&room=${c.roomId}`}
                  aria-current={active ? "page" : undefined}
                  className={
                    "flex min-w-0 items-center gap-2.5 rounded-lg p-2.5 text-sm transition-colors " +
                    (active ? "bg-brand-soft text-primary" : "hover:bg-muted text-foreground")
                  }
                >
                  <UserIdentity
                    name={c.title}
                    jobTitle={c.peerJobTitle}
                    roleLabel={c.subtitle}
                    imageUrl={c.avatarUrl}
                    size="sm"
                    className="min-w-0 flex-1"
                    nameClassName={active ? "text-primary" : undefined}
                    titleClassName="text-muted-foreground"
                  />
                  {c.unread > 0 && (
                    <span className="tabular-nums shrink-0 rounded-full bg-brand-gold px-1.5 py-0.5 text-xs font-bold text-brand-dark">
                      {faNum(c.unread)}
                    </span>
                  )}
                  {c.muted && <span className="shrink-0 text-xs text-muted-foreground">آرام</span>}
                </a>
              </li>
            );
          })}
        </ul>
      </div>

      {/* محتوای گفت‌وگو */}
      <div className="min-w-0">
        {activeRoomId ? (
          <ChatPane
            roomId={activeRoomId}
            title={activeTitle}
            subtitle={activeSubtitle}
            currentUserId={userId}
            initialMessages={messages ?? []}
            initialMuted={activeSummary?.muted ?? false}
            dmPeer={otherUser ?? undefined}
          />
        ) : legacyProjectChat ? (
          <div className="rounded-xl border bg-card p-6 text-sm">
            <p className="font-semibold">چت گروهی پروژه در دسترس نیست</p>
            <p className="mt-1 text-muted-foreground">
              پیام‌های گروهی قدیمی نگهداری شده‌اند، اما چت غیررسمی برای پروژه‌ها غیرفعال است.
              برای صحبت خصوصی با یکی از اعضا، از دکمهٔ «پیام جدید» شروع کنید.
            </p>
          </div>
        ) : (
          <div className="flex h-72 flex-col items-center justify-center gap-2 rounded-xl border bg-card text-sm text-muted-foreground">
            <PenSquare className="h-5 w-5 text-primary" aria-hidden="true" />
            یک گفت‌وگو را از فهرست انتخاب کنید یا گفت‌وگوی تازه‌ای شروع کنید.
          </div>
        )}
      </div>
    </div>
  );
}
