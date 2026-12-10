// BDR-169-37 (v1.6.9): «پیام‌ها» در پنل کارفرما
// گفت‌وگوهای رسمی کارفرما با مسئول پروژه در همهٔ پروژه‌ها؛ نام هیچ عضو داخلی
// نمایش داده نمی‌شود — تنها نام مدیر پروژه (مسئول ارتباط) دیده می‌شود.

import type { Metadata } from "next";
import Link from "next/link";
import { MessagesSquare } from "lucide-react";
import { requireClientUser } from "@/app/(client)/client-guard";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/app/page-header";
import { EmptyState } from "@/components/app/empty-state";
import { ClientNewMessageForm } from "@/components/app/client/client-new-message-form";
import { clientConversationStatusLabel } from "@/components/app/client/client-view-helpers";
import { ConversationReply } from "@/components/app/project/conversation-reply";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDateTime, formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "پیام‌ها" };

const DECISION_LABELS: Record<string, string> = {
  APPROVED: "تأیید شد",
  NEEDS_CHANGES: "نیاز به اصلاح دارد",
  HAS_QUESTION: "سؤال مطرح شد",
};

type ClientMessageItem = {
  id: string;
  body: string;
  createdAt: Date;
  authorName: string;
  mine: boolean;
};

type ClientConversationItem = {
  id: string;
  projectId: string;
  projectName: string;
  pmName: string;
  title: string;
  status: string;
  type: string;
  decision: string;
  decidedAt: Date | null;
  updatedAt: Date;
  messages: ClientMessageItem[];
};

export default async function ClientMessagesPage({
  searchParams,
}: {
  searchParams: Promise<{ c?: string; project?: string }>;
}) {
  const sp = await searchParams;
  const { user, clientScopes } = await requireClientUser();
  const projectIds = clientScopes.map((scope) => scope.projectId);

  const projects = projectIds.length
    ? await db.project.findMany({
        where: { id: { in: projectIds }, status: { not: "ARCHIVED" } },
        orderBy: { updatedAt: "desc" },
        select: {
          id: true,
          name: true,
          owner: { select: { id: true, name: true } },
          conversations: {
            orderBy: { updatedAt: "desc" },
            select: {
              id: true,
              title: true,
              status: true,
              type: true,
              decision: true,
              decidedAt: true,
              updatedAt: true,
              messages: {
                orderBy: { createdAt: "asc" },
                select: {
                  id: true,
                  body: true,
                  createdAt: true,
                  author: { select: { id: true, name: true } },
                },
              },
            },
          },
        },
      })
    : [];

  // پاک‌سازی نام‌ها پیش از رندر: فقط نام مدیر پروژه نمایش داده می‌شود
  const conversations: ClientConversationItem[] = projects.flatMap((project) =>
    project.conversations.map((conversation) => ({
      id: conversation.id,
      projectId: project.id,
      projectName: project.name,
      pmName: project.owner?.name ?? "مسئول پروژه",
      title: conversation.title,
      status: conversation.status,
      type: conversation.type,
      decision: conversation.decision,
      decidedAt: conversation.decidedAt,
      updatedAt: conversation.updatedAt,
      messages: conversation.messages.map((m) => ({
        id: m.id,
        body: m.body,
        createdAt: m.createdAt,
        mine: m.author.id === user.id,
        authorName:
          m.author.id === user.id
            ? "شما"
            : m.author.id === project.owner?.id
              ? (project.owner?.name ?? "مسئول پروژه")
              : "کارشناس پروژه",
      })),
    }))
  );

  const scoped = sp.project
    ? conversations.filter((c) => c.projectId === sp.project)
    : conversations;
  const selected =
    conversations.find((c) => c.id === sp.c) ?? scoped[0] ?? conversations[0] ?? null;

  return (
    <div className="space-y-5">
      <PageHeader
        group="client"
        title="پیام‌ها"
        description="گفت‌وگوی رسمی شما با مسئول پروژه؛ پرسش‌ها و پاسخ‌ها را اینجا دنبال کنید."
      />

      <div className="grid gap-4 lg:grid-cols-[300px_1fr]">
        <div className="min-w-0 space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">پیام به مسئول پروژه</CardTitle>
            </CardHeader>
            <CardContent>
              <ClientNewMessageForm
                projects={projects.map((p) => ({ id: p.id, name: p.name }))}
                defaultProjectId={sp.project}
              />
            </CardContent>
          </Card>

          <div className="rounded-[10px] border bg-card">
            <p className="border-b p-3 text-xs font-medium text-muted-foreground">
              گفت‌وگوها
            </p>
            {conversations.length === 0 ? (
              <p className="p-4 text-center text-xs text-muted-foreground">
                هنوز گفت‌وگویی ندارید؛ با فرم بالا اولین پیام را بفرستید.
              </p>
            ) : (
              <ul className="max-h-[52vh] space-y-1 overflow-y-auto p-2">
                {conversations.map((c) => {
                  const active = selected?.id === c.id;
                  const lastMsg = c.messages[c.messages.length - 1] ?? null;
                  const waiting = c.status === "WAITING_CLIENT";
                  return (
                    <li key={c.id}>
                      <Link
                        href={`/client/messages?c=${c.id}`}
                        className={cn(
                          "block rounded-md p-2.5 text-sm transition-colors",
                          active
                            ? "bg-brand-soft text-primary"
                            : "hover:bg-muted text-foreground"
                        )}
                      >
                        <span className="flex items-start justify-between gap-2">
                          <span className="line-clamp-1 font-semibold">{c.title}</span>
                          {waiting && (
                            <span className="shrink-0 rounded-full bg-amber-100 px-1.5 py-0.5 text-xs font-bold text-amber-800">
                              پاسخ شما
                            </span>
                          )}
                        </span>
                        <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                          {c.projectName}
                        </span>
                        {lastMsg?.body && (
                          <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                            {lastMsg.body}
                          </span>
                        )}
                        <span className="mt-1 block text-xs text-muted-foreground tabular-nums">
                          {clientConversationStatusLabel(c.status)} · {formatRelative(c.updatedAt)}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>

        <div className="min-w-0">
          {selected ? (
            <Card>
              <CardHeader className="space-y-1.5 pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="text-base">{selected.title}</CardTitle>
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-xs font-medium",
                      selected.status === "WAITING_CLIENT"
                        ? "bg-amber-50 text-amber-800"
                        : selected.status === "ANSWERED"
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-muted text-muted-foreground"
                    )}
                  >
                    {clientConversationStatusLabel(selected.status)}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">
                  پروژهٔ {selected.projectName} · مسئول ارتباط: {selected.pmName}
                </p>
                {selected.decision && DECISION_LABELS[selected.decision] && (
                  <p className="text-xs font-medium text-primary">
                    نتیجهٔ بررسی: {DECISION_LABELS[selected.decision]}
                    {selected.decidedAt ? ` — ${formatDateTime(selected.decidedAt)}` : ""}
                  </p>
                )}
              </CardHeader>
              <CardContent>
                <div className="max-h-[45vh] space-y-3 overflow-y-auto border-b pb-4">
                  {selected.messages.map((m) => (
                    <div key={m.id} className={cn("flex", m.mine ? "justify-start" : "justify-end")}>
                      <div
                        className={cn(
                          "max-w-[85%] rounded-md border p-3",
                          m.mine
                            ? "border-primary/15 bg-brand-soft/75"
                            : "border-border/70 bg-muted/65"
                        )}
                      >
                        <div className="mb-1 flex items-center gap-2 text-xs text-muted-foreground">
                          <span className="font-semibold text-foreground">{m.authorName}</span>
                          <span className="tabular-nums">{formatDateTime(m.createdAt)}</span>
                        </div>
                        <p className="whitespace-pre-wrap text-sm leading-6">{m.body}</p>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="pt-4">
                  <ConversationReply
                    projectId={selected.projectId}
                    conversationId={selected.id}
                    status={selected.status}
                    type={selected.type}
                    canManage={false}
                    participants={[{ name: selected.pmName, role: "OWNER" }]}
                  />
                </div>
              </CardContent>
            </Card>
          ) : (
            <EmptyState
              icon={<MessagesSquare className="h-5 w-5 text-muted-foreground" />}
              title="گفت‌وگویی انتخاب نشده"
              description="از فهرست کنار، یک گفت‌وگو را باز کنید یا با فرم «پیام به مسئول پروژه» گفت‌وگوی جدیدی شروع کنید."
            />
          )}
        </div>
      </div>
    </div>
  );
}
