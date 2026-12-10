"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { updateMyProfile } from "@/lib/actions/profile";
import type { ActionState } from "@/lib/actions/auth";

const initial: ActionState = { ok: false };

export function ProfileForm({
  initial: init,
  teams,
}: {
  initial: {
    displayName: string;
    username: string;
    jobTitle: string;
    bio: string;
    departmentId: string;
  };
  teams: { id: string; name: string }[];
}) {
  const [state, action, pending] = useActionState(updateMyProfile, initial);

  return (
    <form action={action} className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="displayName">نام نمایشی</Label>
          <Input
            id="displayName"
            name="displayName"
            defaultValue={init.displayName}
            placeholder="مثلاً علی رضایی"
            maxLength={60}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="username">نام کاربری (برای منشن)</Label>
          <Input
            id="username"
            name="username"
            defaultValue={init.username}
            placeholder="ali.rezaei"
            dir="ltr"
            maxLength={30}
            required
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="jobTitle">عنوان شغلی</Label>
          <Input
            id="jobTitle"
            name="jobTitle"
            defaultValue={init.jobTitle}
            placeholder="مثلاً مدیر محصول"
            maxLength={100}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="departmentId">دپارتمان اصلی</Label>
          <Select name="departmentId" defaultValue={init.departmentId || "NONE"}>
            <SelectTrigger id="departmentId" className="w-full">
              <SelectValue placeholder="انتخاب دپارتمان" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="NONE">بدون دپارتمان</SelectItem>
              {teams.map((t) => (
                <SelectItem key={t.id} value={t.id}>
                  {t.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <div className="space-y-2">
        <Label htmlFor="bio">توضیح کوتاه (اختیاری)</Label>
        <Textarea
          id="bio"
          name="bio"
          defaultValue={init.bio}
          placeholder="چند خط دربارهٔ نقش شما در سازمان…"
          rows={3}
          maxLength={300}
        />
      </div>
      {state.error && <p className="text-sm text-destructive">{state.error}</p>}
      {state.success && (
        <p className="text-sm text-emerald-600">{state.success}</p>
      )}
      <Button type="submit" disabled={pending}>
        {pending ? "در حال ذخیره…" : "ذخیرهٔ پروفایل"}
      </Button>
    </form>
  );
}
