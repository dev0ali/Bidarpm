import Link from "next/link";
import { LogForm } from "@/components/app/project/log-form";
import { LogList, type DailyLogItem } from "@/components/app/project/log-list";
import {
  WeeklyUpdateManager,
  type ProjectUpdateItem,
} from "@/components/app/project/weekly-update-manager";
import { ReleaseCreateDialog } from "@/components/app/project/release-create-dialog";
import { ReleaseList, type ReleaseItem } from "@/components/app/project/release-list";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { pickActivityMeta, type ActivityTone } from "@/components/app/activity-timeline";
import { getActivityHref } from "@/lib/workflow-helpers";
import { formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";

const TONE_CLASSES: Record<ActivityTone, string> = {
  purple: "bg-brand-soft text-primary",
  green: "bg-emerald-50 text-emerald-600",
  amber: "bg-amber-50 text-amber-600",
  red: "bg-rose-50 text-rose-600",
  sky: "bg-sky-50 text-sky-600",
  pink: "bg-pink-50 text-pink-600",
};

export function LogsTab({
  projectId,
  logs,
  selectedLogId,
  projectUpdates = [],
  currentHealthStatus = "ON_TRACK",
  releases = [],
  activities = [],
}: {
  projectId: string;
  logs: DailyLogItem[];
  selectedLogId?: string;
  projectUpdates?: ProjectUpdateItem[];
  currentHealthStatus?: string;
  releases?: ReleaseItem[];
  activities?: {
    id: string;
    type: string;
    title: string;
    createdAt: Date;
    isPrivate: boolean;
  }[];
}) {
  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-border/80 bg-muted/20 px-4 py-3">
        <h2 className="text-base font-bold">گزارش‌های روزانه و هفتگی پروژه</h2>
        <p className="mt-0.5 text-xs text-muted-foreground">
          گزارش‌های هفتگی وضعیت، گزارش‌های روزانهٔ تیم، نسخه‌های منتشرشده و تاریخچهٔ فعالیت‌های همین پروژه در این بخش ثبت می‌شوند.
        </p>
      </div>
      <WeeklyUpdateManager
        projectId={projectId}
        updates={projectUpdates}
        currentHealthStatus={currentHealthStatus}
      />

      <div className="grid gap-6 xl:grid-cols-2">
        <LogForm projectId={projectId} />
        <div>
          <h2 className="mb-3 text-base font-bold">تاریخچهٔ گزارش‌های روزانه</h2>
          <LogList projectId={projectId} logs={logs} selectedLogId={selectedLogId} />
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between border-b space-y-0 pb-3">
            <CardTitle className="text-base">نسخه‌های محصول (Releases)</CardTitle>
            <ReleaseCreateDialog projectId={projectId} />
          </CardHeader>
          <CardContent className="pt-4">
            <ReleaseList projectId={projectId} releases={releases} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="border-b pb-3">
            <CardTitle className="text-base">تاریخچهٔ فعالیت‌های اخیر</CardTitle>
          </CardHeader>
          <CardContent className="pt-4">
            {activities.length === 0 ? (
              <p className="text-sm text-muted-foreground">هنوز فعالیتی ثبت نشده است.</p>
            ) : (
              <div className="space-y-2.5">
                {activities.slice(0, 12).map((a) => {
                  const meta = pickActivityMeta(a.title);
                  return (
                    <Link
                      key={a.id}
                      href={getActivityHref(projectId, a.type, false)}
                      className="flex items-center justify-between gap-2.5 rounded-xl px-2 py-1.5 transition-colors hover:bg-muted/60 hover:text-primary"
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <span
                          aria-hidden="true"
                          className={cn(
                            "flex h-7 w-7 shrink-0 items-center justify-center rounded-full",
                            TONE_CLASSES[meta.tone]
                          )}
                        >
                          {meta.icon}
                        </span>
                        <span className="min-w-0 truncate text-sm font-medium">
                          {a.title}
                          {a.isPrivate && (
                            <span className="mr-1.5 text-xs text-muted-foreground">· داخلی</span>
                          )}
                        </span>
                      </span>
                      <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                        {formatRelative(a.createdAt)}
                      </span>
                    </Link>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
