"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Reply, VolumeX, Volume2, Paperclip } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { UserAvatar } from "@/components/app/user-avatar";
import type { ChatMessageView } from "@/lib/actions/chat";
import {
  sendChatMessage,
  editChatMessage,
  deleteChatMessage,
  markRoomRead,
  toggleRoomMute,
  getRoomMessages,
} from "@/lib/actions/chat";
import { uploadChatFile } from "@/lib/actions/files";
import { faNum } from "@/lib/format";

function timeLabel(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleTimeString("fa-IR", { hour: "2-digit", minute: "2-digit" });
}

/** پیام خصوصی دونفره — گفت‌وگوی غیررسمی پروژه‌ای در محصول فعال نیست. */
export function ChatPane({
  roomId,
  title,
  subtitle,
  currentUserId,
  initialMessages,
  initialMuted = false,
  canWrite = true,
  dmPeer,
}: {
  roomId: string;
  title: string;
  subtitle: string;
  currentUserId: string;
  initialMessages: ChatMessageView[];
  initialMuted?: boolean;
  canWrite?: boolean;
  dmPeer?: { id: string; name: string; avatarUrl?: string | null };
}) {
  const router = useRouter();
  const [messages, setMessages] = useState<ChatMessageView[]>(initialMessages);
  const [body, setBody] = useState("");
  const [replyTo, setReplyTo] = useState<ChatMessageView | null>(null);
  const [editing, setEditing] = useState<ChatMessageView | null>(null);
  const [error, setError] = useState("");
  const [muted, setMuted] = useState(initialMuted);
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const lastMessageIdRef = useRef<string | null>(initialMessages.at(-1)?.id ?? null);

  useEffect(() => {
    setMessages(initialMessages);
    lastMessageIdRef.current = initialMessages.at(-1)?.id ?? null;
  }, [initialMessages]);

  useEffect(() => {
    setMuted(initialMuted);
  }, [roomId, initialMuted]);

  // Mark the room read once per room. Refreshing here must not depend on the
  // newly returned messages array, otherwise each refresh re-runs this effect.
  useEffect(() => {
    let active = true;
    void markRoomRead(roomId)
      .then(() => {
        if (active) router.refresh();
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [roomId, router]);

  // Keep the 1:1 conversation current without an RSC/action refresh loop.
  useEffect(() => {
    let active = true;
    const poll = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const updated = await getRoomMessages(roomId);
        if (!active || !updated) return;
        const newestId = updated.at(-1)?.id ?? null;
        if (newestId === lastMessageIdRef.current) return;
        lastMessageIdRef.current = newestId;
        setMessages(updated);
        const newest = updated.at(-1);
        if (newest && newest.sender.id !== currentUserId) {
          await markRoomRead(roomId);
          if (active) router.refresh();
        }
      } catch {
        // A temporary connection failure should not interrupt composing.
      }
    };
    const timer = window.setInterval(() => void poll(), 8000);
    window.addEventListener("focus", poll);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", poll);
    };
  }, [roomId, currentUserId, router]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [messages.length]);

  async function attachFile(f: File | null) {
    if (!f || uploading) return;
    setUploading(true);
    setError("");
    const res = await uploadChatFile(roomId, f);
    setUploading(false);
    if (!res.ok) {
      setError(res.error ?? "بارگذاری فایل انجام نشد.");
      return;
    }
    await refreshMessages();
  }

  async function refreshMessages() {
    const updated = await getRoomMessages(roomId);
    if (updated) {
      setMessages(updated);
      lastMessageIdRef.current = updated.at(-1)?.id ?? null;
    }
    router.refresh();
  }

  async function send() {
    const text = body.trim();
    if (!text || sending) return;
    setSending(true);
    setError("");
    const res = await sendChatMessage(roomId, text, replyTo?.id ?? null);
    setSending(false);
    if (!res.ok) {
      setError(res.error ?? "ارسال نشد.");
      return;
    }
    setBody("");
    setReplyTo(null);
    await refreshMessages();
  }

  async function saveEdit() {
    if (!editing) return;
    const res = await editChatMessage(editing.id, body.trim());
    if (res.ok) {
      setEditing(null);
      setBody("");
      await refreshMessages();
    } else {
      setError(res.error ?? "ویرایش نشد.");
    }
  }

  async function removeMessage(id: string) {
    setConfirmDeleteId(null);
    const res = await deleteChatMessage(id);
    if (res.ok) await refreshMessages();
  }

  async function muteToggle() {
    const result = await toggleRoomMute(roomId);
    if (!result.ok) {
      setError("تنظیم بی‌صدا کردن پیام خصوصی انجام نشد.");
      return;
    }
    setMuted((m) => !m);
    router.refresh();
  }

  return (
    <div className="flex h-[min(70vh,760px)] min-h-[420px] min-w-0 flex-col rounded-xl border bg-card">
      <div className="flex items-center justify-between gap-2 border-b p-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <UserAvatar name={dmPeer?.name ?? title} imageUrl={dmPeer?.avatarUrl} size="sm" />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{title}</p>
            <p className="truncate text-xs text-muted-foreground">{subtitle}</p>
          </div>
        </div>
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8 shrink-0"
          onClick={muteToggle}
          aria-label={muted ? "فعال‌کردن اعلان‌های پیام خصوصی" : "بی‌صدا کردن پیام خصوصی"}
        >
          {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
        </Button>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {messages.length === 0 && (
          <p className="py-10 text-center text-sm text-muted-foreground">
            هنوز پیامی نیست — اولین پیام را بفرستید.
          </p>
        )}
        {messages.map((m) => {
          const mine = m.sender.id === currentUserId;
          return (
            <div key={m.id} className={"flex " + (mine ? "justify-start" : "justify-end")}>
              <div className="max-w-[85%] min-w-0">
                <div className={"mb-0.5 flex items-center gap-1.5 text-xs text-muted-foreground " + (mine ? "" : "flex-row-reverse")}>
                  <span className="font-medium">{mine ? "شما" : m.sender.name}</span>
                  <span>{faNum(timeLabel(m.createdAt))}</span>
                  {m.editedAt && <span>ویرایش‌شده</span>}
                </div>
                {m.deletedAt ? (
                  <div className="rounded-xl border border-dashed bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                    این پیام حذف شده است.
                  </div>
                ) : (
                  <div
                    className={
                      "whitespace-pre-wrap break-words rounded-xl px-3 py-2 text-sm leading-6 " +
                      (mine ? "bg-brand-soft text-foreground" : "bg-muted text-foreground")
                    }
                  >
                    {m.replyTo && (
                      <p className="mb-1.5 rounded-lg bg-background/60 px-2 py-1 text-xs text-muted-foreground">
                        در پاسخ به {m.replyTo.senderName}: {m.replyTo.body}
                      </p>
                    )}
                    {m.body}
                  </div>
                )}
                {!m.deletedAt && (
                  <div className={"mt-0.5 flex gap-2 text-xs text-muted-foreground " + (mine ? "" : "flex-row-reverse")}>
                    <button type="button" className="hover:text-foreground" onClick={() => { setReplyTo(m); setEditing(null); setBody(""); }}>
                      <Reply className="inline h-3 w-3" /> پاسخ
                    </button>
                    {mine && (
                      <>
                        <button
                          type="button"
                          className="hover:text-foreground"
                          onClick={() => {
                            setEditing(m);
                            setReplyTo(null);
                            setBody(m.body);
                          }}
                        >
                          ویرایش
                        </button>
                        {confirmDeleteId === m.id ? (
                          <span className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              className="font-semibold text-destructive hover:underline"
                              onClick={() => removeMessage(m.id)}
                            >
                              تأیید حذف
                            </button>
                            <button
                              type="button"
                              className="hover:text-foreground"
                              onClick={() => setConfirmDeleteId(null)}
                            >
                              لغو
                            </button>
                          </span>
                        ) : (
                          <button type="button" className="hover:text-destructive" onClick={() => setConfirmDeleteId(m.id)}>
                            حذف
                          </button>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      <div className="border-t p-3">
        {(replyTo || editing) && (
          <p className="mb-2 flex items-center justify-between gap-2 rounded-lg bg-muted/50 px-2 py-1 text-xs text-muted-foreground">
            <span className="truncate">
              {editing ? "ویرایش پیام" : `در پاسخ به ${replyTo?.sender.name}`}
            </span>
            <button
              type="button"
              className="shrink-0 hover:text-foreground"
              onClick={() => {
                setReplyTo(null);
                setEditing(null);
                setBody("");
              }}
            >
              لغو
            </button>
          </p>
        )}
        {canWrite ? (
          <div className="flex items-end gap-2">
            <input
              ref={fileInputRef}
              type="file"
              className="hidden"
              onChange={(e) => {
                attachFile(e.target.files?.[0] ?? null);
                e.target.value = "";
              }}
            />
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-10 w-10 shrink-0"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              aria-label="پیوست فایل"
              title="پیوست فایل"
            >
              <Paperclip className="h-4 w-4" />
            </Button>
            <label htmlFor="private-message-body" className="sr-only">
              متن پیام خصوصی
            </label>
            <Textarea
              id="private-message-body"
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="پیام خود را بنویسید…"
              rows={2}
              className="min-h-0 flex-1 resize-none"
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                  e.preventDefault();
                  if (editing) saveEdit();
                  else send();
                }
              }}
            />
            <Button onClick={editing ? saveEdit : send} disabled={sending || !body.trim()}>
              {editing ? "ذخیره" : "ارسال"}
            </Button>
          </div>
        ) : (
          <p className="rounded-lg bg-muted/40 p-2 text-center text-xs text-muted-foreground">
            در این گفت‌وگو فقط می‌توانید پیام‌ها را بخوانید.
          </p>
        )}
        {error && (
          <p role="alert" aria-live="polite" className="mt-1.5 text-xs text-destructive">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
