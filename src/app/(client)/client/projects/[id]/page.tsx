// BDR-169-37 (v1.6.9): صفحهٔ پروژه در نمای کارفرما
// دقیقاً ۴ بخش به همین ترتیب: «وضعیت کلی»، «نقاط عطف»، «اسناد منتشرشده»،
// «درخواست‌ها و پاسخ‌ها». بدون گفت‌وگوهای داخلی، گزارش روزانه یا جزئیات ریز فعالیت.
// درصد پیشرفت همان تعریف تب «خلاصه» پروژه است (BDR-17) و وضعیت‌ها به زبان ساده‌اند.

import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { FileText, Flag, Inbox, Send } from "lucide-react";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { requireProjectAccess } from "@/lib/access";
import { ClientProjectHeader } from "@/components/app/client/client-project-header";
import { ClientMilestones } from "@/components/app/client/client-milestones";
import { ClientDocuments, type ClientDocItem } from "@/components/app/client/client-documents";
import { ClientRequests } from "@/components/app/client/client-requests";
import {
  clientProjectStatusLabel,
  firstSentence,
} from "@/components/app/client/client-view-helpers";
import { QuickRequestForm } from "@/components/app/quick-request-form";
import { ProgressBar } from "@/components/app/progress-bar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { calcProgress, DOCUMENT_CATEGORIES } from "@/lib/constants";
import { computeProjectTaskProgress } from "@/lib/dashboard-helpers";
import { deadlineLabel, faNum, formatDate, formatPercent } from "@/lib/format";

export const metadata: Metadata = { title: "پروژه" };

export default async function ClientProjectPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    tab?: string;
    section?: string;
    c?: string;
    idea?: string;
  }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const user = await requireUser();
  const access = await requireProjectAccess(id, user);
  // نقش‌های قدیمی ذی‌نفع/مشاهده‌گر (پیش از مهاجرت ۱.۶.۶) نمای امن اختصاصی خود را می‌بینند
  const rawAccessRole = access.role as string;
  if (rawAccessRole === "STAKEHOLDER" || rawAccessRole === "VIEWER") notFound();

  // پیوندهای قدیمی به گفت‌وگوها/گفت‌وگوی گروهی به جریان پیام‌ها یا درخواست‌ها هدایت می‌شوند
  if (sp.tab === "chat") {
    redirect(`/client/messages?project=${id}`);
  }
  if (sp.tab === "conversations") {
    if (sp.section === "ideas" || sp.idea) {
      redirect(`/client/projects/${id}#requests`);
    }
    redirect(`/client/messages?project=${id}${sp.c ? `&c=${encodeURIComponent(sp.c)}` : ""}`);
  }

  const project = await db.project.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      status: true,
      phase: true,
      color: true,
      deadline: true,
      owner: { select: { name: true } },
      tasks: {
        where: { isPrivate: false },
        select: { status: true, type: true, parentTaskId: true, isPrivate: true },
      },
      milestones: {
        where: { isPrivate: false },
        orderBy: [{ dueDate: "asc" }, { position: "asc" }],
        select: { id: true, title: true, dueDate: true, status: true },
      },
      projectUpdates: {
        where: { isPublished: true },
        orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
        take: 1,
        select: { summary: true, publishedAt: true, createdAt: true },
      },
      // BDR-15 (P0): کارفرما فقط نسخه‌های منتشرشده را می‌بیند — نه پیش‌نویس‌ها؛
      // نه حتی به شمارنده. اسناد بایگانی‌شده هم در نمای کارفرما فهرست نمی‌شوند.
      documents: {
        where: { isPublished: true, status: { not: "ARCHIVED" } },
        orderBy: { type: "asc" },
        select: {
          id: true,
          title: true,
          category: true,
          type: true,
          versions: {
            where: { publishedAt: { not: null } },
            orderBy: { publishedAt: "desc" },
            take: 1,
            select: {
              id: true,
              versionNumber: true,
              changeSummary: true,
              content: true,
              publishedAt: true,
              fileAttachment: { select: { id: true, originalName: true } },
            },
          },
        },
      },
      ideas: {
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          title: true,
          body: true,
          requestType: true,
          status: true,
          createdAt: true,
          updatedAt: true,
          developerNote: true,
          clientReply: true,
        },
      },
    },
  });

  if (!project) notFound();

  // همان شمارش تب «خلاصه» پروژه برای کارفرما (BDR-17) — سپس درصد با calcProgress
  const progressCounts = computeProjectTaskProgress(project.tasks, { forClient: true });
  const percent = calcProgress(progressCounts);

  const latestUpdate = project.projectUpdates[0] ?? null;
  const latestSummary = latestUpdate ? firstSentence(latestUpdate.summary) : "";

  const statusLabel = clientProjectStatusLabel(project.status, project.phase);
  const dl = deadlineLabel(project.deadline);

  function resolveCategoryLabel(category: string, type: string): string {
    const raw = (category || type || "PRD").toUpperCase();
    const key =
      raw === "TECHNICAL" || raw === "CODE_STRUCTURE"
        ? "TECHNICAL"
        : raw === "PRODUCT" || raw === "BLUEPRINT"
          ? "PRODUCT"
          : "PRD";
    return DOCUMENT_CATEGORIES[key].short;
  }

  const clientDocuments: ClientDocItem[] = project.documents
    .map((d) => {
      const latest = d.versions[0];
      if (!latest) return null;
      return {
        id: d.id,
        title: d.title,
        categoryLabel: resolveCategoryLabel(d.category, d.type),
        latestVersionId: latest.id,
        versionNumber: latest.versionNumber,
        publishedAt: latest.publishedAt,
        changeSummary: latest.changeSummary,
        content: latest.content,
        fileUrl: latest.fileAttachment ? `/api/files/${latest.fileAttachment.id}` : null,
        fileName: latest.fileAttachment?.originalName ?? null,
      } satisfies ClientDocItem;
    })
    .filter((d): d is ClientDocItem => d !== null);

  return (
    <div>
      <nav
        aria-label="مسیر صفحه"
        className="mb-3 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground sm:mb-4"
      >
        <Link href="/client" className="font-medium transition-colors hover:text-primary">
          پروژه‌های من
        </Link>
        <span aria-hidden="true">/</span>
        <span className="truncate font-semibold text-foreground">{project.name}</span>
      </nav>

      <ClientProjectHeader
        projectId={project.id}
        name={project.name}
        statusLabel={statusLabel}
        color={project.color}
        ownerName={project.owner?.name ?? null}
        deadline={project.deadline}
        deadlineText={dl.text}
      />

      <div className="space-y-5">
        {/* ——— بخش ۱: وضعیت کلی ——— */}
        <Card id="status" className="scroll-mt-24">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">وضعیت کلی</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-muted-foreground">میزان پیشرفت</span>
                <span className="font-semibold tabular-nums">
                  {percent === null ? "هنوز برنامه‌ای اعلام نشده" : formatPercent(percent)}
                </span>
              </div>
              <ProgressBar value={percent ?? 0} label="میزان پیشرفت" />
              <p className="text-xs text-muted-foreground">
                {percent === null
                  ? "مدیر پروژه در حال برنامه‌ریزی کارهای این پروژه است."
                  : `${faNum(progressCounts.done)} مورد از ${faNum(progressCounts.active)} مورد برنامهٔ کار تکمیل شده است.`}
              </p>
            </div>

            <div className="rounded-[10px] border border-border/70 bg-muted/35 p-3.5">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-primary">
                <Inbox className="h-3.5 w-3.5" aria-hidden="true" />
                خلاصهٔ آخرین گزارش
              </p>
              {latestUpdate ? (
                <>
                  <p className="mt-1.5 text-sm leading-6">{latestSummary}</p>
                  <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                    منتشرشده در {formatDate(latestUpdate.publishedAt ?? latestUpdate.createdAt)}
                  </p>
                </>
              ) : (
                <p className="mt-1.5 text-xs text-muted-foreground">
                  هنوز گزارشی برای شما منتشر نشده است.
                </p>
              )}
            </div>
          </CardContent>
        </Card>

        {/* ——— بخش ۲: نقاط عطف ——— */}
        <Card id="milestones" className="scroll-mt-24">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Flag className="h-4 w-4 text-primary" aria-hidden="true" />
              نقاط عطف
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ClientMilestones milestones={project.milestones} />
          </CardContent>
        </Card>

        {/* ——— بخش ۳: اسناد منتشرشده ——— */}
        <Card id="documents" className="scroll-mt-24">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <FileText className="h-4 w-4 text-primary" aria-hidden="true" />
              اسناد منتشرشده
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ClientDocuments documents={clientDocuments} />
          </CardContent>
        </Card>

        {/* ——— بخش ۴: درخواست‌ها و پاسخ‌ها ——— */}
        <Card id="requests" className="scroll-mt-24">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Send className="h-4 w-4 text-primary" aria-hidden="true" />
              درخواست‌ها و پاسخ‌ها
            </CardTitle>
            <p className="text-sm text-muted-foreground">
              مشکل، تغییر یا سؤال خود را بنویسید؛ مدیر پروژه آن را بررسی می‌کند و نتیجه را همین‌جا
              می‌بینید.
            </p>
          </CardHeader>
          <CardContent className="space-y-5">
            <QuickRequestForm projects={[{ id: project.id, name: project.name }]} />
            <ClientRequests
              projectId={project.id}
              requests={project.ideas.map((idea) => ({
                id: idea.id,
                title: idea.title,
                body: idea.body,
                requestType: idea.requestType,
                status: idea.status,
                createdAt: idea.createdAt,
                updatedAt: idea.updatedAt,
                response: idea.developerNote,
                clientReply: idea.clientReply,
              }))}
            />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
