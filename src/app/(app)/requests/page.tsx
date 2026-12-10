import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, Inbox, MessageSquare, Sparkles } from "lucide-react";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { getUserProjectScopes } from "@/lib/access";
import { can } from "@/lib/project-roles";
import { countUnreadMessages } from "@/lib/chat-unread";
import { IDEA_STATUS, CONVERSATION_STATUS, REQUEST_TYPE, PAGE_SUBTITLES } from "@/lib/constants";
import { faNum, formatRelative } from "@/lib/format";
import { PageHeader } from "@/components/app/page-header";
import { StatusBadge } from "@/components/app/status-badge";
import { EmptyState } from "@/components/app/empty-state";
import { MessagesPanel } from "@/components/app/messages-panel";
import { QuickRequestForm } from "@/components/app/quick-request-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "صندوق و پیام‌ها" };

/**
 * BDR-169-52: مقصد واحد «صندوق و پیام‌ها» با دو تب:
 *  - «درخواست‌ها و گفت‌وگوها» = محتوای پیشین /requests
 *  - «پیام خصوصی» = محتوای پیشین /messages
 * دادهٔ درخواست رسمی از پیام خصوصی جدا می‌ماند؛ فقط مقصد ناوبری یکی است.
 */
export default async function RequestsHubPage({
  searchParams,
}: {
  searchParams: Promise<{
    filter?: string;
    tab?: string;
    room?: string;
    new?: string;
  }>;
}) {
  const user = await requireUser();
  const scopes = await getUserProjectScopes(user.id);
  const requestScopes = scopes.filter((scope) => can(scope.role, "manageContent"));
  if (
    (scopes.length > 0 && requestScopes.length === 0) ||
    (scopes.length === 0 && user.role === "CLIENT")
  ) {
    redirect("/client");
  }
  const sp = await searchParams;
  const tab = sp.tab === "messages" ? "messages" : "requests";
  const filter = sp.filter || "ALL";

  // BDR-169-69 §3 (v1.6.9.8): شمارندهٔ جدا برای هر تب —
  // درخواست‌های منتظر اقدام (رسمی) و پیام‌های خوانده‌نشده (خصوصی).
  const unreadMessages = await countUnreadMessages(user.id);

  const projects = await db.project.findMany({
    where: {
      status: { not: "ARCHIVED" },
      id: { in: requestScopes.map((scope) => scope.projectId) },
    },
    select: { id: true, name: true, color: true },
  });

  const projectIds = projects.map((p) => p.id);
  const projectMap = new Map(projects.map((p) => [p.id, p]));

  const [ideas, conversations] = projectIds.length
    ? await Promise.all([
        db.idea.findMany({
          where: {
            projectId: { in: projectIds },
            status: { in: ["NEW", "REVIEWING", "NEEDS_INFO", "ACCEPTED"] },
          },
          orderBy: { updatedAt: "desc" },
          include: {
            createdBy: { select: { name: true, role: true } },
          },
        }),
        db.conversation.findMany({
          where: {
            projectId: { in: projectIds },
            status: { in: ["OPEN", "WAITING_CLIENT", "ANSWERED"] },
          },
          orderBy: { updatedAt: "desc" },
          include: {
            createdBy: { select: { name: true, role: true } },
            _count: { select: { messages: true } },
          },
        }),
      ])
    : [[], []];

  const filteredIdeas =
    filter === "NEW"
      ? ideas.filter((i) => i.status === "NEW")
      : filter === "NEEDS_INFO"
        ? ideas.filter((i) => i.status === "NEEDS_INFO")
        : ideas;

  const filterLinks = [
    { id: "ALL", label: `همه بازها (${faNum(ideas.length)})`, href: "/requests" },
    {
      id: "NEW",
      label: `درخواست جدید (${faNum(ideas.filter((i) => i.status === "NEW").length)})`,
      href: "/requests?filter=NEW",
    },
    {
      id: "NEEDS_INFO",
      label: `نیازمند تکمیل (${faNum(ideas.filter((i) => i.status === "NEEDS_INFO").length)})`,
      href: "/requests?filter=NEEDS_INFO",
    },
    {
      id: "CONVS",
      label: `گفت‌وگوهای باز (${faNum(conversations.length)})`,
      href: "/requests?filter=CONVS",
    },
  ];

  // BDR-169-52 §3: «درخواست سریع» پیشین /inbox به‌صورت دکمه داخل تب درخواست‌ها
  const showQuickRequest = sp.new === "1" && tab === "requests";
  const memberships = showQuickRequest
    ? await db.projectMember.findMany({
        where: { userId: user.id, isActive: true, projectId: { in: projectIds } },
        select: { project: { select: { id: true, name: true } } },
      })
    : [];

  return (
    <div className="space-y-6">
      <PageHeader
        group="work"
        scope="صندوق یکپارچه · همهٔ پروژه‌ها"
        title={tab === "messages" ? "پیام‌رسان خصوصی" : "صندوق درخواست‌ها و گفت‌وگوهای باز"}
        description={
          tab === "messages"
            ? PAGE_SUBTITLES.messages
            : "درخواست‌های در انتظار بررسی، گفت‌وگوهای باز و پیام‌های خصوصی در یک مقصد."
        }
        actions={
          tab === "requests" ? (
            <Button asChild size="sm" variant="outline" className="rounded-xl">
              <Link href="/requests?tab=requests&new=1">
                <Sparkles className="ml-1 h-4 w-4" aria-hidden="true" />
                درخواست سریع
              </Link>
            </Button>
          ) : undefined
        }
      />

      <div
        role="tablist"
        aria-label="بخش‌های صندوق و پیام‌ها"
        className="flex flex-wrap gap-1 rounded-2xl border border-border/90 bg-card p-1.5 shadow-[0_1px_2px_rgba(48,20,56,0.04)]"
      >
        <Link
          href="/requests"
          role="tab"
          aria-selected={tab === "requests"}
          className={cn(
            "flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-medium transition-colors",
            tab === "requests"
              ? "bg-primary text-primary-foreground shadow-xs"
              : "text-muted-foreground hover:bg-muted hover:text-foreground"
          )}
        >
          <Inbox className="h-4 w-4" aria-hidden="true" />
          درخواست‌ها و گفت‌وگوهای رسمی
          <span
            className={cn(
              "rounded-full px-2 py-0.5 text-[11px] font-semibold",
              tab === "requests" ? "bg-primary-foreground/20" : "bg-muted"
            )}
            dir="rtl"
          >
            {faNum(ideas.length + conversations.length)}
          </span>
        </Link>
        <Link
          href="/requests?tab=messages"
          role="tab"
          aria-selected={tab === "messages"}
          className={cn(
            "flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-medium transition-colors",
            tab === "messages"
              ? "bg-primary text-primary-foreground shadow-xs"
              : "text-muted-foreground hover:bg-muted hover:text-foreground"
          )}
        >
          <MessageSquare className="h-4 w-4" aria-hidden="true" />
          پیام خصوصی
          <span
            className={cn(
              "rounded-full px-2 py-0.5 text-[11px] font-semibold",
              tab === "messages" ? "bg-primary-foreground/20" : "bg-muted"
            )}
            dir="rtl"
          >
            {faNum(unreadMessages)}
          </span>
        </Link>
      </div>

      {/* BDR-169-69 §2: جملهٔ راهنمای هر تب — رسمی در تاریخچهٔ پروژه ثبت می‌شود، خصوصی نه. */}
      <p className="text-xs leading-6 text-muted-foreground">
        {tab === "requests"
          ? "درخواست‌ها و تصمیم‌هایی که در تاریخچهٔ پروژه ثبت می‌شوند."
          : "پیام دونفره؛ در تاریخچهٔ پروژه ثبت نمی‌شود."}
      </p>

      {tab === "messages" ? (
        <MessagesPanel userId={user.id} roomId={sp.room} />
      ) : (
        <>
          {showQuickRequest && (
            <Card>
              <CardContent className="p-4">
                <h2 className="mb-3 text-sm font-semibold">درخواست جدید</h2>
                <QuickRequestForm
                  projects={memberships.map((m) => ({ id: m.project.id, name: m.project.name }))}
                />
              </CardContent>
            </Card>
          )}

          <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-border/90 bg-card p-2 shadow-[0_1px_2px_rgba(48,20,56,0.04)]">
            {filterLinks.map((item) => (
              <Link
                key={item.id}
                href={item.href}
                className={cn(
                  "rounded-xl px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap",
                  filter === item.id
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
              >
                {item.label}
              </Link>
            ))}
          </div>

          {filter !== "CONVS" && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Sparkles className="h-4 w-4 text-primary" />
                  درخواست‌ها و پیشنهادهای باز
                </CardTitle>
              </CardHeader>
              <CardContent>
                {filteredIdeas.length === 0 ? (
                  <EmptyState
                    icon={<Inbox className="h-5 w-5" />}
                    title="درخواستی در این فیلتر وجود ندارد"
                    description="درخواست‌های جدید اعضای سازمان از پروژه‌های فعال اینجا جمع‌آوری می‌شوند."
                  />
                ) : (
                  <div className="divide-y">
                    {filteredIdeas.map((idea) => {
                      const proj = projectMap.get(idea.projectId);
                      const st = IDEA_STATUS[idea.status as keyof typeof IDEA_STATUS];
                      const rt =
                        REQUEST_TYPE[(idea.requestType ?? "FEATURE") as keyof typeof REQUEST_TYPE];
                      return (
                        <div
                          key={idea.id}
                          className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                              <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                                <span
                                  className="h-2 w-2 rounded-full"
                                  style={{ backgroundColor: proj?.color ?? "#53046c" }}
                                />
                                {proj?.name}
                              </span>
                              {rt && <StatusBadge label={rt.short} color={rt.color} />}
                              <StatusBadge label={st?.label ?? idea.status} color={st?.color ?? ""} />
                              <span className="tabular-nums">{formatRelative(idea.updatedAt)}</span>
                            </div>
                            <p className="text-sm font-medium text-foreground">{idea.title}</p>
                            {idea.body && (
                              <p className="line-clamp-1 text-xs text-muted-foreground">{idea.body}</p>
                            )}
                          </div>
                          <Button asChild size="sm" variant="outline" className="shrink-0 whitespace-nowrap">
                            <Link href={`/projects/${idea.projectId}?tab=conversations&section=ideas&idea=${idea.id}`}>
                              بررسی و تصمیم
                              <ArrowLeft className="mr-1 h-3.5 w-3.5" />
                            </Link>
                          </Button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {(filter === "ALL" || filter === "CONVS") && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base">
                  <MessageSquare className="h-4 w-4 text-primary" />
                  گفت‌وگوهای باز و منتظر پاسخ
                </CardTitle>
              </CardHeader>
              <CardContent>
                {conversations.length === 0 ? (
                  <p className="text-sm text-muted-foreground">گفت‌وگوی بازی وجود ندارد.</p>
                ) : (
                  <div className="divide-y">
                    {conversations.map((conv) => {
                      const proj = projectMap.get(conv.projectId);
                      const st =
                        CONVERSATION_STATUS[conv.status as keyof typeof CONVERSATION_STATUS];
                      return (
                        <div
                          key={conv.id}
                          className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                              <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                                <span
                                  className="h-2 w-2 rounded-full"
                                  style={{ backgroundColor: proj?.color ?? "#53046c" }}
                                />
                                {proj?.name}
                              </span>
                              <StatusBadge label={st?.label ?? conv.status} color={st?.color ?? ""} />
                              <span className="tabular-nums">
                                {faNum(conv._count.messages)} پیام · {formatRelative(conv.updatedAt)}
                              </span>
                            </div>
                            <p className="text-sm font-medium text-foreground">{conv.title}</p>
                          </div>
                          <Button asChild size="sm" variant="outline" className="shrink-0 whitespace-nowrap">
                            <Link href={`/projects/${conv.projectId}?tab=conversations&c=${conv.id}`}>
                              مشاهده گفت‌وگو
                              <ArrowLeft className="mr-1 h-3.5 w-3.5" />
                            </Link>
                          </Button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
