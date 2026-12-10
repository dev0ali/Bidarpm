"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { listProjectMembers } from "@/lib/actions/project-members";
import { projectRoleLabel } from "@/lib/project-roles";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

type MemberSuggestion = {
  userId: string;
  name: string;
  username: string;
  jobTitle: string;
  roleLabel: string;
};

/**
 * فیلد متن با پشتیبانی از @mention اعضای فعال همان پروژه.
 * هنگام تایپ @ فهرست پیشنهادی اعضای پروژه باز می‌شود و نام کاربری (@username) را درج می‌کند.
 */
export function MentionTextarea({
  projectId,
  value,
  onChange,
  placeholder,
  rows = 3,
  id,
  name,
  className,
}: {
  projectId: string;
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  rows?: number;
  id?: string;
  name?: string;
  className?: string;
}) {
  const ref = useRef<HTMLTextAreaElement | null>(null);
  const [members, setMembers] = useState<MemberSuggestion[]>([]);
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [mentionStart, setMentionStart] = useState<number>(-1);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (!projectId) return;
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

  const filtered = useMemo(() => {
    if (mentionQuery === null) return [];
    const q = mentionQuery.trim().toLowerCase();
    return members
      .filter((m) => m.username)
      .filter(
        (m) =>
          !q ||
          m.username.toLowerCase().includes(q) ||
          m.name.toLowerCase().includes(q) ||
          m.jobTitle.toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [members, mentionQuery]);

  function detectMention(text: string, caret: number) {
    const before = text.slice(0, caret);
    const match = before.match(/(?:^|[\s،؛:(])@([a-zA-Z0-9._-]*)$/);
    if (!match) {
      setMentionQuery(null);
      setMentionStart(-1);
      return;
    }
    const query = match[1] ?? "";
    const atIndex = before.lastIndexOf("@");
    setMentionQuery(query);
    setMentionStart(atIndex);
    setActiveIndex(0);
  }

  function insertMember(member: MemberSuggestion) {
    if (mentionStart < 0) return;
    const caret = ref.current?.selectionStart ?? value.length;
    const prefix = value.slice(0, mentionStart);
    const suffix = value.slice(caret);
    const inserted = `@${member.username} `;
    const next = `${prefix}${inserted}${suffix}`;
    onChange(next);
    setMentionQuery(null);
    setMentionStart(-1);
    requestAnimationFrame(() => {
      if (ref.current) {
        const pos = prefix.length + inserted.length;
        ref.current.focus();
        ref.current.setSelectionRange(pos, pos);
      }
    });
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (mentionQuery === null || filtered.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % filtered.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) => (prev - 1 + filtered.length) % filtered.length);
    } else if (e.key === "Enter" || e.key === "Tab") {
      e.preventDefault();
      const target = filtered[activeIndex];
      if (target) insertMember(target);
    } else if (e.key === "Escape") {
      setMentionQuery(null);
      setMentionStart(-1);
    }
  }

  return (
    <div className="relative">
      <Textarea
        ref={ref}
        id={id}
        name={name}
        rows={rows}
        value={value}
        placeholder={placeholder}
        className={className}
        onChange={(e) => {
          const next = e.target.value;
          onChange(next);
          detectMention(next, e.target.selectionStart ?? next.length);
        }}
        onClick={(e) => {
          detectMention(value, e.currentTarget.selectionStart ?? value.length);
        }}
        onKeyDown={handleKeyDown}
      />

      {mentionQuery !== null && filtered.length > 0 && (
        <div
          role="listbox"
          aria-label="پیشنهاد اعضای پروژه برای منشن"
          className="absolute right-0 top-full z-50 mt-1 w-full max-w-sm rounded-xl border border-border bg-popover p-1.5 shadow-lg"
        >
          <p className="px-2 py-1 text-xs font-medium text-muted-foreground">
            اشاره به عضو پروژه (@username)
          </p>
          {filtered.map((m, idx) => (
            <button
              key={m.userId}
              type="button"
              role="option"
              aria-selected={idx === activeIndex}
              onMouseDown={(e) => {
                e.preventDefault();
                insertMember(m);
              }}
              className={cn(
                "flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-right text-xs transition-colors",
                idx === activeIndex ? "bg-brand-soft text-primary" : "hover:bg-muted"
              )}
            >
              <div className="min-w-0">
                <p className="truncate font-medium text-foreground">
                  {m.name}
                  {m.jobTitle ? ` · ${m.jobTitle}` : ""}
                </p>
                <p className="truncate text-xs text-muted-foreground" dir="ltr">
                  @{m.username}
                </p>
              </div>
              <span className="shrink-0 rounded-md bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">
                {projectRoleLabel(m.roleLabel)}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
