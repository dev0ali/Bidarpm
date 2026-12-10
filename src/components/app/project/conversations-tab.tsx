import Link from "next/link";
import { CalendarClock, CheckCircle2, ListTodo, MessagesSquare } from "lucide-react";
import { ConversationCreateDialog } from "@/components/app/project/conversation-create";
import { ConversationReply } from "@/components/app/project/conversation-reply";
import { ConversationAiSummary } from "@/components/app/project/conversation-ai-summary";
import { CopyLinkButton } from "@/components/app/copy-link-button";
import { StatusBadge } from "@/components/app/status-badge";
import { EmptyState } from "@/components/app/empty-state";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { CONVERSATION_STATUS, CONVERSATION_TYPE } from "@/lib/constants";
import { formatDate, formatDateTime, faNum } from "@/lib/format";
import { getConversationTurn } from "@/lib/workflow-helpers";

const DECISION_TEXT: Record<string, { label: string; cls: string }> = {
  APPROVED: { label: "تأییدشده توسط ناظر / مدیر", cls: "bg-emerald-50 text-emerald-800 border-emerald-200" },
  NEEDS_CHANGES: { label: "نیاز به اصلاح دارد", cls: "bg-amber-50 text-amber-800 border-amber-200" },
  HAS_QUESTION: { label: "نیاز به توضیح دارد", cls: "bg-sky-50 text-sky-800 border-sky-200" },
};

export function ConversationsTab({
  projectId,
  currentUserId,
  conversations,
  selectedId,
  canManage = true,
  tasks = [],
  participants = [],
}: {
  projectId: string;
  currentUserId: string;
  canManage?: boolean;
  tasks?: { id: string; title: string }[];
  participants?: { name: string; role: string }[];
  conversations: {
    id: string;
    title: string;
    status: string;
    type: string;
    taskId?: string | null;
    dueDate?: Date | null;
    decision?: string;
    decisionByName?: string;
    decidedAt?: Date | null;
    updatedAt: Date;
    createdBy?: { role: string } | null;
    _count: { messages: number };
    messages: {
      id: string;
      body: string;
      createdAt: Date;
      author: { id: string; name: string; role: string };
    }[];
  }[];
  selectedId?: string;
}) {
  const selected = conversations.find((c) => c.id === selectedId) ?? conversations[0] ?? null;

  const selectedTurn = selected
    ? getConversationTurn({
        status: selected.status,
        createdByRole: selected.createdBy?.role ?? null,
        lastMessageAuthorRole:
          selected.messages[selected.messages.length - 1]?.author.role ?? null,
      })
    : null;
  const selectedLastMsg = selected?.messages[selected.messages.length - 1] ?? null;
  const selectedDecision =
    selected?.decision && DECISION_TEXT[selected.decision]
      ? DECISION_TEXT[selected.decision]
      : null;
  const selectedLinkedTask = selected?.taskId
    ? tasks.find((t) => t.id === selected.taskId) ?? null
    : null;

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="lg:col-span-1">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold">موضوع‌ها</h2>
          <ConversationCreateDialog projectId={projectId} canManage={canManage} tasks={tasks} />
        </div>
        {conversations.length === 0 ? (
          <EmptyState
            title="هنوز موضوعی نیست"
            description="برای پرسیدن سؤال یا گرفتن تأیید، یک موضوع بسازید."
          />
        ) : (
          <div className="space-y-2">
            {conversations.map((c) => {
              const st = CONVERSATION_STATUS[c.status as keyof typeof CONVERSATION_STATUS];
              const lastMsg = c.messages[c.messages.length - 1] ?? null;
              const turn = getConversationTurn({
                status: c.status,
                createdByRole: c.createdBy?.role ?? null,
                lastMessageAuthorRole: lastMsg?.author.role ?? null,
              });
              return (
                <Link
                  key={c.id}
                  href={`?tab=conversations&c=${c.id}`}
                  className={`block rounded-xl border p-3.5 transition-colors hover:border-primary/25 hover:bg-muted/45 ${
                    selected?.id === c.id
                      ? "border-primary bg-brand-soft/45 shadow-2xs"
                      : "border-border/80 bg-card"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="line-clamp-1 text-sm font-semibold">{c.title}</span>
                    <StatusBadge label={st?.label ?? c.status} color={st?.color ?? ""} />
                  </div>
                  {lastMsg?.body && (
                    <p className="mt-1 line-clamp-1 text-xs text-muted-foreground">
                      {lastMsg.body}
                    </p>
                  )}
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs">
                    <span
                      className={`rounded-full px-2 py-0.5 font-medium ${
                        turn.turn === "CLIENT"
                          ? "bg-amber-50 text-amber-800"
                          : turn.turn === "DEVELOPER"
                            ? "bg-brand-soft text-brand-primary"
                            : "bg-muted text-muted-foreground"
                      }`}
                    >
                      {turn.label}
                    </span>
                    <span className="text-muted-foreground tabular-nums">
                      {CONVERSATION_TYPE[c.type as keyof typeof CONVERSATION_TYPE]?.label} ·{" "}
                      {faNum(c._count.messages)} پیام · {formatDateTime(c.updatedAt)}
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>

      <div className="lg:col-span-2">
        {selected && selectedTurn ? (
          <Card>
            <CardHeader className="space-y-2 pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="text-base">{selected.title}</CardTitle>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge
                    variant="outline"
                    className={
                      selectedTurn.turn === "CLIENT"
                        ? "border-amber-300 bg-amber-50 text-amber-800"
                        : selectedTurn.turn === "DEVELOPER"
                          ? "border-brand-primary/30 bg-brand-soft text-brand-primary"
                          : ""
                    }
                  >
                    {selectedTurn.label}
                  </Badge>
                  <Badge variant="outline">
                    {CONVERSATION_STATUS[selected.status as keyof typeof CONVERSATION_STATUS]?.label}
                  </Badge>
                  {canManage && (
                    <CopyLinkButton
                      path={`/projects/${projectId}?tab=conversations&c=${selected.id}`}
                      label="کپی لینک گفت‌وگو"
                    />
                  )}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                <span>
                  نوع: {CONVERSATION_TYPE[selected.type as keyof typeof CONVERSATION_TYPE]?.label}
                </span>
                {selectedLinkedTask && (
                  <Link
                    href={`?tab=tasks&task=${selectedLinkedTask.id}`}
                    className="inline-flex items-center gap-1 text-primary hover:underline"
                  >
                    <ListTodo className="h-3.5 w-3.5" />
                    وظیفهٔ مرتبط: {selectedLinkedTask.title}
                  </Link>
                )}
                {selectedLastMsg && (
                  <span className="tabular-nums">
                    آخرین پاسخ: {selectedLastMsg.author.name} ({formatDateTime(selectedLastMsg.createdAt)})
                  </span>
                )}
                {selected.dueDate && (
                  <span className="inline-flex items-center gap-1 text-amber-700 tabular-nums">
                    <CalendarClock className="h-3.5 w-3.5" />
                    پاسخ مورد انتظار تا {formatDate(selected.dueDate)}
                  </span>
                )}
              </div>
              {selectedDecision && (
                <div
                  className={`flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${selectedDecision.cls}`}
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>
                    <strong>{selectedDecision.label}</strong>
                    {selected.decisionByName ? ` توسط ${selected.decisionByName}` : ""}
                    {selected.decidedAt ? ` در ${formatDateTime(selected.decidedAt)}` : ""}
                  </span>
                </div>
              )}
              {canManage && (
                <ConversationAiSummary
                  projectId={projectId}
                  conversationId={selected.id}
                  messageCount={selected.messages.length}
                />
              )}
            </CardHeader>
            <CardContent className="pt-4">
              <div className="max-h-[45vh] space-y-3.5 overflow-y-auto border-b pb-4">
                {selected.messages.map((m) => {
                  const mine = m.author.id === currentUserId;
                  return (
                    <div key={m.id} className={`flex ${mine ? "justify-start" : "justify-end"}`}>
                      <div
                        className={`max-w-[85%] rounded-2xl border p-3.5 ${
                          mine
                            ? "border-primary/15 bg-brand-soft/75"
                            : "border-border/70 bg-muted/65"
                        }`}
                      >
                        <div className="mb-1 flex items-center gap-2 text-xs text-muted-foreground">
                          <span className="font-semibold text-foreground">{m.author.name}</span>
                          <span className="tabular-nums">{formatDateTime(m.createdAt)}</span>
                          {m.author.role === "CLIENT" && <Badge variant="outline">ناظر</Badge>}
                        </div>
                        <p className="whitespace-pre-wrap text-sm leading-6">{m.body}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="pt-4">
                <ConversationReply
                  projectId={projectId}
                  conversationId={selected.id}
                  status={selected.status}
                  type={selected.type}
                  canManage={canManage}
                  participants={participants}
                />
              </div>
            </CardContent>
          </Card>
        ) : (
          <EmptyState
            icon={<MessagesSquare className="h-5 w-5" />}
            title="موضوعی انتخاب نشده"
            description="از فهرست یک موضوع را باز کنید یا موضوع جدید بسازید."
          />
        )}
      </div>
    </div>
  );
}
