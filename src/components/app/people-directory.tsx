"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ChevronDown,
  ChevronUp,
  Gauge,
  Loader2,
  Building2,
  Users2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { getUserPerformance, type PersonProjectPerformance } from "@/lib/actions/people-performance";
import { projectRoleLabel } from "@/lib/project-roles";
import { faNum, formatDate, formatRelative } from "@/lib/format";
import { UserIdentity } from "@/components/app/user-identity";

export type PeopleUserCard = {
  id: string;
  name: string;
  displayName: string | null;
  username: string | null;
  jobTitle: string | null;
  departmentName: string | null;
  teamNames: string[];
  activeProjectCount: number;
  avatarUrl?: string | null;
  suspended?: boolean;
};

export type PersonMembership = {
  projectId: string;
  projectName: string;
  role: string;
  teamName: string | null;
  isActive: boolean;
};

/**
 * BDR-169-60: دایرکتوری افراد — نام، سمت زیر نام و دپارتمان سازمانی.
 * دو نوع تیم جدا نمایش داده می‌شوند: دپارتمان‌های سازمانی (ثابت) و تیم‌های پروژه‌ای.
 */
export function PeopleDirectory({
  users,
  membershipsByUser,
  viewerId,
  canSeePerformance,
}: {
  users: PeopleUserCard[];
  membershipsByUser: Record<string, PersonMembership[]>;
  viewerId: string;
  canSeePerformance: boolean;
}) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [perfUserId, setPerfUserId] = useState<string | null>(null);

  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {users.map((u) => {
          const isMe = u.id === viewerId;
          const memberships = membershipsByUser[u.id] ?? [];
          const canOpenPerf = isMe || (canSeePerformance && memberships.length > 0);
          const projectTeams = Array.from(
            new Set(
              memberships
                .filter((m) => m.isActive && m.teamName)
                .map((m) => m.teamName as string)
            )
          );
          return (
            <div
              key={u.id}
              className="flex min-w-0 flex-col gap-3 rounded-xl border bg-card p-4"
            >
              <div className="flex min-w-0 items-center gap-3">
                <UserIdentity
                  name={u.displayName || u.name}
                  jobTitle={u.jobTitle}
                  roleLabel="عضو سازمان"
                  imageUrl={u.avatarUrl}
                  id={u.id}
                  size="md"
                  suspended={u.suspended}
                  className="min-w-0 flex-1"
                  nameClassName="font-semibold"
                />
                {isMe && (
                  <span className="shrink-0 text-xs font-normal text-muted-foreground">(شما)</span>
                )}
                {u.suspended && (
                  <Badge variant="outline" className="shrink-0 text-xs text-muted-foreground">
                    تعلیق‌شده
                  </Badge>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {u.departmentName && (
                  <Badge variant="secondary" className="gap-1 text-xs">
                    <Building2 className="h-3 w-3" aria-hidden="true" />
                    {u.departmentName}
                  </Badge>
                )}
                {projectTeams.slice(0, 2).map((name) => (
                  <Badge key={name} variant="outline" className="text-xs">
                    تیم پروژه: {name}
                  </Badge>
                ))}
                <Badge variant="outline" className="text-xs tabular-nums">
                  {faNum(u.activeProjectCount)} پروژهٔ فعال
                </Badge>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8 text-xs"
                  onClick={() => setExpandedId(expandedId === u.id ? null : u.id)}
                  disabled={memberships.length === 0}
                >
                  <Users2 className="ml-1 h-3.5 w-3.5" />
                  مشاهدهٔ پروژه‌ها و تیم‌های پروژه
                  {expandedId === u.id ? (
                    <ChevronUp className="mr-1 h-3.5 w-3.5" />
                  ) : (
                    <ChevronDown className="mr-1 h-3.5 w-3.5" />
                  )}
                </Button>
                {canOpenPerf && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-8 text-xs"
                    onClick={() => setPerfUserId(u.id)}
                  >
                    <Gauge className="ml-1 h-3.5 w-3.5" />
                    عملکرد فرد
                  </Button>
                )}
              </div>

              {expandedId === u.id && (
                <div className="overflow-x-auto rounded-xl border">
                  <table className="w-full min-w-[420px] text-xs">
                    <thead className="bg-muted/45">
                      <tr className="text-right text-muted-foreground">
                        <th className="p-2 font-medium">پروژه</th>
                        <th className="p-2 font-medium">نقش پروژه‌ای</th>
                        <th className="p-2 font-medium">تیم پروژه</th>
                        <th className="p-2 font-medium">وضعیت</th>
                      </tr>
                    </thead>
                    <tbody>
                      {memberships.map((m) => (
                        <tr key={m.projectId} className="border-t">
                          <td className="p-2 font-medium">{m.projectName}</td>
                          <td className="p-2">{projectRoleLabel(m.role)}</td>
                          <td className="p-2">{m.teamName ?? "بدون تیم پروژه"}</td>
                          <td className="p-2">
                            {m.isActive ? (
                              <span className="text-emerald-700">فعال</span>
                            ) : (
                              <span className="text-muted-foreground">غیرفعال</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {perfUserId && (
        <PerformanceDialog
          userId={perfUserId}
          userName={users.find((u) => u.id === perfUserId)?.displayName || users.find((u) => u.id === perfUserId)?.name || "فرد"}
          memberships={membershipsByUser[perfUserId] ?? []}
          onClose={() => setPerfUserId(null)}
        />
      )}
    </>
  );
}

function PerformanceDialog({
  userId,
  userName,
  memberships,
  onClose,
}: {
  userId: string;
  userName: string;
  memberships: PersonMembership[];
  onClose: () => void;
}) {
  const [projectId, setProjectId] = useState<string>("ALL");
  const [days, setDays] = useState<string>("30");
  const [loading, setLoading] = useState(false);
  const [projects, setProjects] = useState<PersonProjectPerformance[] | null>(null);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    const res = await getUserPerformance(userId, {
      projectId: projectId === "ALL" ? undefined : projectId,
      days: Number(days) || 30,
    });
    setLoading(false);
    if (!res.ok) {
      setError(res.error || "گزارش عملکرد در دسترس نیست.");
      setProjects(null);
      return;
    }
    setProjects(res.projects ?? []);
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>عملکرد فرد — {userName}</DialogTitle>
          <DialogDescription>
            گزارش عملکرد بر اساس پروژه، تیم پروژه و بازهٔ زمانی؛ لغو وظیفه با تکمیل موفق یکی شمرده نمی‌شود.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-muted-foreground">پروژه</p>
            <Select value={projectId} onValueChange={setProjectId}>
              <SelectTrigger className="h-9 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">همهٔ پروژه‌های مجاز</SelectItem>
                {memberships.map((m) => (
                  <SelectItem key={m.projectId} value={m.projectId}>
                    {m.projectName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-muted-foreground">بازهٔ زمانی</p>
            <Select value={days} onValueChange={setDays}>
              <SelectTrigger className="h-9 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="30">۳۰ روز اخیر</SelectItem>
                <SelectItem value="60">۶۰ روز اخیر</SelectItem>
                <SelectItem value="90">۹۰ روز اخیر</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="flex justify-end">
          <Button type="button" size="sm" onClick={load} disabled={loading}>
            {loading ? (
              <>
                <Loader2 className="ml-1 h-3.5 w-3.5 animate-spin" />
                در حال محاسبه...
              </>
            ) : (
              "نمایش گزارش"
            )}
          </Button>
        </div>

        {error && (
          <p className="rounded-lg bg-rose-50 p-3 text-xs text-rose-700">{error}</p>
        )}

        {projects && projects.length === 0 && (
          <p className="rounded-lg bg-muted/45 p-3 text-xs text-muted-foreground">
            عضویت فعالی برای نمایش گزارش وجود ندارد یا دسترسی شما به داده‌های این پروژه باز نیست.
          </p>
        )}

        {projects?.map((p) => (
          <div key={p.projectId} className="space-y-3 rounded-xl border p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm font-semibold">{p.projectName}</p>
                <p className="text-xs text-muted-foreground">
                  نقش: {projectRoleLabel(p.role)}
                  {p.teamName ? ` · تیم پروژه: ${p.teamName}` : ""}
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              {[
                { label: "تمام‌شده", value: p.completedTasks, tone: "text-emerald-700" },
                { label: "باز/در جریان", value: p.inProgressTasks, tone: "text-sky-700" },
                { label: "برگشتی", value: p.returnedTasks, tone: "text-rose-700" },
                { label: "منتظر بررسی", value: p.pendingReviewTasks, tone: "text-amber-700" },
                { label: "لغوشده", value: p.cancelledTasks, tone: "text-slate-500" },
              ].map((s) => (
                <div key={s.label} className="rounded-lg bg-muted/45 p-2.5 text-center">
                  <p className="text-xs text-muted-foreground">{s.label}</p>
                  <p className={`mt-0.5 text-sm font-bold tabular-nums ${s.tone}`}>{faNum(s.value)}</p>
                </div>
              ))}
            </div>
            {p.recentCompleted.length > 0 && (
              <div>
                <p className="mb-1 text-xs font-semibold">آخرین وظایف تمام‌شده</p>
                <ul className="space-y-1">
                  {p.recentCompleted.map((t) => (
                    <li key={t.id} className="flex items-center justify-between gap-2 text-xs">
                      <span className="min-w-0 truncate">{t.title}</span>
                      <span className="shrink-0 text-muted-foreground">
                        {t.teamName ? `${t.teamName} · ` : ""}
                        {formatRelative(t.updatedAt)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {p.recentLogs.length > 0 && (
              <div>
                <p className="mb-1 text-xs font-semibold">آخرین گزارش‌های روزانه</p>
                <ul className="space-y-1">
                  {p.recentLogs.map((l) => (
                    <li key={l.id} className="flex items-center justify-between gap-2 text-xs">
                      <span className="min-w-0 truncate">{l.doneText}</span>
                      <span className="shrink-0 text-muted-foreground">{formatDate(l.logDate)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {p.recentActivities.length > 0 && (
              <div>
                <p className="mb-1 text-xs font-semibold">فعالیت‌های اخیر</p>
                <ul className="space-y-1">
                  {p.recentActivities.map((a) => (
                    <li key={a.id} className="flex items-center justify-between gap-2 text-xs">
                      <span className="min-w-0 truncate">{a.title}</span>
                      <span className="shrink-0 text-muted-foreground">{formatRelative(a.createdAt)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        ))}
      </DialogContent>
    </Dialog>
  );
}
