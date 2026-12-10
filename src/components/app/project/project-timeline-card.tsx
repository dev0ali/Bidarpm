"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { formatDateTime, formatRelative } from "@/lib/format";
import {
  ACTIVITY_FILTER_OPTIONS,
  filterActivitiesByCategory,
  getActivityHref,
  type ActivityCategory,
} from "@/lib/workflow-helpers";
import { pickActivityMeta, type ActivityTone } from "@/components/app/activity-timeline";
import { cn } from "@/lib/utils";

const TONE_CLASSES: Record<ActivityTone, string> = {
  purple: "bg-brand-soft text-primary",
  green: "bg-emerald-50 text-emerald-600",
  amber: "bg-amber-50 text-amber-600",
  red: "bg-rose-50 text-rose-600",
  sky: "bg-sky-50 text-sky-600",
  pink: "bg-pink-50 text-pink-600",
};

export type TimelineActivity = {
  id: string;
  type: string;
  title: string;
  createdAt: Date | string;
  isPrivate: boolean;
};

export function ProjectTimelineCard({
  projectId,
  activities,
  isClient = false,
}: {
  projectId: string;
  activities: TimelineActivity[];
  isClient?: boolean;
}) {
  const [category, setCategory] = useState<ActivityCategory>("ALL");

  const filtered = useMemo(
    () => filterActivitiesByCategory(activities, category),
    [activities, category]
  );

  return (
    <Card>
      <CardHeader className="space-y-3 border-b pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-base">تاریخچهٔ اخیر</CardTitle>
          <span className="text-xs text-muted-foreground">
            برای رفتن به بخش مرتبط روی هر مورد کلیک کنید
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="فیلتر فعالیت‌ها">
          {ACTIVITY_FILTER_OPTIONS.map((opt) => {
            const active = category === opt.id;
            return (
              <Button
                key={opt.id}
                type="button"
                size="sm"
                variant={active ? "default" : "outline"}
                onClick={() => setCategory(opt.id)}
                className={cn(
                  "h-7 rounded-full px-3 text-xs",
                  !active && "text-muted-foreground"
                )}
              >
                {opt.label}
              </Button>
            );
          })}
        </div>
      </CardHeader>
      <CardContent className="pt-4">
        {filtered.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {activities.length === 0
              ? "هنوز رویدادی ثبت نشده است."
              : "در این دسته فعالیتی ثبت نشده است."}
          </p>
        ) : (
          <ol className="relative space-y-2.5">
            <span
              aria-hidden="true"
              className="absolute bottom-4 right-[15px] top-4 w-px bg-border"
            />
            {filtered.slice(0, 15).map((a) => {
              const href = getActivityHref(projectId, a.type, isClient);
              const meta = pickActivityMeta(a.title);
              return (
                <li key={a.id} className="relative z-10 flex items-start gap-3">
                  <span
                    aria-hidden="true"
                    className={cn(
                      "mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ring-4 ring-card",
                      TONE_CLASSES[meta.tone]
                    )}
                  >
                    {meta.icon}
                  </span>
                  <Link
                    href={href}
                    className="group flex min-w-0 flex-1 items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 transition-colors hover:bg-muted/60"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-foreground group-hover:text-primary">
                        {a.title}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                        {formatRelative(a.createdAt)} · {formatDateTime(a.createdAt)}
                        {a.isPrivate && !isClient ? " · داخلی" : ""}
                      </p>
                    </div>
                    <ChevronLeft className="h-4 w-4 shrink-0 text-muted-foreground opacity-60 transition-opacity group-hover:opacity-100" />
                  </Link>
                </li>
              );
            })}
          </ol>
        )}
      </CardContent>
    </Card>
  );
}
