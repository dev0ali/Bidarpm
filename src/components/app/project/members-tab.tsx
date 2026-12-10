"use client";

import { useActionState, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { MessageCircle, UserPlus, Check } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { can, type ProjectAction } from "@/lib/project-roles";
import { UserAvatar } from "@/components/app/user-avatar";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  addProjectMembers,
  changeMemberRole,
  removeProjectMember,
  restoreProjectMember,
} from "@/lib/actions/project-members";
import { setMemberTeam } from "@/lib/actions/project-teams";
import { PROJECT_ROLES, PROJECT_ROLE_KEYS, projectRoleLabel } from "@/lib/project-roles";
import { InviteClientForm } from "@/components/app/project/invite-client-form";
import { CancelInviteButton } from "@/components/app/project/cancel-invite-button";
import { formatDate, faNum } from "@/lib/format";
import type { ActionState } from "@/lib/actions/auth";

export type MemberRow = {
  memberId: string;
  userId: string;
  name: string;
  username: string;
  jobTitle: string;
  avatarUrl?: string | null;
  role: string;
  isActive: boolean;
  openTasks: number;
  teamId?: string | null;
  teamName?: string | null;
};

/** وضعیت دعوت کارفرما — پیام و قدم بعدی هر حالت متفاوت است (BDR-03). */
export type InviteRow = {
  id: string;
  email: string;
  status: "PENDING" | "ACCEPTED" | "EXPIRED" | "CANCELLED";
  createdAt: string;
  expiresAt: string;
  invitedByName: string;
};

const INVITE_STATUS_META: Record<
  InviteRow["status"],
  { label: string; className: string; nextStep: string }
> = {
  PENDING: {
    label: "در انتظار پذیرش",
    className: "bg-amber-50 text-amber-800 border-amber-200",
    nextStep: "لینک را از راه امن برای کارفرما بفرستید؛ تا انقضا قابل پذیرش است.",
  },
  ACCEPTED: {
    label: "دعوت پذیرفته شد",
    className: "bg-emerald-50 text-emerald-800 border-emerald-200",
    nextStep: "کارفرما عضو پروژه است و نمای محدود او فعال شده است.",
  },
  EXPIRED: {
    label: "منقضی",
    className: "bg-slate-100 text-slate-600 border-slate-200",
    nextStep: "برای ادامه، دعوت تازه صادر کنید.",
  },
  CANCELLED: {
    label: "لغوشده",
    className: "bg-rose-50 text-rose-700 border-rose-200",
    nextStep: "این دعوت باطل شده است؛ در صورت نیاز، دعوت تازه صادر کنید.",
  },
};

const initial: ActionState = { ok: false };

/** جدول مرجع دید و اختیار — همیشه از نگاشت مجوزهای واقعی ساخته می‌شود (BDR-04). */
const ACCESS_MATRIX: { action: ProjectAction; label: string }[] = [
  { action: "viewProject", label: "دیدن محتوای پروژه (در محدودهٔ تیم)" },
  { action: "viewPrivate", label: "دیدن وظایف خصوصی" },
  { action: "manageTasks", label: "ساخت و ویرایش وظیفه" },
  { action: "assignTasks", label: "واگذاری وظیفه" },
  { action: "submitForReview", label: "ارسال برای بازبینی" },
  { action: "decideReview", label: "تصمیم بازبینی (تأیید/اصلاح/پرسش)" },
  { action: "uploadDocuments", label: "بارگذاری سند و فایل" },
  { action: "publishReports", label: "انتشار گزارش هفتگی" },
  { action: "manageMembers", label: "مدیریت اعضا و دعوت‌ها" },
  { action: "archiveProject", label: "توقف/بایگانی/حذف پروژه" },
];

/** تب «اعضا و نقش‌ها» — مدیریت اعضا فقط برای مدیر پروژه. */
export function MembersTab({
  projectId,
  members,
  isProjectManager,
  currentUserId,
  candidates,
  teams = [],
  invitations = [],
  projectManagerNames = [],
}: {
  projectId: string;
  members: MemberRow[];
  isProjectManager: boolean;
  currentUserId: string;
  candidates: { id: string; name: string; username: string; jobTitle: string; avatarUrl?: string | null }[];
  teams?: { id: string; name: string; isActive?: boolean }[];
  invitations?: InviteRow[];
  projectManagerNames?: string[];
}) {
  const activeTeams = teams.filter((t) => t.isActive !== false);
  const [addState, addAction, addPending] = useActionState(
    (_prev: ActionState, fd: FormData) => addProjectMembers(projectId, initial, fd),
    initial
  );
  const [picked, setPicked] = useState<Record<string, string>>({});
  const [pickedTeams, setPickedTeams] = useState<Record<string, string>>({});
  const [teamBusy, setTeamBusy] = useState("");
  const [open, setOpen] = useState(false);
  const [roleBusy, setRoleBusy] = useState("");
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const router = useRouter();

  async function handleRoleChange(userId: string, newRole: string) {
    setRoleBusy(userId);
    const result = await changeMemberRole(projectId, userId, newRole);
    setRoleBusy("");
    if (!result.ok) {
      toast.error(result.error || "تغییر نقش انجام نشد.", { duration: Infinity });
      return;
    }
    toast.success("نقش عضو به‌روزرسانی شد.");
    router.refresh();
  }

  async function handleRemove(userId: string) {
    setRoleBusy(userId);
    setConfirmRemoveId(null);
    const result = await removeProjectMember(projectId, userId);
    setRoleBusy("");
    if (!result.ok) {
      toast.error(result.error || "حذف دسترسی انجام نشد.", { duration: Infinity });
      return;
    }
    toast.success("دسترسی عضو حذف شد.");
    router.refresh();
  }

  async function handleRestore(userId: string) {
    setRoleBusy(userId);
    const result = await restoreProjectMember(projectId, userId);
    setRoleBusy("");
    if (!result.ok) {
      toast.error(result.error || "بازگردانی عضو انجام نشد.", { duration: Infinity });
      return;
    }
    toast.success("عضویت عضو بازگردانده شد.");
    router.refresh();
  }

  async function handleTeamChange(userId: string, teamId: string) {
    setTeamBusy(userId);
    const res = await setMemberTeam(projectId, userId, teamId === "none" ? null : teamId);
    setTeamBusy("");
    if (!res.ok) {
      toast.error(res.error || "تغییر تیم انجام نشد.", { duration: Infinity });
      return;
    }
    toast.success("تیم عضو به‌روزرسانی شد.");
    router.refresh();
  }

  const activeMembers = members.filter((m) => m.isActive);
  const removedMembers = members.filter((m) => !m.isActive);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">همکاران، نقش‌ها و دعوت کارفرما</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            «افزودن همکار سازمان» از کاربران موجود سامانه انجام می‌شود و نقش و تیم در همین پروژه
            اجباری است. «دعوت کارفرما» برای ذی‌نفع بیرونی با نمای محدود است — دو تصمیم جدا.
            هر پروژه همیشه حداقل به یک مدیر پروژهٔ فعال نیاز دارد.
          </p>
        </div>
        {isProjectManager && (
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button size="sm">
                <UserPlus className="ml-1 h-4 w-4" />
                افزودن همکار سازمان
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>افزودن همکار سازمان به پروژه</DialogTitle>
                <DialogDescription>
                  انتخاب فقط از کاربران فعال ثبت‌نام‌شدهٔ سامانه انجام می‌شود؛ برای هر همکار، نقش
                  پروژه‌ای و تیم در همین پروژه اجباری است. عضو بدون نقش تا تعیین نقش، محتوای
                  پروژه را نمی‌بیند. دعوت بیرونی از کارت «دعوت کارفرما» در پایین همین تب
                  انجام می‌شود.
                </DialogDescription>
              </DialogHeader>
              <form action={addAction} className="space-y-4">
                <div className="max-h-72 space-y-2 overflow-y-auto">
                  {candidates.length === 0 && (
                    <p className="p-3 text-center text-xs text-muted-foreground">
                      همهٔ کاربران فعال سازمان در این پروژه عضوند.
                    </p>
                  )}
                  {candidates.map((u) => (
                    <div
                      key={u.id}
                      className="flex items-center gap-3 rounded-lg border p-2"
                    >
                      <UserAvatar name={u.name} imageUrl={u.avatarUrl} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{u.name}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          {u.jobTitle || (u.username ? `@${u.username}` : "")}
                        </p>
                      </div>
                      <Select
                        value={picked[u.id] ?? "none"}
                        onValueChange={(v) => setPicked((p) => ({ ...p, [u.id]: v }))}
                      >
                        <SelectTrigger className="h-8 w-32 text-xs">
                          <SelectValue placeholder="انتخاب نقش" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none" disabled>
                            انتخاب نقش
                          </SelectItem>
                          {PROJECT_ROLE_KEYS.map((r) => (
                            <SelectItem key={r} value={r} className="text-xs">
                              {PROJECT_ROLES[r].label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Select
                        value={pickedTeams[u.id] ?? activeTeams[0]?.id ?? "none"}
                        onValueChange={(v) => setPickedTeams((p) => ({ ...p, [u.id]: v }))}
                      >
                        <SelectTrigger className="h-8 w-36 text-xs" aria-label="تیم پروژه">
                          <SelectValue placeholder="انتخاب تیم پروژه" />
                        </SelectTrigger>
                        <SelectContent>
                          {activeTeams.map((t) => (
                            <SelectItem key={t.id} value={t.id} className="text-xs">
                              {t.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  ))}
                </div>
                <input
                  type="hidden"
                  name="members"
                  value={JSON.stringify(
                    Object.entries(picked)
                      .filter(([, role]) => role !== "none")
                      .map(([userId, role]) => ({
                        userId,
                        role,
                        teamId:
                          pickedTeams[userId] ?? activeTeams[0]?.id ?? undefined,
                      }))
                  )}
                />
                {addState.error && (
                  <p className="text-sm text-destructive">{addState.error}</p>
                )}
                {addState.success && (
                  <p className="text-sm text-emerald-600">{addState.success}</p>
                )}
                <Button type="submit" disabled={addPending} className="w-full">
                  {addPending ? "در حال افزودن…" : "افزودن اعضای انتخاب‌شده"}
                </Button>
              </form>
            </DialogContent>
          </Dialog>
        )}
      </div>

      <div className="overflow-x-auto rounded-xl border bg-card">
        <table className="w-full min-w-[720px] text-sm">
          <thead>
            <tr className="border-b bg-muted/40 text-xs text-muted-foreground">
              <th className="p-3 text-right font-medium">عضو</th>
              <th className="p-3 text-right font-medium">نقش در پروژه</th>
              <th className="p-3 text-right font-medium">تیم پروژه</th>
              <th className="p-3 text-right font-medium">وظایف باز</th>
              <th className="p-3 text-left font-medium">ارتباط و عملیات</th>
            </tr>
          </thead>
          <tbody>
            {activeMembers.map((m) => {
              const isSelf = m.userId === currentUserId;
              return (
                <tr key={m.memberId} className="border-b last:border-0">
                  <td className="p-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <UserAvatar name={m.name} imageUrl={m.avatarUrl} size="sm" />
                      <div className="min-w-0">
                        <p className="truncate font-medium">
                          {m.name}
                          {isSelf && (
                            <span className="mr-1 text-xs text-muted-foreground">(شما)</span>
                          )}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {m.jobTitle || (m.username ? `@${m.username}` : "")}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="p-3">
                    {isProjectManager ? (
                      <Select
                        value={m.teamId ?? "none"}
                        onValueChange={(v) => handleTeamChange(m.userId, v)}
                        disabled={teamBusy === m.userId}
                      >
                        <SelectTrigger className="h-8 w-40 text-xs" aria-label="تیم پروژهٔ عضو">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">بدون تیم پروژه</SelectItem>
                          {activeTeams.map((t) => (
                            <SelectItem key={t.id} value={t.id} className="text-xs">
                              {t.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : (
                      <Badge variant="outline">{m.teamName ?? "بدون تیم پروژه"}</Badge>
                    )}
                  </td>
                  <td className="p-3 tabular-nums">{m.openTasks}</td>
                  <td className="p-3 text-left">
                    <div className="flex flex-wrap justify-end gap-1.5">
                      {!isSelf && (
                        <Button asChild size="sm" variant="outline" className="h-8 text-xs">
                          <Link href={`/messages?with=${encodeURIComponent(m.userId)}`}>
                            <MessageCircle className="ml-1 h-3.5 w-3.5" />
                            پیام خصوصی
                          </Link>
                        </Button>
                      )}
                      {isProjectManager && !isSelf && (
                        confirmRemoveId === m.userId ? (
                          <span className="inline-flex items-center gap-1">
                            <Button
                              size="sm"
                              variant="destructive"
                              className="h-8 text-xs"
                              disabled={roleBusy === m.userId}
                              onClick={() => handleRemove(m.userId)}
                            >
                              تأیید حذف
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-8 text-xs"
                              onClick={() => setConfirmRemoveId(null)}
                            >
                              انصراف
                            </Button>
                          </span>
                        ) : (
                          <Button
                            size="sm"
                            variant="destructive"
                            className="h-8 text-xs"
                            disabled={roleBusy === m.userId}
                            onClick={() => setConfirmRemoveId(m.userId)}
                          >
                            حذف دسترسی
                          </Button>
                        )
                      )}
                      {isSelf && <span className="text-xs text-muted-foreground">—</span>}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {removedMembers.length > 0 && (
        <div>
          <h3 className="mb-2 text-sm font-semibold text-muted-foreground">
            اعضای حذف‌شده (تاریخچه حفظ می‌شود)
          </h3>
          <ul className="space-y-1.5">
            {removedMembers.map((m) => (
              <li
                key={m.memberId}
                className="flex items-center justify-between gap-2 rounded-lg border bg-muted/30 px-3 py-2 text-sm"
              >
                <span className="flex items-center gap-2">
                  <UserAvatar name={m.name} imageUrl={m.avatarUrl} size="xs" />
                  {m.name}
                </span>
                {isProjectManager ? (
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs"
                    disabled={roleBusy === m.userId}
                    onClick={() => handleRestore(m.userId)}
                  >
                    بازگردانی
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="space-y-4">
        {isProjectManager && <InviteClientForm projectId={projectId} />}

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">
              دعوت‌های کارفرما ({faNum(invitations.length)})
            </CardTitle>
            <p className="text-xs text-muted-foreground">
              دعوت‌ها با عضویت‌های فعال جدایند؛ وضعیت هر دعوت و قدم بعدی آن اینجاست.
              {projectManagerNames.length > 0
                ? ` صدور دعوت فقط توسط مدیر پروژه (${projectManagerNames.join("، ")}) انجام می‌شود.`
                : ""}
            </p>
          </CardHeader>
          <CardContent>
            {invitations.length === 0 ? (
              <p className="py-4 text-center text-xs text-muted-foreground">
                هنوز دعوتی برای این پروژه صادر نشده است.
              </p>
            ) : (
              <ul className="divide-y">
                {invitations.map((inv) => {
                  const meta = INVITE_STATUS_META[inv.status];
                  return (
                    <li key={inv.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium" dir="ltr">
                          {inv.email}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          صادرکننده: {inv.invitedByName} · {formatDate(new Date(inv.createdAt))}
                          {inv.status === "PENDING"
                            ? ` · انقضا: ${formatDate(new Date(inv.expiresAt))}`
                            : ""}
                        </p>
                        <p className="mt-0.5 text-xs leading-5 text-muted-foreground">
                          {meta.nextStep}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span
                          className={`rounded-md border px-2 py-1 text-xs font-medium ${meta.className}`}
                        >
                          {meta.label}
                        </span>
                        {isProjectManager && inv.status === "PENDING" && (
                          <CancelInviteButton projectId={projectId} invitationId={inv.id} />
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">راهنمای دید و اختیار (جدول مرجع)</CardTitle>
            <p className="text-xs leading-6 text-muted-foreground">
              «این شخص چرا این مورد را می‌بیند و چه کاری مجاز است؟» — دید و اختیار جدا تعریف
              شده‌اند: نقش پروژه‌ای، اختیارها را تعیین می‌کند و «تیم پروژه»، دامنهٔ دید
              رکوردها را. مدیر پروژه همهٔ تیم‌های پروژه را می‌بیند؛ مجری و ناظر فقط تیم خود و مجوزهای
              صریح داده‌شده (بخش «مجوزهای دید بین‌تیمی» در تنظیمات) را. تصمیم روی وظیفه علاوه
              بر اختیار نقش، به در دید بودن وظیفه هم نیاز دارد.
            </p>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-xs">
                <thead>
                  <tr className="border-b bg-muted/40 text-muted-foreground">
                    <th className="p-2 text-right font-medium">اختیار / نقش</th>
                    {PROJECT_ROLE_KEYS.map((r) => (
                      <th key={r} className="p-2 text-center font-medium">
                        {PROJECT_ROLES[r].label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {ACCESS_MATRIX.map((row) => (
                    <tr key={row.action} className="border-b last:border-0">
                      <td className="p-2">{row.label}</td>
                      {PROJECT_ROLE_KEYS.map((r) => (
                        <td key={r} className="p-2 text-center">
                          {can(r, row.action) ? (
                            <Check className="mx-auto h-3.5 w-3.5 text-emerald-600" aria-label="مجاز" />
                          ) : (
                            <span className="text-muted-foreground" aria-label="غیرمجاز">—</span>
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                  <tr className="border-t bg-muted/20">
                    <td className="p-2">دامنهٔ دید پیش‌فرض</td>
                    <td className="p-2 text-center">همهٔ تیم‌های پروژه</td>
                    <td className="p-2 text-center">تیم پروژهٔ خود + مجوز صریح</td>
                    <td className="p-2 text-center">تیم پروژهٔ خود + مجوز صریح</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="mt-2 rounded-lg bg-muted/50 px-3 py-2 text-xs leading-6 text-muted-foreground">
              دپارتمان سازمانی = جایگاه ثابت فرد در سازمان و در همهٔ پروژه‌ها یکسان است.
              تیم پروژه = گروه‌بندی کاری همین پروژه و می‌تواند برای هر پروژه متفاوت باشد.
            </p>
            <p className="mt-2 text-xs leading-6 text-muted-foreground">
              وظایف خصوصی فقط برای مدیر پروژه و مجری قابل مشاهده‌اند؛ ناظر آن‌ها را نمی‌بیند و
              تصمیم هم روی آن‌ها ثبت نمی‌کند.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
