// BDR-169-37 (v1.6.9): سربرگ پروژه در نمای کارفرما
// فقط نام پروژه، وضعیت به زبان ساده، مسئول ارتباط (مدیر پروژه) و دو اقدام اصلی:
// «پیام به مسئول پروژه» و «ثبت درخواست». بدون نام اعضا، گروه‌ها یا اصطلاحات داخلی.

import Link from "next/link";
import { Flag, MessageSquarePlus, Send, UserCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/format";

export function ClientProjectHeader({
  projectId,
  name,
  statusLabel,
  color,
  ownerName,
  deadline,
  deadlineText,
}: {
  projectId: string;
  name: string;
  statusLabel: string;
  color: string;
  ownerName: string | null;
  deadline: Date | null;
  deadlineText: string | null;
}) {
  return (
    <section
      className="relative mb-5 overflow-hidden rounded-[10px] p-4 text-white shadow-[0_14px_38px_-16px_rgba(49,11,62,0.55)] sm:mb-6 sm:p-6"
      style={{
        background: "linear-gradient(135deg, #4b0862 0%, #6b1380 55%, #842393 100%)",
      }}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-24 -top-24 h-64 w-64 rounded-full bg-white/10 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 right-12 h-56 w-56 rounded-full bg-brand-gold/10 blur-3xl"
      />

      <div className="relative z-10 flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="inline-block h-3.5 w-3.5 shrink-0 rounded-full ring-2 ring-white/40"
              style={{ backgroundColor: color }}
            />
            <h1 className="text-lg font-extrabold tracking-tight text-white sm:text-xl md:text-2xl">
              {name}
            </h1>
            {/* وضعیت پروژه به زبان سادهٔ کارفرما */}
            <span className="inline-flex items-center rounded-full border border-white/25 bg-white/15 px-2.5 py-0.5 text-xs font-medium text-white backdrop-blur-sm">
              {statusLabel}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-white/85 md:text-sm">
            {/* BDR-169-37 §7: تنها نام نمایش‌داده‌شده، مدیر پروژه است */}
            {ownerName && (
              <span className="inline-flex items-center gap-1.5">
                <UserCheck className="h-4 w-4 shrink-0 text-brand-gold" />
                مسئول ارتباط: <span className="font-semibold text-white">{ownerName}</span>
              </span>
            )}
            <span className="inline-flex items-center gap-1.5">
              <Flag className="h-4 w-4 shrink-0 text-brand-gold" />
              موعد تحویل:{" "}
              <span className="font-semibold text-white tabular-nums">
                {formatDate(deadline)}
              </span>
              {deadlineText && <span className="text-white/75">({deadlineText})</span>}
            </span>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Button
            asChild
            size="sm"
            className="bg-brand-gold font-bold text-[#3a2604] shadow-sm hover:bg-brand-gold/90 hover:text-[#3a2604]"
          >
            <Link href={`/client/messages?project=${projectId}`}>
              <MessageSquarePlus className="ml-1.5 h-4 w-4" />
              پیام به مسئول پروژه
            </Link>
          </Button>
          <Button
            asChild
            size="sm"
            variant="outline"
            className="border-white/30 bg-white/10 text-white hover:bg-white/20 hover:text-white"
          >
            <Link href="#requests">
              <Send className="ml-1.5 h-4 w-4" />
              ثبت درخواست
            </Link>
          </Button>
        </div>
      </div>
    </section>
  );
}
