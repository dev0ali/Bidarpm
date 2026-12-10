"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import {
  createTeam,
  updateTeam,
  addTeamMember,
  removeTeamMember,
} from "@/lib/actions/teams";
import type { ActionState } from "@/lib/actions/auth";

const initial: ActionState = { ok: false };

type SimpleUser = { id: string; name: string; username: string };
type TeamData = {
  id: string;
  name: string;
  description: string;
  isActive: boolean;
  members: SimpleUser[];
};

export function TeamCreateForm() {
  const [state, action, pending] = useActionState(createTeam, initial);

  return (
    <form action={action} className="flex flex-wrap items-end gap-3">
      <div className="min-w-[200px] flex-1 space-y-1.5">
        <Label htmlFor="team-name">نام دپارتمان جدید</Label>
        <Input id="team-name" name="name" placeholder="مثلاً دپارتمان توسعه نرم‌افزار" required />
      </div>
      <div className="min-w-[240px] flex-1 space-y-1.5">
        <Label htmlFor="team-desc">توضیح (اختیاری)</Label>
        <Input id="team-desc" name="description" placeholder="مثلاً دپارتمان فرانت‌اند و بک‌اند" />
      </div>
      <Button type="submit" disabled={pending}>
        {pending ? "در حال ساخت…" : "ساخت دپارتمان"}
      </Button>
      {state.error && <p className="w-full text-sm text-destructive">{state.error}</p>}
      {state.success && <p className="w-full text-sm text-emerald-600">{state.success}</p>}
    </form>
  );
}

export function TeamManageCard({
  team,
  allUsers,
}: {
  team: TeamData;
  allUsers: SimpleUser[];
}) {
  const [updateState, updateAction, updatePending] = useActionState(updateTeam, initial);
  const [addState, addAction, addPending] = useActionState(addTeamMember, initial);
  const [removeState, removeAction, removePending] = useActionState(removeTeamMember, initial);
  const [editMode, setEditMode] = useState(false);

  const memberIds = new Set(team.members.map((m) => m.id));
  const candidates = allUsers.filter((u) => !memberIds.has(u.id));
  const error = updateState.error ?? addState.error ?? removeState.error;
  const success = updateState.success ?? addState.success ?? removeState.success;

  return (
    <div className="rounded-xl border bg-card p-5">
      {!editMode ? (
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-bold">{team.name}</h3>
              <Badge variant={team.isActive ? "default" : "secondary"}>
                {team.isActive ? "فعال" : "غیرفعال"}
              </Badge>
            </div>
            {team.description && (
              <p className="mt-1 text-xs text-muted-foreground">{team.description}</p>
            )}
          </div>
          <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => setEditMode(true)}>
            ویرایش
          </Button>
        </div>
      ) : (
        <form action={updateAction} className="space-y-3">
          <input type="hidden" name="teamId" value={team.id} />
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>نام دپارتمان</Label>
              <Input name="name" defaultValue={team.name} required />
            </div>
            <div className="space-y-1.5">
              <Label>توضیح</Label>
              <Input name="description" defaultValue={team.description} />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Switch id={`active-${team.id}`} name="isActive" value="1" defaultChecked={team.isActive} />
            <Label htmlFor={`active-${team.id}`} className="text-xs">
              دپارتمان فعال باشد
            </Label>
          </div>
          <div className="flex items-center gap-2">
            <Button type="submit" size="sm" disabled={updatePending}>
              {updatePending ? "در حال ذخیره…" : "ذخیره"}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setEditMode(false)}
            >
              انصراف
            </Button>
          </div>
        </form>
      )}

      <div className="mt-4 border-t pt-3">
        <p className="mb-2 text-xs font-medium text-muted-foreground">
          اعضا ({team.members.length} نفر)
        </p>
        <div className="flex flex-wrap gap-1.5">
          {team.members.length === 0 && (
            <span className="text-xs text-muted-foreground">عضوی ندارد</span>
          )}
          {team.members.map((m) => (
            <form key={m.id} action={removeAction} className="contents">
              <input type="hidden" name="teamId" value={team.id} />
              <input type="hidden" name="userId" value={m.id} />
              <button
                type="submit"
                disabled={removePending}
                className="group inline-flex items-center gap-1 rounded-full border bg-background px-2.5 py-1 text-xs hover:border-destructive/40 hover:text-destructive"
                title="حذف از دپارتمان"
              >
                {m.name}
                <span className="text-muted-foreground group-hover:text-destructive">×</span>
              </button>
            </form>
          ))}
        </div>

        {candidates.length > 0 && (
          <form action={addAction} className="mt-3 flex items-center gap-2">
            <input type="hidden" name="teamId" value={team.id} />
            <select
              name="userId"
              className="h-9 min-w-0 flex-1 rounded-lg border bg-background px-2 text-xs"
              aria-label="افزودن عضو"
            >
              {candidates.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}{u.username ? ` (@${u.username})` : ""}
                </option>
              ))}
            </select>
            <Button type="submit" size="sm" variant="outline" className="h-9 text-xs" disabled={addPending}>
              {addPending ? "…" : "افزودن عضو"}
            </Button>
          </form>
        )}
      </div>

      {error && <p className="mt-2 text-xs text-destructive">{error}</p>}
      {success && <p className="mt-2 text-xs text-emerald-600">{success}</p>}
    </div>
  );
}
