"use client";

import { useActionState, useMemo, useState } from "react";
import { FolderPlus, Users, CheckCircle2 } from "lucide-react";
import { createProject } from "@/lib/actions/projects";
import type { ActionState } from "@/lib/actions/auth";
import {
  CANONICAL_PROJECT_STATUS_KEYS,
  FORM_SAVE_STATUS,
  PROJECT_COLORS,
  PROJECT_PHASE,
  PROJECT_PHASE_KEYS,
  PROJECT_STATUS,
  TEAM_VOCAB,
  type ProjectPhaseKey,
} from "@/lib/constants";
import { faNum, todayIsoDate } from "@/lib/format";
import {
  PROJECT_STARTER_TEMPLATES,
  getStarterTemplate,
  type StarterTemplateId,
} from "@/lib/workflow-helpers";
import { PROJECT_ROLES, PROJECT_ROLE_KEYS, type CanonicalProjectRole } from "@/lib/project-roles";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { JalaliDatePicker } from "@/components/app/jalali-date-picker";
import { UserAvatar } from "@/components/app/user-avatar";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

const initialState: ActionState = { ok: false };

export type WizardUser = {
  id: string;
  name: string;
  username?: string;
  jobTitle?: string;
  avatarUrl?: string | null;
};
export type WizardTeam = {
  id: string;
  name: string;
  memberIds: string[];
};

type SelectedMember = { userId: string; role: CanonicalProjectRole };

export function NewProjectForm({
  users,
  teams,
  currentUserId,
}: {
  users: WizardUser[];
  teams: WizardTeam[];
  currentUserId: string;
}) {
  const [state, formAction, pending] = useActionState(createProject, initialState);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [teamPlan, setTeamPlan] = useState<"single" | "multi">("single");
  const [projectTeams, setProjectTeams] = useState<string[]>([]);
  const [newTeamName, setNewTeamName] = useState("");
  const [myTeamName, setMyTeamName] = useState("");

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [goal, setGoal] = useState("");
  const [clientName, setClientName] = useState("");
  const [clientEmail, setClientEmail] = useState("");
  const [startDate, setStartDate] = useState(() => todayIsoDate());
  const [deadline, setDeadline] = useState("");
  const [status, setStatus] = useState("ACTIVE");
  const [phase, setPhase] = useState<ProjectPhaseKey>("ANALYSIS");
  const [color, setColor] = useState<string>(PROJECT_COLORS[0]);
  const [templateId, setTemplateId] = useState<StarterTemplateId>("EMPTY");
  const [defaultTeam, setDefaultTeam] = useState("تیم توسعه");
  const [selectedTaskKeys, setSelectedTaskKeys] = useState<string[]>([]);
  const [stepError, setStepError] = useState("");

  const [memberSearch, setMemberSearch] = useState("");
  const [selected, setSelected] = useState<SelectedMember[]>([]);
  const [myRole, setMyRole] = useState<CanonicalProjectRole>("PROJECT_MANAGER");

  const currentTemplate = useMemo(() => getStarterTemplate(templateId), [templateId]);

  const me = users.find((u) => u.id === currentUserId);
  const candidates = useMemo(
    () =>
      users
        .filter((u) => u.id !== currentUserId)
        .filter(
          (u) =>
            !memberSearch.trim() ||
            u.name.includes(memberSearch.trim()) ||
            (u.username ?? "").includes(memberSearch.trim().toLowerCase())
        ),
    [users, currentUserId, memberSearch]
  );
  const selectedIds = new Set(selected.map((s) => s.userId));
  const hasPm = myRole === "PROJECT_MANAGER" || selected.some((s) => s.role === "PROJECT_MANAGER");
  const managerCount = (myRole === "PROJECT_MANAGER" ? 1 : 0) + selected.filter((s) => s.role === "PROJECT_MANAGER").length;
  const [memberTeams, setMemberTeams] = useState<Record<string, string>>({});

  function handleSelectTemplate(nextId: StarterTemplateId) {
    setTemplateId(nextId);
    const tpl = getStarterTemplate(nextId);
    setSelectedTaskKeys(tpl.tasks.map((t) => t.key));
  }

  function toggleTaskKey(key: string, checked: boolean) {
    setSelectedTaskKeys((prev) =>
      checked ? Array.from(new Set([...prev, key])) : prev.filter((k) => k !== key)
    );
  }

  function toggleMember(userId: string, checked: boolean, role: CanonicalProjectRole = "EXECUTOR") {
    setSelected((prev) =>
      checked
        ? [...prev.filter((p) => p.userId !== userId), { userId, role }]
        : prev.filter((p) => p.userId !== userId)
    );
  }

  function addWholeTeam(team: WizardTeam) {
    setSelected((prev) => {
      const existing = new Set(prev.map((p) => p.userId));
      const additions = team.memberIds
        .filter((id) => id !== currentUserId && !existing.has(id))
        .map((id) => ({ userId: id, role: "EXECUTOR" as CanonicalProjectRole }));
      return [...prev, ...additions];
    });
  }

  function setRole(userId: string, role: CanonicalProjectRole) {
    setSelected((prev) => prev.map((p) => (p.userId === userId ? { ...p, role } : p)));
  }

  function goStep(next: 1 | 2 | 3) {
    setStepError("");
    if (next >= 2 && name.trim().length < 2) {
      setStepError("ابتدا نام پروژه (حداقل ۲ نویسه) را وارد کنید.");
      return;
    }
    if (next >= 3 && !hasPm) {
      setStepError("هر پروژه حداقل به یک مدیر پروژه نیاز دارد؛ نقش خود یا یکی از اعضا را «مدیر پروژه» کنید.");
      return;
    }
    if (next >= 3 && teamPlan === "multi") {
      if (projectTeams.length === 0) {
        setStepError("در حالت چندتیمی، حداقل یک تیم پروژه تعریف کنید (مرحلهٔ ۲، بخش «چیدمان تیم»).");
        return;
      }
      const valid = new Set(projectTeams.map((t) => t.toLowerCase()));
      const missing = selected.find(
        (s) => !memberTeams[s.userId] || !valid.has(memberTeams[s.userId].toLowerCase())
      );
      if (missing) {
        setStepError("برای همهٔ اعضا تیم پروژه انتخاب کنید (مرحلهٔ ۲، فهرست اعضا).");
        return;
      }
    }
    setStep(next);
  }

  function addProjectTeam() {
    const clean = newTeamName.trim().slice(0, 80);
    if (clean.length < 2) {
      setStepError("نام تیم باید حداقل ۲ نویسه باشد.");
      return;
    }
    if (projectTeams.some((t) => t.toLowerCase() === clean.toLowerCase())) {
      setStepError("تیمی با این نام قبلاً اضافه شده است.");
      return;
    }
    setStepError("");
    setProjectTeams((prev) => [...prev, clean]);
    setNewTeamName("");
  }

  function removeProjectTeam(name: string) {
    setProjectTeams((prev) => prev.filter((t) => t !== name));
    setMemberTeams((prev) => {
      const next = { ...prev };
      for (const [uid, t] of Object.entries(next)) {
        if (t === name) delete next[uid];
      }
      return next;
    });
    if (myTeamName === name) setMyTeamName("");
  }

  const formStatusText = pending
    ? FORM_SAVE_STATUS.SAVING
    : state.error
      ? FORM_SAVE_STATUS.ERROR
      : FORM_SAVE_STATUS.DIRTY;

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="name" value={name} />
      <input type="hidden" name="description" value={description} />
      <input type="hidden" name="goal" value={goal} />
      <input type="hidden" name="clientName" value={clientName} />
      <input type="hidden" name="clientEmail" value={clientEmail} />
      <input type="hidden" name="startDate" value={startDate} />
      <input type="hidden" name="deadline" value={deadline} />
      <input type="hidden" name="status" value={status} />
      <input type="hidden" name="phase" value={phase} />
      <input type="hidden" name="color" value={color} />
      <input type="hidden" name="templateId" value={templateId} />
      {selectedTaskKeys.map((k) => (
        <input key={k} type="hidden" name="starterTask" value={k} />
      ))}
      <input type="hidden" name="myRole" value={myRole} />
      <input type="hidden" name="projectTeams" value={JSON.stringify(projectTeams)} />
      <input
        type="hidden"
        name="members"
        value={JSON.stringify(
          selected.map((s) => ({
            userId: s.userId,
            role: s.role,
            teamName: teamPlan === "multi" ? memberTeams[s.userId] : undefined,
          }))
        )}
      />

      <Card>
        <CardHeader className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-lg">
              <FolderPlus className="h-5 w-5 text-primary" />
              {step === 1 && "مرحلهٔ ۱ از ۳: اطلاعات پروژه"}
              {step === 2 && "مرحلهٔ ۲ از ۳: انتخاب اعضا"}
              {step === 3 && "مرحلهٔ ۳ از ۳: بررسی و ساخت"}
            </CardTitle>
            <span className="text-xs text-muted-foreground">{formStatusText}</span>
          </div>
          <div className="grid grid-cols-3 gap-2" aria-label="مراحل ساخت پروژه">
            {([1, 2, 3] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => goStep(s)}
                className={cn(
                  "rounded-lg border px-3 py-2 text-right text-xs font-medium transition-colors",
                  step === s
                    ? "border-primary bg-brand-soft text-primary"
                    : "border-border bg-muted/40 text-foreground"
                )}
              >
                {s === 1 && "۱. اطلاعات"}
                {s === 2 && "۲. اعضا"}
                {s === 3 && "۳. بررسی"}
              </button>
            ))}
          </div>
        </CardHeader>

        <CardContent className="space-y-5">
          {step === 1 && (
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2 sm:col-span-2">
                  <Label htmlFor="p-name">نام پروژه</Label>
                  <Input
                    id="p-name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="مثلاً فروشگاه آنلاین"
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="p-status">وضعیت پروژه</Label>
                  <Select value={status} onValueChange={setStatus}>
                    <SelectTrigger id="p-status" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {CANONICAL_PROJECT_STATUS_KEYS.map((k) => (
                        <SelectItem key={k} value={k}>
                          {PROJECT_STATUS[k].label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="p-default-team">نام تیم پروژهٔ اصلی</Label>
                  <Input
                    id="p-default-team"
                    name="defaultTeamName"
                    value={defaultTeam}
                    onChange={(e) => setDefaultTeam(e.target.value)}
                    placeholder="تیم توسعه"
                    maxLength={80}
                  />
                  <p className="text-xs leading-5 text-muted-foreground">
                    در چیدمان «تک‌تیمی» همهٔ اعضای اولیه به این تیم متصل می‌شوند؛ با انتخاب
                    «چندتیمی» در مرحلهٔ بعد می‌توانید تیم هر عضو را جدا تعیین کنید.
                  </p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="p-phase">فاز پروژه</Label>
                  <Select value={phase} onValueChange={(v) => setPhase(v as ProjectPhaseKey)}>
                    <SelectTrigger id="p-phase" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {PROJECT_PHASE_KEYS.map((k) => (
                        <SelectItem key={k} value={k}>
                          {PROJECT_PHASE[k].label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>تاریخ شروع</Label>
                  <JalaliDatePicker value={startDate} onChange={setStartDate} />
                </div>
                <div className="space-y-2">
                  <Label>موعد هدف</Label>
                  <JalaliDatePicker value={deadline} onChange={setDeadline} />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="p-desc">توضیح یک‌خطی هدف پروژه</Label>
                <Textarea
                  id="p-desc"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="این پروژه برای چه کاری است؟"
                  rows={2}
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="p-client">نام هماهنگ‌کننده (اختیاری)</Label>
                  <Input id="p-client" value={clientName} onChange={(e) => setClientName(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="p-goal">هدف کلی</Label>
                  <Input id="p-goal" value={goal} onChange={(e) => setGoal(e.target.value)} />
                </div>
              </div>
              <div className="space-y-2">
                <Label>رنگ پروژه</Label>
                <div className="flex flex-wrap gap-2">
                  {PROJECT_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setColor(c)}
                      aria-label={`رنگ ${c}`}
                      className={cn(
                        "h-7 w-7 rounded-full border-2",
                        color === c ? "border-foreground" : "border-transparent"
                      )}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>
              <div className="space-y-2">
                <Label>قالب شروع پروژه</Label>
                <div className="grid gap-2 sm:grid-cols-3">
                  {PROJECT_STARTER_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => handleSelectTemplate(tpl.id as StarterTemplateId)}
                      className={cn(
                        "rounded-lg border p-3 text-right text-xs transition-colors",
                        templateId === tpl.id
                          ? "border-primary bg-brand-soft text-primary"
                          : "hover:bg-muted"
                      )}
                    >
                      <span className="block font-medium">{tpl.label}</span>
                      <span className="mt-1 block text-muted-foreground">{tpl.summary}</span>
                    </button>
                  ))}
                </div>
              </div>
              {currentTemplate.tasks.length > 0 && (
                <div className="space-y-2 rounded-xl border p-3">
                  <Label>وظایف اولیهٔ پیشنهادی</Label>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {currentTemplate.tasks.map((t) => (
                      <label
                        key={t.key}
                        className="flex items-start gap-2 rounded-lg border bg-card p-2 text-xs"
                      >
                        <Checkbox
                          checked={selectedTaskKeys.includes(t.key)}
                          onCheckedChange={(v) => toggleTaskKey(t.key, v === true)}
                        />
                        <span>{t.title}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div className="space-y-2 rounded-xl border bg-muted/30 p-3">
                <Label>نقش شما در این پروژه</Label>
                <div className="flex flex-wrap gap-2">
                  {PROJECT_ROLE_KEYS.map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setMyRole(r)}
                      className={cn(
                        "rounded-full border px-3 py-1.5 text-xs font-medium",
                        myRole === r
                          ? "border-primary bg-brand-soft text-primary"
                          : "bg-card text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {PROJECT_ROLES[r].label}
                    </button>
                  ))}
                </div>
                <p className="text-xs text-muted-foreground">
                  هر پروژه حداقل به یک مدیر پروژه نیاز دارد؛ اگر نقش خود را تغییر می‌دهید برای یکی از اعضا نقش «مدیر پروژه» بگذارید.
                </p>
              </div>

              {teams.length > 0 && (
                <div className="space-y-2">
                  <Label>افزودن گروهی اعضای یک دپارتمان سازمانی</Label>
                  <div className="flex flex-wrap gap-2">
                    {teams.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => addWholeTeam(t)}
                        className="rounded-full border bg-card px-3 py-1.5 text-xs hover:border-primary/40"
                      >
                        <Users className="ml-1 inline h-3 w-3" />
                        {t.name} ({faNum(t.memberIds.length)} عضو)
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* BDR-07/BDR-169-56: چیدمان تیم پروژه — تک‌تیمی ساده یا چندتیمی شفاف */}
              <div className="space-y-3 rounded-xl border bg-muted/30 p-3">
                <Label>چیدمان تیم پروژه</Label>
                <p className="text-xs text-muted-foreground">{TEAM_VOCAB.projectTeamHelper}</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    aria-pressed={teamPlan === "single"}
                    onClick={() => setTeamPlan("single")}
                    className={cn(
                      "rounded-lg border p-3 text-right text-xs transition-colors",
                      teamPlan === "single"
                        ? "border-primary bg-brand-soft text-primary"
                        : "hover:bg-muted"
                    )}
                  >
                    <span className="block font-semibold">تک‌تیمی (ساده)</span>
                    <span className="mt-1 block leading-5 text-muted-foreground">
                      همهٔ اعضا به تیم پروژهٔ اصلی «{defaultTeam || "تیم توسعه"}» متصل می‌شوند.
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={teamPlan === "multi"}
                    onClick={() => {
                      setTeamPlan("multi");
                      if (projectTeams.length === 0 && defaultTeam.trim()) {
                        setProjectTeams([defaultTeam.trim()]);
                      }
                    }}
                    className={cn(
                      "rounded-lg border p-3 text-right text-xs transition-colors",
                      teamPlan === "multi"
                        ? "border-primary bg-brand-soft text-primary"
                        : "hover:bg-muted"
                    )}
                  >
                    <span className="block font-semibold">چندتیمی</span>
                    <span className="mt-1 block leading-5 text-muted-foreground">
                      تیم پروژهٔ هر عضو را جدا تعیین می‌کنید؛ دید داده‌ها بر اساس تیم پروژه است.
                    </span>
                  </button>
                </div>

                {teamPlan === "multi" && (
                  <div className="space-y-2">
                    <div className="flex gap-2">
                      <Input
                        value={newTeamName}
                        onChange={(e) => setNewTeamName(e.target.value)}
                        placeholder="نام تیم پروژه (مثلاً تیم طراحی)"
                        maxLength={80}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            addProjectTeam();
                          }
                        }}
                      />
                      <Button type="button" variant="outline" onClick={addProjectTeam} className="shrink-0">
                        افزودن تیم پروژه
                      </Button>
                    </div>
                    {projectTeams.length === 0 ? (
                      <p className="text-xs text-muted-foreground">
                        هنوز تیم پروژه‌ای تعریف نشده است؛ حداقل یک تیم لازم است.
                      </p>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {projectTeams.map((t) => (
                          <span
                            key={t}
                            className="inline-flex items-center gap-1 rounded-full border bg-card px-2.5 py-1 text-xs"
                          >
                            {t}
                            <button
                              type="button"
                              onClick={() => removeProjectTeam(t)}
                              className="text-rose-600 hover:text-rose-700"
                              aria-label={`حذف تیم ${t}`}
                            >
                              ×
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="text-muted-foreground">تیم شما:</span>
                      <Select
                        value={myTeamName || projectTeams[0] || ""}
                        onValueChange={setMyTeamName}
                      >
                        <SelectTrigger className="h-8 w-40 text-xs" aria-label="تیم شما">
                          <SelectValue placeholder="انتخاب تیم" />
                        </SelectTrigger>
                        <SelectContent>
                          {projectTeams.map((t) => (
                            <SelectItem key={t} value={t} className="text-xs">
                              {t}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="member-search">جست‌وجوی کاربران سازمان</Label>
                <Input
                  id="member-search"
                  value={memberSearch}
                  onChange={(e) => setMemberSearch(e.target.value)}
                  placeholder="نام یا نام کاربری…"
                />
              </div>

              <div className="max-h-72 space-y-2 overflow-y-auto rounded-xl border p-2">
                {candidates.length === 0 && (
                  <p className="p-3 text-center text-xs text-muted-foreground">کاربری یافت نشد.</p>
                )}
                {candidates.map((u) => (
                  <div
                    key={u.id}
                    className={cn(
                      "flex items-center gap-3 rounded-lg border p-2",
                      selectedIds.has(u.id) && "border-primary/40 bg-brand-soft/30"
                    )}
                  >
                    <Checkbox
                      checked={selectedIds.has(u.id)}
                      onCheckedChange={(v) => toggleMember(u.id, v === true)}
                    />
                    <UserAvatar name={u.name} imageUrl={u.avatarUrl} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{u.name}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {u.jobTitle || (u.username ? `@${u.username}` : "")}
                      </p>
                    </div>
                    {selectedIds.has(u.id) && (
                      <Select
                        value={selected.find((s) => s.userId === u.id)?.role ?? "EXECUTOR"}
                        onValueChange={(v) => setRole(u.id, v as CanonicalProjectRole)}
                      >
                        <SelectTrigger className="h-8 w-40 text-xs" aria-label="نقش عضو">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {PROJECT_ROLE_KEYS.map((r) => (
                            <SelectItem key={r} value={r} className="text-xs">
                              {PROJECT_ROLES[r].label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                    {selectedIds.has(u.id) && teamPlan === "multi" && (
                      <Select
                        value={memberTeams[u.id] ?? projectTeams[0] ?? ""}
                        onValueChange={(v) =>
                          setMemberTeams((prev) => ({ ...prev, [u.id]: v }))
                        }
                      >
                        <SelectTrigger className="h-8 w-36 text-xs" aria-label="تیم عضو در پروژه">
                          <SelectValue placeholder="انتخاب تیم" />
                        </SelectTrigger>
                        <SelectContent>
                          {projectTeams.map((t) => (
                            <SelectItem key={t} value={t} className="text-xs">
                              {t}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  </div>
                ))}
              </div>

              {selected.length > 0 && (
                <p className="text-xs text-muted-foreground">
                  {faNum(selected.length)} عضو انتخاب شده است.
                </p>
              )}
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <div className="rounded-xl border p-4 text-sm">
                <p className="font-semibold">{name}</p>
                {description && <p className="mt-1 text-xs text-muted-foreground">{description}</p>}
                <div className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
                  <p>وضعیت: {PROJECT_STATUS[status as keyof typeof PROJECT_STATUS]?.label}</p>
                  <p>فاز: {PROJECT_PHASE[phase]?.label}</p>
                  <p>موعد: {deadline ? faNum(deadline) : "بدون موعد"}</p>
                  <p>قالب: {getStarterTemplate(templateId).label}</p>
                  <p>وظایف اولیه: {faNum(selectedTaskKeys.length)}</p>
                </div>
              </div>
              <div className="rounded-xl border p-4">
                <p className="mb-2 text-sm font-semibold">چیدمان تیم</p>
                {teamPlan === "single" ? (
                  <p className="text-xs leading-6 text-muted-foreground">
                    تک‌تیمی — همهٔ اعضا در تیم اصلی «{defaultTeam || "تیم توسعه"}» قرار می‌گیرند.
                  </p>
                ) : (
                  <div className="space-y-1.5 text-xs">
                    <p className="text-muted-foreground">
                      چندتیمی — تعداد مدیران پروژه: {faNum(managerCount)}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {projectTeams.map((t) => (
                        <span key={t} className="rounded-full border bg-card px-2.5 py-1">
                          {t}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
              <div className="rounded-xl border p-4">
                <p className="mb-2 text-sm font-semibold">
                  اعضا ({faNum(selected.length + 1)} نفر شامل شما · {faNum(managerCount)} مدیر پروژه)
                </p>
                <ul className="space-y-1.5 text-xs">
                  <li className="flex items-center justify-between gap-2 rounded-lg bg-muted/40 px-3 py-2">
                    <span className="font-medium">{me?.name ?? "شما"}</span>
                    <span>
                      <span className="text-primary">{PROJECT_ROLES[myRole].label}</span>
                      {teamPlan === "multi" && (
                        <span className="text-muted-foreground">
                          {" · "}
                          {myTeamName || projectTeams[0] || "بدون تیم"}
                        </span>
                      )}
                    </span>
                  </li>
                  {selected.map((s) => {
                    const u = users.find((x) => x.id === s.userId);
                    return (
                      <li
                        key={s.userId}
                        className="flex items-center justify-between gap-2 rounded-lg bg-muted/40 px-3 py-2"
                      >
                        <span className="font-medium">{u?.name ?? "—"}</span>
                        <span>
                          {PROJECT_ROLES[s.role].label}
                          {teamPlan === "multi" && (
                            <span className="text-muted-foreground">
                              {" · "}
                              {memberTeams[s.userId] || "بدون تیم"}
                            </span>
                          )}
                        </span>
                      </li>
                    );
                  })}
                </ul>
                <p className="mt-2 text-xs leading-5 text-muted-foreground">
                  اگر چیزی نیاز به اصلاح دارد، با «مرحلهٔ قبل» بدون از دست دادن اطلاعات به مرحلهٔ قبل برگردید.
                </p>
              </div>
              {state.error && (
                <p className="text-sm text-destructive">{state.error}</p>
              )}
            </div>
          )}

          {stepError && <p className="text-sm text-destructive">{stepError}</p>}

          <div className="flex items-center justify-between border-t pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => goStep((step - 1) as 1 | 2 | 3)}
              disabled={step === 1 || pending}
            >
              مرحلهٔ قبل
            </Button>
            {step < 3 ? (
              <Button type="button" onClick={() => goStep((step + 1) as 2 | 3)}>
                مرحلهٔ بعد
              </Button>
            ) : (
              <Button type="submit" disabled={pending}>
                <CheckCircle2 className="ml-1 h-4 w-4" />
                {pending ? "در حال ساخت…" : "ایجاد پروژه"}
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    </form>
  );
}
