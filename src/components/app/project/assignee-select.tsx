"use client";

import { useEffect, useState } from "react";
import { listProjectMembers } from "@/lib/actions/project-members";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

/**
 * انتخاب‌گر مسئول انجام از بین اعضای فعال پروژه (v1.6.6).
 */
export function AssigneeSelect({
  projectId,
  value,
  onChange,
  label = "مسئول انجام",
  className,
}: {
  projectId: string;
  value: string;
  onChange: (v: string) => void;
  label?: string;
  className?: string;
}) {
  const [members, setMembers] = useState<
    { userId: string; name: string; username: string; jobTitle: string }[]
  >([]);

  useEffect(() => {
    if (!projectId) {
      setMembers([]);
      return;
    }
    let cancelled = false;
    listProjectMembers(projectId)
      .then((rows) => {
        if (!cancelled) setMembers(rows);
      })
      .catch(() => {
        if (!cancelled) setMembers([]);
      });
    return () => {
      cancelled = true;
    };
  }, [projectId]);

  return (
    <Select value={value || "NONE"} onValueChange={(v) => onChange(v === "NONE" ? "" : v)}>
      <SelectTrigger aria-label={label} className={className ? className : "w-full"}>
        <SelectValue placeholder={label} />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="NONE">بدون مسئول</SelectItem>
        {members.map((m) => (
          <SelectItem key={m.userId} value={m.userId}>
            {m.name}
            {m.jobTitle ? ` · ${m.jobTitle}` : ""}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
