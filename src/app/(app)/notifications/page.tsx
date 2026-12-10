import type { Metadata } from "next";
import Link from "next/link";
import {
  AtSign,
  Bell,
  CircleCheck,
  FileText,
  Flag,
  MessageCircle,
  ShieldCheck,
  Tag,
  UserPlus,
  type LucideIcon,
} from "lucide-react";
import { requireUser } from "@/lib/session";
import { db } from "@/lib/db";
import { getUserProjectScopes } from "@/lib/access";
import { can } from "@/lib/project-roles";
import { PAGE_SUBTITLES } from "@/lib/constants";
import { PageHeader } from "@/components/app/page-header";
import { EmptyState } from "@/components/app/empty-state";
import { MarkAllReadButton } from "@/components/app/mark-all-read";
import { NotificationLinkButton } from "@/components/app/notification-link-button";
import { MarkReadButton } from "@/components/app/mark-read-button";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  NOTIFICATION_TYPE_LABELS,
  notificationCategory,
  type NotificationCategory,
} from "@/lib/notification-prefs";
import { faNum, formatRelative } from "@/lib/format";
import type { Notification } from "@prisma/client";

export const metadata: Metadata = { title: "اعلان‌ها" };

// BDR-169-23 §6: آیکون نوع اعلان در هر ردیف
const TYPE_ICONS: Record<string, LucideIcon> = {
  MENTIONED: AtSign,
  MESSAGE_SENT: MessageCircle,
  DM_RECEIVED: MessageCircle,
  CLIENT_REPLIED: MessageCircle,
  CONVERSATION_CREATED: MessageCircle,
  DOC_PUBLISHED: FileText,
  DOCUMENT_PUBLISHED: FileText,
  DOCUMENT_CREATED: FileText,
  DOCUMENT_VERSION_CREATED: FileText,
  DOCUMENT_RESTORED: FileText,
  RELEASE_PUBLISHED: Tag,
  RELEASE_CREATED: Tag,
  RELEASE_UPDATED: Tag,
  MILESTONE_NEAR: Flag,
  MILESTONE_APPROVED: Flag,
  MILESTONE_COMPLETED: Flag,
  MILESTONE_CREATED: Flag,
  MILESTONE_UPDATED: Flag,
  ACCOUNT_ACTIVATED: ShieldCheck,
  INVITE_ACCEPT_SUCCEEDED: ShieldCheck,
  MEMBER_ADDED: UserPlus,
  MEMBER_JOINED: UserPlus,
  ADDED_TO_PROJECT: UserPlus,
  TASK_ASSIGNED: CircleCheck,
};

const CATEGORY_TABS: {
  key: NotificationCategory;
  label: string;
  description: string;
}[] = [
  {
    key: "mine",
    label: "مربوط به من",
    description: "منشن، واگذاری وظیفه، درخواست اصلاح روی کار شما و پاسخ به درخواست شما.",
  },
  {
    key: "projects",
    label: "پروژه‌های من",
    description: "تغییر وضعیت، انتشار سند، نقطهٔ عطف و گزارش در پروژه‌های شما.",
  },
  {
    key: "system",
    label: "سامانه",
    description: "تغییر نقش، عضویت و امنیت حساب.",
  },
];

function buildHref(params: { tab?: string; filter?: string }): string {
  const sp = new URLSearchParams();
  if (params.tab && params.tab !== "mine") sp.set("tab", params.tab);
  if (params.filter === "unread") sp.set("filter", "unread");
  const qs = sp.toString();
  return qs ? `/notifications?${qs}` : "/notifications";
}

type Row = {
  key: string;
  items: Notification[];
  newest: Notification;
  unread: boolean;
};

/**
 * BDR-169-23 §3: اعلان‌های هم‌نوع روی یک موجودیت (کلید = نوع + لینک) در بازهٔ ۱۰ دقیقه
 * در یک ردیف تجمیع می‌شوند؛ با بازکردن ردیف، جزئیات دیده می‌شود.
 */
function aggregateRows(items: Notification[]): Row[] {
  const rows: Row[] = [];
  const TEN_MIN = 10 * 60 * 1000;
  for (const n of items) {
    const groupKey = `${n.type}::${n.link || n.title}`;
    const open = rows.find(
      (r) =>
        r.key === groupKey &&
        r.newest.createdAt.getTime() - n.createdAt.getTime() <= TEN_MIN
    );
    if (open) {
      open.items.push(n);
      open.unread = open.unread || !n.isRead;
    } else {
      rows.push({ key: groupKey, items: [n], newest: n, unread: !n.isRead });
    }
  }
  return rows;
}

export default async function NotificationsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; filter?: string }>;
}) {
  const user = await requireUser();
  const sp = await searchParams;
  const tab = (["mine", "projects", "system"] as const).includes(
    sp.tab as NotificationCategory
  )
    ? (sp.tab as NotificationCategory)
    : "mine";
  const unreadOnly = sp.filter === "unread";

  const [items, projectScopes] = await Promise.all([
    db.notification.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 150,
    }),
    getUserProjectScopes(user.id),
  ]);
  const scopeProjectIds = new Set(projectScopes.map((s) => s.projectId));

  const projectNames = await db.project.findMany({
    where: { id: { in: items.map((n) => n.projectId).filter((x): x is string => !!x) } },
    select: { id: true, name: true },
  });
  const projectNameById = new Map(projectNames.map((p) => [p.id, p.name]));

  const counts = { mine: 0, projects: 0, system: 0 };
  const unreadCounts = { mine: 0, projects: 0, system: 0 };
  for (const n of items) {
    const cat = notificationCategory(n.type);
    counts[cat] += 1;
    if (!n.isRead) unreadCounts[cat] += 1;
  }

  const visible = items.filter((n) => {
    if (notificationCategory(n.type) !== tab) return false;
    if (unreadOnly && n.isRead) return false;
    return true;
  });

  const rows = aggregateRows(visible);
  const isStakeholderOnly =
    (projectScopes.length > 0 &&
      !projectScopes.some((scope) => can(scope.role, "manageContent"))) ||
    (projectScopes.length === 0 && user.role === "CLIENT");

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader
        title="اعلان‌ها"
        description={PAGE_SUBTITLES.notifications}
        actions={unreadCounts[tab] > 0 ? <MarkAllReadButton /> : undefined}
      />

      <div className="rounded-2xl border border-primary/25 bg-primary/5 px-4 py-3 text-xs leading-6">
        «اعلان‌ها» فقط خبر رویدادهاست. کارهایی که باید خودتان انجام دهید، در
        <Link
          href="/dashboard#action-center"
          className="mx-1 rounded font-semibold text-primary underline decoration-primary/40 underline-offset-4 hover:decoration-primary"
        >
          اقدام‌های من (داشبورد)
        </Link>
        دنبال می‌شوند و با خواندن اعلان از صف خارج نمی‌شوند.
      </div>

      {/* BDR-169-23 §1: سه دسته با لینک جدا؛ دسته‌های غیرفعال با نقطهٔ خوانده‌نشده */}
      <nav className="flex flex-wrap items-center gap-2" aria-label="دسته‌بندی اعلان‌ها">
        {CATEGORY_TABS.map((t) => (
          <Button
            key={t.key}
            asChild
            size="sm"
            variant={tab === t.key ? "default" : "outline"}
          >
            <Link
              href={buildHref({ tab: t.key, filter: unreadOnly ? "unread" : undefined })}
              aria-current={tab === t.key ? "page" : undefined}
              className="gap-1.5"
            >
              {t.label}
              <span className="tabular-nums">({faNum(counts[t.key])})</span>
              {tab !== t.key && unreadCounts[t.key] > 0 && (
                <span
                  aria-label={`${faNum(unreadCounts[t.key])} مورد خوانده‌نشده`}
                  className="inline-block h-2 w-2 rounded-full bg-primary"
                />
              )}
            </Link>
          </Button>
        ))}
        <Button asChild size="sm" variant={unreadOnly ? "default" : "outline"}>
          <Link href={buildHref({ tab, filter: unreadOnly ? undefined : "unread" })}>
            خوانده‌نشده ({faNum(unreadCounts[tab])})
          </Link>
        </Button>
      </nav>

      {/* BDR-169-19 §5: اعلام تعداد نتایج برای صفحه‌خوان */}
      <p aria-live="polite" className="sr-only">
        {faNum(rows.length)} اعلان نمایش داده می‌شود.
      </p>

      {rows.length === 0 ? (
        <EmptyState
          icon={<Bell className="h-5 w-5 text-muted-foreground" />}
          title={
            unreadOnly ? "اعلان خوانده‌نشده‌ای در این دسته ندارید" : "اعلانی در این دسته نیست"
          }
          description={
            tab === "mine"
              ? "منشن‌ها و کارهای واگذارشده همیشه اعلان می‌شوند؛ به محض ثبت، همین‌جا می‌بینید."
              : "وقتی رویدادی از این دسته ثبت شود، اینجا خبردار می‌شوید."
          }
          action={
            <Button variant="outline" asChild>
              {unreadOnly ? (
                <Link href={buildHref({ tab })}>نمایش همهٔ این دسته</Link>
              ) : isStakeholderOnly ? (
                <Link href="/client">بازگشت به پروژه‌ها</Link>
              ) : (
                <Link href="/dashboard">بازگشت به نمای کلی</Link>
              )}
            </Button>
          }
        />
      ) : (
        <div className="space-y-2">
          {rows.map((row) => {
            const n = row.newest;
            const Icon = TYPE_ICONS[n.type] ?? Bell;
            const hasAccess = !n.projectId || scopeProjectIds.has(n.projectId);
            const aggregated = row.items.length > 1;

            return (
              <Card
                key={row.key}
                className={row.unread ? "border-primary/30" : "border-border/80"}
              >
                <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex min-w-0 items-start gap-3">
                    <span
                      className={
                        row.unread
                          ? "mt-0.5 shrink-0 rounded-full bg-primary/10 p-1.5 text-primary"
                          : "mt-0.5 shrink-0 rounded-full bg-muted p-1.5 text-muted-foreground"
                      }
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {aggregated ? (
                          <details className="min-w-0">
                            <summary className="cursor-pointer list-none text-sm font-medium marker:hidden">
                              {faNum(row.items.length)} رویداد — {n.title}
                              <span className="mr-1 text-xs text-muted-foreground">
                                (بازکردن جزئیات)
                              </span>
                            </summary>
                            <ul className="mt-2 space-y-1.5 border-r border-border pr-3">
                              {row.items.map((it) => (
                                <li key={it.id} className="text-xs text-muted-foreground">
                                  <span className="font-medium text-foreground">{it.title}</span>
                                  {" · "}
                                  {formatRelative(it.createdAt)}
                                </li>
                              ))}
                            </ul>
                          </details>
                        ) : (
                          <p className="text-sm font-medium">{n.title}</p>
                        )}
                        <span className="text-xs text-muted-foreground">
                          {NOTIFICATION_TYPE_LABELS[n.type] ?? n.type}
                        </span>
                        {n.projectId && projectNameById.has(n.projectId) && (
                          <span className="text-xs text-muted-foreground">
                            · {projectNameById.get(n.projectId)}
                          </span>
                        )}
                      </div>
                      {n.body && !aggregated && (
                        <p className="line-clamp-2 text-sm text-muted-foreground">{n.body}</p>
                      )}
                      <p className="text-xs text-muted-foreground tabular-nums">
                        {formatRelative(n.createdAt)}
                      </p>
                      {/* BDR-169-23 §7: اعلان موجودیتِ خارج از دسترس می‌ماند ولی لینک ندارد */}
                      {!hasAccess && (
                        <p className="text-xs font-medium text-feedback-warning">
                          دیگر به این مورد دسترسی ندارید.
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {row.unread && !aggregated && <MarkReadButton id={n.id} />}
                    {n.link && hasAccess && (
                      <NotificationLinkButton id={n.id} href={n.link} isRead={n.isRead} />
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
