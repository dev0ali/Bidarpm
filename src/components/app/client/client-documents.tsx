"use client";

// BDR-169-37 (v1.6.9): اسناد منتشرشده در نمای کارفرما
// فقط آخرین نسخهٔ «منتشرشده» هر سند با تاریخ انتشار دیده می‌شود؛
// پیش‌نویس‌ها هرگز نمایش داده نمی‌شوند — نه حتی به‌شکل شمارنده.
// نشان «نسخهٔ جدید» تا نخستین بازدید کارفرما در همان مرورگر می‌ماند (BDR-169-37 §6).

import { useEffect, useState } from "react";
import { FileText, Sparkles } from "lucide-react";
import { EmptyState } from "@/components/app/empty-state";
import { Badge } from "@/components/ui/badge";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

export type ClientDocItem = {
  id: string;
  title: string;
  categoryLabel: string;
  /** شناسهٔ آخرین نسخهٔ منتشرشده — مبنای تشخیص «نسخهٔ جدید» */
  latestVersionId: string;
  versionNumber: string;
  publishedAt: Date | null;
  changeSummary: string;
  content: string;
  fileUrl: string | null;
  fileName: string | null;
};

export function ClientDocuments({ documents }: { documents: ClientDocItem[] }) {
  // BDR-169-37 §6: کلید «seen-doc-<id>» در حافظهٔ مرورگر؛ پس از نخستین بازدید
  // نشان حذف و نسخهٔ دیده‌شده ثبت می‌شود.
  const [newDocIds, setNewDocIds] = useState<Record<string, true> | null>(null);

  useEffect(() => {
    const fresh: Record<string, true> = {};
    for (const doc of documents) {
      try {
        if (localStorage.getItem(`seen-doc-${doc.id}`) !== doc.latestVersionId) {
          fresh[doc.id] = true;
        }
      } catch {
        // حافظهٔ مرورگر در دسترس نیست؛ بدون نشان ادامه می‌دهیم
      }
    }
    setNewDocIds(fresh);
    for (const doc of documents) {
      try {
        localStorage.setItem(`seen-doc-${doc.id}`, doc.latestVersionId);
      } catch {
        // نادیده گرفتن خطای ذخیره‌سازی
      }
    }
  }, [documents]);

  if (documents.length === 0) {
    return (
      <EmptyState
        icon={<FileText className="h-5 w-5 text-muted-foreground" />}
        title="سندی منتشر نشده است"
        description="وقتی مدیر پروژه سندی را برای شما منتشر کند، اینجا با تاریخ انتشار نمایش داده می‌شود."
      />
    );
  }

  return (
    <ul className="space-y-3">
      {documents.map((doc) => {
        const isNew = newDocIds?.[doc.id] === true;
        return (
          <li
            key={doc.id}
            className={cn(
              "rounded-[10px] border p-4",
              isNew ? "border-primary/40 bg-brand-soft/25" : "border-border/80 bg-card"
            )}
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex min-w-0 items-start gap-2.5">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-soft text-primary">
                  <FileText className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold">{doc.title}</p>
                  <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                    <span>{doc.categoryLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span dir="ltr">نسخهٔ {doc.versionNumber}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      تاریخ انتشار: {formatDate(doc.publishedAt)}
                    </span>
                  </p>
                </div>
              </div>
              {isNew && (
                <Badge className="shrink-0 gap-1">
                  <Sparkles className="h-3 w-3" aria-hidden="true" />
                  نسخهٔ جدید
                </Badge>
              )}
            </div>

            {(doc.changeSummary.trim() || doc.content.trim() || doc.fileUrl) && (
              <details className="mt-3 rounded-md border border-border/70 bg-muted/30 p-3">
                <summary className="cursor-pointer text-xs font-semibold text-primary">
                  مشاهدهٔ محتوای سند
                </summary>
                {doc.changeSummary.trim() && (
                  <p className="mt-2 rounded-md bg-card px-3 py-2 text-xs leading-6 text-muted-foreground">
                    خلاصهٔ تغییرات این نسخه: {doc.changeSummary.trim()}
                  </p>
                )}
                {doc.content.trim() && (
                  <p className="mt-2 max-h-72 overflow-y-auto whitespace-pre-wrap text-sm leading-6">
                    {doc.content.trim()}
                  </p>
                )}
                {doc.fileUrl && (
                  <a
                    href={doc.fileUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-3 inline-block text-xs font-medium text-primary hover:underline"
                  >
                    دریافت فایل پیوست{doc.fileName ? ` (${doc.fileName})` : ""}
                  </a>
                )}
              </details>
            )}
          </li>
        );
      })}
    </ul>
  );
}
