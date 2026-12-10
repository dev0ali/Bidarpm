"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Archive,
  ArchiveRestore,
  FolderKanban,
  Eye,
  MoveRight,
  Plus,
  ShieldX,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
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
import {
  createProjectTeam,
  createTeamGrant,
  listProjectTeams,
  moveTeamTasks,
  revokeTeamGrant,
  setProjectTeamActive,
  updateProjectTeam,
  type ProjectTeamView,
  type TeamGrantView,
} from "@/lib/actions/project-teams";
import { faNum } from "@/lib/format";

const RESOURCE_LABELS: Record<string, string> = {
  TASK: "وظایف",
  REPORT: "گزارش‌ها",
  ACTIVITY: "فعالیت‌ها",
  ALL: "همهٔ داده‌ها",
};

export function TeamsManager({
  projectId,
  teams,
  isProjectManager,
}: {
  projectId: string;
  teams: ProjectTeamView[];
  isProjectManager: boolean;
}) {
  const router = useRouter();
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [pending, setPending] = useState(false);
  const [editTeam, setEditTeam] = useState<ProjectTeamView | null>(null);
  const [moveTeam, setMoveTeam] = useState<ProjectTeamView | null>(null);
  const [moveTargetId, setMoveTargetId] = useState("");

  async function handleCreate() {
    setPending(true);
    const res = await createProjectTeam(projectId, name, description);
    setPending(false);
    if (!res.ok) {
      toast.error(res.error || "ایجاد تیم انجام نشد.", { duration: Infinity });
      return;
    }
    toast.success("تیم جدید ایجاد شد.");
    setName("");
    setDescription("");
    setCreateOpen(false);
    router.refresh();
  }

  async function handleSaveEdit() {
    if (!editTeam) return;
    setPending(true);
    const res = await updateProjectTeam(projectId, editTeam.id, {
      name: editTeam.name,
      description: editTeam.description,
    });
    setPending(false);
    if (!res.ok) {
      toast.error(res.error || "ویرایش تیم انجام نشد.", { duration: Infinity });
      return;
    }
    toast.success("اطلاعات تیم به‌روزرسانی شد.");
    setEditTeam(null);
    router.refresh();
  }

  async function handleToggleActive(team: ProjectTeamView) {
    const res = await setProjectTeamActive(projectId, team.id, !team.isActive);
    if (!res.ok) {
      toast.error(res.error || "تغییر وضعیت تیم انجام نشد.", { duration: Infinity });
      setMoveTeam(team);
      return;
    }
    toast.success(team.isActive ? "تیم آرشیو شد." : "تیم فعال شد.");
    router.refresh();
  }

  async function handleMove() {
    if (!moveTeam || !moveTargetId) {
      toast.error("تیم مقصد را انتخاب کنید.", { duration: Infinity });
      return;
    }
    setPending(true);
    const res = await moveTeamTasks(projectId, moveTeam.id, moveTargetId);
    setPending(false);
    if (!res.ok) {
      toast.error(res.error || "انتقال وظایف انجام نشد.", { duration: Infinity });
      return;
    }
    toast.success(`${res.moved ?? 0} وظیفه به تیم مقصد منتقل شد.`);
    setMoveTeam(null);
    setMoveTargetId("");
    router.refresh();
  }

  return (
    <Card className="rounded-2xl shadow-xs">
      <CardHeader className="flex flex-row items-center justify-between pb-3">
        <CardTitle className="flex items-center gap-1.5 text-base">
          <FolderKanban className="h-4 w-4 text-primary" />
          تیم‌های پروژه
        </CardTitle>
        {isProjectManager && (
          <Button size="sm" variant="outline" onClick={() => setCreateOpen(true)}>
            <Plus className="ml-1 h-3.5 w-3.5" />
            تیم جدید
          </Button>
        )}
      </CardHeader>
      <CardContent className="space-y-2.5">
        {teams.length === 0 && (
          <p className="rounded-xl bg-muted/45 p-3 text-xs text-muted-foreground">
            هنوز تیمی برای این پروژه ثبت نشده است.
          </p>
        )}
        {teams.map((team) => (
          <div
            key={team.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/70 bg-card/70 px-3 py-2.5"
          >
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <p className="text-sm font-semibold">{team.name}</p>
                {!team.isActive && (
                  <Badge variant="outline" className="text-xs text-muted-foreground">
                    آرشیو
                  </Badge>
                )}
              </div>
              {team.description && (
                <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
                  {team.description}
                </p>
              )}
            </div>
            {isProjectManager && (
              <div className="flex shrink-0 flex-wrap items-center gap-1.5 text-xs">
                <span className="inline-flex items-center gap-1 rounded-lg bg-muted/70 px-2 py-1">
                  <Users className="h-3 w-3 text-primary" />
                  {faNum(team.memberCount)} عضو
                </span>
                <span className="inline-flex items-center gap-1 rounded-lg bg-muted/70 px-2 py-1 tabular-nums">
                  {faNum(team.openTaskCount)} وظیفهٔ باز
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-7 text-xs"
                  onClick={() => setEditTeam(team)}
                >
                  ویرایش
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-7 text-xs"
                  onClick={() => handleToggleActive(team)}
                >
                  {team.isActive ? (
                    <>
                      <Archive className="ml-1 h-3 w-3" />
                      آرشیو
                    </>
                  ) : (
                    <>
                      <ArchiveRestore className="ml-1 h-3 w-3" />
                      فعال‌سازی
                    </>
                  )}
                </Button>
              </div>
            )}
          </div>
        ))}
        {!isProjectManager && (
          <p className="text-xs text-muted-foreground">
            مدیریت تیم‌ها فقط برای مدیر پروژه فعال است.
          </p>
        )}
      </CardContent>

      {/* ایجاد تیم */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>ایجاد تیم جدید</DialogTitle>
            <DialogDescription>
              تیم به همین پروژه تعلق دارد و در پروژه‌های دیگر معنایی ندارد.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="team-name">نام تیم *</Label>
              <Input
                id="team-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="مثلاً تیم طراحی محصول"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="team-desc">توضیح (اختیاری)</Label>
              <Textarea
                id="team-desc"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="حوزهٔ کاری تیم..."
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
              لغو
            </Button>
            <Button type="button" disabled={pending || name.trim().length < 2} onClick={handleCreate}>
              {pending ? "در حال ایجاد..." : "ایجاد تیم"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ویرایش تیم */}
      <Dialog open={Boolean(editTeam)} onOpenChange={(o) => !o && setEditTeam(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>ویرایش تیم «{editTeam?.name}»</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="team-edit-name">نام تیم</Label>
              <Input
                id="team-edit-name"
                value={editTeam?.name ?? ""}
                onChange={(e) =>
                  setEditTeam((t) => (t ? { ...t, name: e.target.value } : t))
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="team-edit-desc">توضیح</Label>
              <Textarea
                id="team-edit-desc"
                rows={2}
                value={editTeam?.description ?? ""}
                onChange={(e) =>
                  setEditTeam((t) => (t ? { ...t, description: e.target.value } : t))
                }
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setEditTeam(null)}>
              لغو
            </Button>
            <Button type="button" disabled={pending} onClick={handleSaveEdit}>
              {pending ? "در حال ذخیره..." : "ذخیره"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* انتقال وظایف پیش از آرشیو */}
      <Dialog open={Boolean(moveTeam)} onOpenChange={(o) => !o && setMoveTeam(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>انتقال وظایف تیم «{moveTeam?.name}»</DialogTitle>
            <DialogDescription>
              پیش از آرشیو، وظایف این تیم باید به تیم دیگری منتقل شوند.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label>تیم مقصد</Label>
            <Select value={moveTargetId} onValueChange={setMoveTargetId}>
              <SelectTrigger>
                <SelectValue placeholder="انتخاب تیم مقصد" />
              </SelectTrigger>
              <SelectContent>
                {teams
                  .filter((t) => t.id !== moveTeam?.id && t.isActive)
                  .map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.name}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setMoveTeam(null)}>
              لغو
            </Button>
            <Button type="button" disabled={pending} onClick={handleMove}>
              <MoveRight className="ml-1 h-4 w-4" />
              {pending ? "در حال انتقال..." : "انتقال وظایف"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

export function CrossTeamGrants({
  projectId,
  grants,
  teams,
  members,
  isProjectManager,
}: {
  projectId: string;
  grants: TeamGrantView[];
  teams: { id: string; name: string; isActive?: boolean }[];
  members: { userId: string; name: string }[];
  isProjectManager: boolean;
}) {
  const router = useRouter();
  const [sourceTeamId, setSourceTeamId] = useState("");
  const [targetType, setTargetType] = useState<"TEAM" | "USER">("TEAM");
  const [targetId, setTargetId] = useState("");
  const [resourceType, setResourceType] = useState("TASK");
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState(false);

  const activeTeams = useMemo(() => teams.filter((t) => t.isActive), [teams]);

  async function handleCreate() {
    if (!sourceTeamId || !targetId) {
      toast.error("تیم مبدأ و مقصد مشاهده را انتخاب کنید.", { duration: Infinity });
      return;
    }
    setPending(true);
    const res = await createTeamGrant(projectId, {
      sourceTeamId,
      targetType,
      targetId,
      resourceType: resourceType as "TASK" | "REPORT" | "ACTIVITY" | "ALL",
      reason,
    });
    setPending(false);
    if (!res.ok) {
      toast.error(res.error || "ثبت مجوز انجام نشد.", { duration: Infinity });
      return;
    }
    toast.success("مجوز مشاهدهٔ بین‌تیمی ثبت شد.");
    setSourceTeamId("");
    setTargetId("");
    setReason("");
    router.refresh();
  }

  async function handleRevoke(grantId: string) {
    const res = await revokeTeamGrant(projectId, grantId);
    if (!res.ok) {
      toast.error(res.error || "لغو مجوز انجام نشد.", { duration: Infinity });
      return;
    }
    toast.success("مجوز لغو شد و از همین لحظه اعمال می‌شود.");
    router.refresh();
  }

  return (
    <Card className="rounded-2xl shadow-xs">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-1.5 text-base">
          <Eye className="h-4 w-4 text-primary" />
          دسترسی بین تیم‌ها
        </CardTitle>
        <p className="mt-1 text-xs text-muted-foreground leading-6">
          پیش‌فرض بسته است. مدیر پروژه می‌تواند مشاهدهٔ داده‌های انتخاب‌شدهٔ یک تیم را برای یک تیم کامل یا
          اشخاص مشخص باز کند؛ مشاهده فقط‌خواندنی است و هر تغییر در تاریخچه ثبت می‌شود.
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        {grants.length === 0 ? (
          <p className="rounded-xl bg-muted/45 p-3 text-xs text-muted-foreground">
            هنوز مجوز مشاهدهٔ بین‌تیمی صادر نشده است.
          </p>
        ) : (
          <div className="space-y-2">
            {grants.map((grant) => (
              <div
                key={grant.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/70 bg-card/70 px-3 py-2.5 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-foreground">
                    مشاهدهٔ «{grant.sourceTeamName}» ←{" "}
                    {grant.targetTeamName
                      ? `تیم «${grant.targetTeamName}»`
                      : `${grant.targetUserName ?? "کاربر"}`}
                  </p>
                  <p className="mt-0.5 text-muted-foreground">
                    نوع داده: {RESOURCE_LABELS[grant.resourceType] ?? grant.resourceType}
                    {grant.reason ? ` · دلیل: ${grant.reason}` : ""}
                  </p>
                </div>
                {isProjectManager && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-7 text-xs text-rose-600"
                    onClick={() => handleRevoke(grant.id)}
                  >
                    <ShieldX className="ml-1 h-3.5 w-3.5" />
                    لغو مجوز
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}

        {isProjectManager && (
          <div className="space-y-3 rounded-xl border border-dashed border-border/80 p-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>تیم مبدأ داده</Label>
                <Select value={sourceTeamId} onValueChange={setSourceTeamId}>
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue placeholder="انتخاب تیم مبدأ" />
                  </SelectTrigger>
                  <SelectContent>
                    {activeTeams.map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>نوع دادهٔ قابل مشاهده</Label>
                <Select value={resourceType} onValueChange={setResourceType}>
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="TASK">وظایف</SelectItem>
                    <SelectItem value="REPORT">گزارش‌ها</SelectItem>
                    <SelectItem value="ACTIVITY">فعالیت‌ها</SelectItem>
                    <SelectItem value="ALL">همهٔ داده‌ها</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>مقصد مشاهده</Label>
                <Select value={targetType} onValueChange={(v) => setTargetType(v as "TEAM" | "USER")}>
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="TEAM">یک تیم کامل</SelectItem>
                    <SelectItem value="USER">اشخاص مشخص</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>{targetType === "TEAM" ? "تیم مشاهده‌کننده" : "کاربر مشاهده‌کننده"}</Label>
                <Select value={targetId} onValueChange={setTargetId}>
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue placeholder="انتخاب مقصد" />
                  </SelectTrigger>
                  <SelectContent>
                    {targetType === "TEAM"
                      ? activeTeams.map((t) => (
                          <SelectItem key={t.id} value={t.id}>
                            {t.name}
                          </SelectItem>
                        ))
                      : members.map((m) => (
                          <SelectItem key={m.userId} value={m.userId}>
                            {m.name}
                          </SelectItem>
                        ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="grant-reason">دلیل یا توضیح (اختیاری)</Label>
              <Input
                id="grant-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="مثلاً هماهنگی تست نسخهٔ پایدار"
              />
            </div>
            <div className="flex justify-end">
              <Button type="button" size="sm" disabled={pending} onClick={handleCreate}>
                {pending ? "در حال ثبت..." : "ثبت مجوز مشاهده"}
              </Button>
            </div>
          </div>
        )}
        {!isProjectManager && (
          <p className="text-xs text-muted-foreground">
            تنظیم دسترسی بین تیم‌ها فقط برای مدیر پروژه فعال است.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

/** رفرش دادهٔ تیم‌ها پس از عملیات سمت سرور (برای استفادهٔ محلی). */
export async function refreshTeams(projectId: string) {
  return listProjectTeams(projectId, { withCounts: true });
}
