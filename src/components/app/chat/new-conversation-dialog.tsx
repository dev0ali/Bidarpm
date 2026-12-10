"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { PenSquare, Search, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { UserIdentity } from "@/components/app/user-identity";
import { listMessageableUsers, openDirectChat, type MessageableUser } from "@/lib/actions/chat";

/**
 * BDR-169-53: «پیام جدید» — انتخاب‌گر کاربران مجاز.
 * فهرست از سرور می‌آید؛ انتخاب کاربر اتاق موجود را باز می‌کند یا اتاق تازه می‌سازد.
 */
export function NewConversationDialog() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [users, setUsers] = useState<MessageableUser[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (!open || users) return;
    let cancelled = false;
    setLoading(true);
    listMessageableUsers()
      .then((res) => {
        if (cancelled) return;
        if (res.ok) setUsers(res.users ?? []);
        else setError(res.error || "فهرست کاربران در دسترس نیست.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, users]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return users ?? [];
    return (users ?? []).filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        (u.jobTitle ?? "").toLowerCase().includes(q)
    );
  }, [users, query]);

  async function pick(user: MessageableUser) {
    if (busyId) return;
    setBusyId(user.id);
    setError("");
    const res = await openDirectChat(user.id);
    setBusyId(null);
    if (res.ok && res.roomId) {
      setOpen(false);
      router.push(`/requests?tab=messages&room=${res.roomId}`);
      router.refresh();
      return;
    }
    // BDR-169-70 §5 (v1.6.9.8): پیام خطای فارسی اقدام‌پذیر.
    setError(
      res.error ||
        "شروع گفت‌وگو ممکن نشد؛ چند لحظه دیگر دوباره تلاش کنید و در صورت تداوم، موضوع را به مدیر سامانه اطلاع دهید."
    );
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" size="sm" className="h-8 gap-1 rounded-lg px-2.5 text-xs">
          <PenSquare className="h-3.5 w-3.5" aria-hidden="true" />
          پیام جدید
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-base">شروع گفت‌وگوی جدید</DialogTitle>
          <DialogDescription>
            فقط همکارانی که در پروژه‌های مشترک با شما هستند نمایش داده می‌شوند.
          </DialogDescription>
        </DialogHeader>
        <div className="relative">
          <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="جست‌وجوی نام یا سمت…"
            aria-label="جست‌وجوی کاربر"
            className="h-9 pr-9 text-sm"
          />
        </div>
        <div className="max-h-72 space-y-1 overflow-y-auto" role="listbox" aria-label="کاربران مجاز">
          {loading && (
            <p className="flex items-center gap-2 p-3 text-xs text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              در حال بارگذاری…
            </p>
          )}
          {!loading && error && (
            <p className="rounded-lg bg-rose-50 p-3 text-xs text-rose-700">{error}</p>
          )}
          {!loading && !error && filtered.length === 0 && (
            <div className="p-3 text-xs leading-6 text-muted-foreground">
              <p className="mb-3">
                کاربری برای شروع گفت‌وگو در دسترس نیست. پس از عضویت در پروژهٔ مشترک، همکاران آن
                پروژه اینجا نمایش داده می‌شوند.
              </p>
              {/* BDR-169-70 §2 (v1.6.9.8): اقدام جایگزین در حالت خالی */}
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 rounded-lg px-3 text-xs"
                onClick={() => {
                  setOpen(false);
                  router.push("/requests");
                }}
              >
                بازگشت به درخواست‌ها
              </Button>
            </div>
          )}
          {filtered.map((u) => (
            <button
              key={u.id}
              type="button"
              role="option"
              aria-selected={false}
              disabled={Boolean(busyId)}
              onClick={() => pick(u)}
              className="flex w-full items-center gap-2 rounded-lg border border-transparent px-2 py-1.5 text-right transition-colors hover:border-border hover:bg-muted"
            >
              <UserIdentity
                name={u.name}
                jobTitle={u.jobTitle}
                roleLabel="عضو سازمان"
                imageUrl={u.avatarUrl}
                id={u.id}
                size="sm"
                className="min-w-0 flex-1"
              />
              {busyId === u.id && (
                <Loader2 className="h-4 w-4 shrink-0 animate-spin text-primary" aria-hidden="true" />
              )}
            </button>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
