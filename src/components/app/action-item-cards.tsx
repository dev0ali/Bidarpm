"use client";

import { useMemo } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  Hourglass,
  Lightbulb,
  MailWarning,
  MessagesSquare,
  NotebookPen,
  Sparkles,
  Zap,
} from "lucide-react";
import type { DeveloperActionItem } from "@/lib/dashboard-helpers";
import { formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

type ItemVisual = {
  icon: React.ReactNode;
  chipClass: string;
  iconClass: string;
};

function itemVisual(item: Pick<DeveloperActionItem, "kind" | "tone">): ItemVisual {
  switch (item.kind) {
    case "CLIENT_QUESTION":
      return {
        icon: <MessagesSquare className="h-5 w-5" />,
        chipClass: "bg-rose-50 text-rose-700",
        iconClass: "bg-rose-50 text-rose-700",
      };
    case "CLIENT_IDEA":
      return {
        icon: <Lightbulb className="h-5 w-5" />,
        chipClass: "bg-amber-50 text-amber-700",
        iconClass: "bg-amber-50 text-amber-700",
      };
    case "OVERDUE_TASK":
      return {
        icon: <AlertTriangle className="h-5 w-5" />,
        chipClass: "bg-rose-50 text-rose-700",
        iconClass: "bg-rose-50 text-rose-700",
      };
    case "INVITE_EXPIRING":
      return {
        icon: <MailWarning className="h-5 w-5" />,
        chipClass: "bg-amber-50 text-amber-700",
        iconClass: "bg-amber-50 text-amber-700",
      };
    case "INTEGRATION_ERROR":
      return {
        icon: <Zap className="h-5 w-5" />,
        chipClass: "bg-rose-50 text-rose-700",
        iconClass: "bg-rose-50 text-rose-700",
      };
    case "UNPUBLISHED_DRAFT":
    default:
      return {
        icon: <NotebookPen className="h-5 w-5" />,
        chipClass: "bg-brand-soft text-primary",
        iconClass: "bg-brand-soft text-primary",
      };
  }
}

/**
 * کارت‌های «نیازمند اقدام» داشبورد توسعه‌دهنده:
 * هر مورد در کارت مجزا با آیکن رنگی، برچسب وضعیت و دکمهٔ اقدام
 */
export function ActionItemCards({ items }: { items: DeveloperActionItem[] }) {
  const visual = useMemo(() => new Map(items.map((i) => [i.id, itemVisual(i)])), [items]);

  if (items.length === 0) return null;

  return (
    <div className="grid gap-3 md:grid-cols-2">
      {items.map((item) => {
        const v = visual.get(item.id) ?? itemVisual(item);
        const relative = item.sortDate > 0 ? formatRelative(new Date(item.sortDate)) : null;
        return (
          <div
            key={item.id}
            className="flex flex-col gap-3 rounded-2xl border border-border/90 bg-card p-4 shadow-[0_1px_2px_rgba(48,20,56,0.04)] transition-colors hover:border-primary/25 sm:flex-row sm:items-start sm:justify-between"
          >
            <div className="flex min-w-0 items-start gap-3">
              <span
                aria-hidden="true"
                className={cn(
                  "flex h-10 w-10 shrink-0 items-center justify-center rounded-full",
                  v.iconClass
                )}
              >
                {v.icon}
              </span>
              <div className="min-w-0 space-y-1">
                <span
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold",
                    v.chipClass
                  )}
                >
                  {item.severityLabel}
                </span>
                <p className="line-clamp-2 text-sm font-semibold leading-6 text-foreground">
                  {item.title}
                </p>
                <p className="text-xs leading-5 text-muted-foreground">
                  {item.subtitle}
                  {relative ? ` · ${relative}` : ""}
                </p>
              </div>
            </div>
            <Button
              asChild
              size="sm"
              variant={item.tone === "danger" ? "default" : "outline"}
              className="shrink-0 whitespace-nowrap rounded-xl font-semibold sm:self-center"
            >
              <Link href={item.href}>
                {item.ctaLabel}
                <ArrowLeft className="mr-1 h-3.5 w-3.5" />
              </Link>
            </Button>
          </div>
        );
      })}
    </div>
  );
}
