"use client";

import { Eye } from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

/**
 * نوار زمینهٔ نقش، تیم و محدودهٔ دید — BDR-169-14.
 * زمینه همیشه دیده می‌شود؛ کلیک روی نشان «دید» فهرست تیم‌های قابل مشاهده و
 * منبع مجوز را باز می‌کند.
 */
export function ProjectContextBar({
  roleLabel,
  teamLabel,
  viewLabel,
  visibleTeams,
}: {
  roleLabel: string;
  teamLabel: string | null;
  viewLabel: string;
  visibleTeams: { name: string; source: string }[];
}) {
  return (
    <div
      className="mb-4 flex flex-wrap items-center gap-2"
      aria-label="زمینهٔ شما در این پروژه"
    >
      <span className="inline-flex min-h-[28px] items-center rounded-full border border-border bg-muted/60 px-3 text-xs font-medium text-foreground">
        نقش من: {roleLabel}
      </span>
      {teamLabel ? (
        <span className="inline-flex min-h-[28px] items-center rounded-full border border-border bg-muted/60 px-3 text-xs font-medium text-foreground">
          تیم پروژهٔ من: {teamLabel}
        </span>
      ) : null}
      <Popover>
        <PopoverTrigger asChild>
          <button
            type="button"
            className="inline-flex min-h-[28px] items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-3 text-xs font-medium text-primary transition-colors hover:bg-primary/15"
            aria-haspopup="dialog"
          >
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            دید: {viewLabel}
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-72" dir="rtl">
          <p className="text-sm font-semibold">تیم‌های پروژهٔ قابل مشاهدهٔ شما</p>
          {visibleTeams.length > 0 ? (
            <ul className="mt-2 space-y-1.5 text-sm">
              {visibleTeams.map((team) => (
                <li
                  key={team.name}
                  className="flex items-center justify-between gap-2 rounded-lg bg-muted/60 px-2.5 py-1.5"
                >
                  <span className="min-w-0 truncate">{team.name}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">{team.source}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">
              تیم پروژه‌ای در محدودهٔ دید شما نیست.
            </p>
          )}
          <p className="mt-3 border-t pt-2 text-xs leading-6 text-muted-foreground">
            این دید فقط مشاهده است و اختیار تصمیم ایجاد نمی‌کند.
          </p>
        </PopoverContent>
      </Popover>
    </div>
  );
}
