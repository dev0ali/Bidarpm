"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { CalendarDays, GanttChartSquare, Package } from "lucide-react";
import { RELEASE_STATUS } from "@/lib/constants";
import { faNum, formatDate } from "@/lib/format";
import { computeGroupProgress } from "@/lib/workflow-helpers";
import { CalendarTab, type CalendarEvent } from "@/components/app/project/calendar-tab";
import {
  MilestoneManager,
  type MilestoneItem,
  type MilestoneMemberOption,
} from "@/components/app/project/milestone-manager";
import {
  SingleRailTimeline,
  type SingleRailMilestone,
} from "@/components/app/project/single-rail-timeline";
import type { TaskItem } from "@/components/app/project/task-types";
import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export type RoadmapReleaseItem = {
  id: string;
  version: string;
  title: string;
  status: string;
  targetDate: Date | string | null;
  publishedAt: Date | string | null;
};

export function RoadmapTab({
  projectId,
  tasks,
  milestones,
  releases,
  calendarEvents,
  month,
  canManage,
  canApprove = false,
  currentUserId,
  members = [],
  initialSection = "timeline",
}: {
  projectId: string;
  tasks: TaskItem[];
  milestones: MilestoneItem[];
  releases: RoadmapReleaseItem[];
  calendarEvents: CalendarEvent[];
  month?: string;
  canManage: boolean;
  canApprove?: boolean;
  currentUserId?: string;
  members?: MilestoneMemberOption[];
  initialSection?: "timeline" | "calendar";
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const urlSection = searchParams.get("section");
  const section: "timeline" | "calendar" =
    urlSection === "calendar" || (!urlSection && initialSection === "calendar")
      ? "calendar"
      : "timeline";

  const [selectedMilestoneId, setSelectedMilestoneId] = useState<string | null>(null);
  const [externalEditMilestone, setExternalEditMilestone] =
    useState<SingleRailMilestone | null>(null);

  function switchSection(nextSection: "timeline" | "calendar") {
    const next = new URLSearchParams(searchParams.toString());
    next.set("tab", "roadmap");
    if (nextSection === "calendar") {
      next.set("section", "calendar");
    } else {
      next.delete("section");
      next.delete("month");
    }
    router.push(`${pathname}?${next.toString()}`, { scroll: false });
  }

  const visibleMilestones = useMemo(
    () => (canManage ? milestones : milestones.filter((m) => !m.isPrivate)),
    [milestones, canManage]
  );

  const visibleTasks = useMemo(
    () => (canManage ? tasks : tasks.filter((t) => !t.isPrivate)),
    [tasks, canManage]
  );

  const taskBaseHref = canManage ? `/projects/${projectId}` : `/client/projects/${projectId}`;

  return (
    <div className="space-y-6">
      {/* نوار جابه‌جایی بین خط زمانی تک‌مسیره و تقویم ماهانه */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-border/70 bg-muted/75 p-1">
          <Button
            type="button"
            size="sm"
            variant={section === "timeline" ? "default" : "ghost"}
            onClick={() => switchSection("timeline")}
            className="h-8 rounded-lg whitespace-nowrap shrink-0"
          >
            <GanttChartSquare className="ml-1.5 h-4 w-4" />
            خط زمانی و نقاط عطف
          </Button>
          <Button
            type="button"
            size="sm"
            variant={section === "calendar" ? "default" : "ghost"}
            onClick={() => switchSection("calendar")}
            className="h-8 rounded-lg whitespace-nowrap shrink-0"
          >
            <CalendarDays className="ml-1.5 h-4 w-4" />
            تقویم ماهانه شمسی
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-3 px-1 text-xs text-muted-foreground tabular-nums">
          <span>{faNum(visibleMilestones.length)} نقطه عطف</span>
          <span>{faNum(releases.length)} نسخه</span>
        </div>
      </div>

      {section === "calendar" ? (
        <CalendarTab
          projectId={projectId}
          month={month}
          events={calendarEvents}
          canManage={canManage}
          monthHrefPrefix="?tab=roadmap&section=calendar"
        />
      ) : (
        <div className="space-y-6">
          <SingleRailTimeline
            projectId={projectId}
            milestones={visibleMilestones}
            tasks={visibleTasks}
            readOnly={!canManage}
            canApprove={canApprove}
            currentUserId={currentUserId}
            selectedMilestoneId={selectedMilestoneId}
            onSelectMilestoneId={setSelectedMilestoneId}
            onEditMilestone={
              canManage ? (m) => setExternalEditMilestone(m) : undefined
            }
          />

          <MilestoneManager
            projectId={projectId}
            milestones={milestones}
            tasks={tasks}
            members={members}
            currentUserId={currentUserId}
            readOnly={!canManage}
            onSelectMilestone={(id) => setSelectedMilestoneId(id)}
            externalEditMilestone={externalEditMilestone}
            onClearExternalEdit={() => setExternalEditMilestone(null)}
          />

          {releases.length > 0 && (
            <Card className="rounded-2xl shadow-xs">
              <CardHeader className="border-b pb-3">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Package className="h-4 w-4 text-primary" />
                  نسخه‌های زمان‌بندی‌شده ({faNum(releases.length)})
                </CardTitle>
              </CardHeader>
              <CardContent className="divide-y pt-2">
                {releases.map((r) => {
                  const st = RELEASE_STATUS[r.status as keyof typeof RELEASE_STATUS];
                  const linked = visibleTasks.filter((t) => t.targetReleaseId === r.id);
                  const prog = computeGroupProgress(linked, { forClient: !canManage });
                  const dt = r.targetDate ?? r.publishedAt;
                  return (
                    <Link
                      key={r.id}
                      href={`${taskBaseHref}?tab=logs`}
                      className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm transition-colors hover:text-primary"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="font-semibold" dir="ltr">
                          {r.version}
                        </span>
                        {r.title && <span className="truncate font-medium">{r.title}</span>}
                        <StatusBadge label={st?.label ?? r.status} color={st?.color ?? ""} />
                      </span>
                      <span className="flex items-center gap-3 text-xs text-muted-foreground tabular-nums">
                        {prog.percent !== null && <span>پیشرفت: {faNum(prog.percent)}٪</span>}
                        <span>{dt ? formatDate(dt) : "بدون تاریخ"}</span>
                      </span>
                    </Link>
                  );
                })}
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
