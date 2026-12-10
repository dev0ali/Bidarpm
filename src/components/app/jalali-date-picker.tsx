"use client";

import { useEffect, useMemo, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  WEEK_DAYS,
  formatJalaliReadable,
  jalaliMonthStartWeekday,
  jalaliToIso,
  monthLabel,
  monthLength,
  shiftMonth,
  toJalali,
} from "@/lib/jalali";
import { todayIsoDate } from "@/lib/format";

function addDaysIso(baseIso: string, days: number): string {
  const d = new Date(`${baseIso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function endOfWeekIso(todayIso: string): string {
  const d = new Date(`${todayIso}T12:00:00Z`);
  const dow = (d.getUTCDay() + 1) % 7; // 0=Shanbeh .. 6=Jomeh
  const delta = Math.max(0, 5 - dow); // پنج‌شنبه پایان هفته کاری
  return addDaysIso(todayIso, delta);
}

export function JalaliDatePicker({
  id,
  name,
  value,
  defaultValue = "",
  onChange,
  placeholder = "انتخاب تاریخ شمسی",
  allowClear = true,
  className,
}: {
  id?: string;
  name?: string;
  value?: string;
  defaultValue?: string;
  onChange?: (isoDate: string) => void;
  placeholder?: string;
  allowClear?: boolean;
  className?: string;
}) {
  const isControlled = value !== undefined;
  const [internalValue, setInternalValue] = useState(defaultValue);
  const currentValue = isControlled ? value : internalValue;

  const [open, setOpen] = useState(false);

  const todayIso = useMemo(() => todayIsoDate(), []);
  const todayJ = useMemo(() => toJalali(new Date(`${todayIso}T12:00:00Z`)), [todayIso]);

  const initialView = useMemo(() => {
    if (currentValue) {
      const d = new Date(`${currentValue}T12:00:00Z`);
      if (!Number.isNaN(d.getTime())) {
        const j = toJalali(d);
        return { jy: j.jy, jm: j.jm };
      }
    }
    return { jy: todayJ.jy, jm: todayJ.jm };
  }, [currentValue, todayJ]);

  const [viewMonth, setViewMonth] = useState(initialView);

  useEffect(() => {
    if (open && currentValue) {
      const d = new Date(`${currentValue}T12:00:00Z`);
      if (!Number.isNaN(d.getTime())) {
        const j = toJalali(d);
        setViewMonth({ jy: j.jy, jm: j.jm });
      }
    }
  }, [open, currentValue]);

  function commit(nextIso: string) {
    if (!isControlled) setInternalValue(nextIso);
    onChange?.(nextIso);
    setOpen(false);
  }

  const daysInMonth = monthLength(viewMonth.jy, viewMonth.jm);
  const offset = jalaliMonthStartWeekday(viewMonth.jy, viewMonth.jm);
  const readable = formatJalaliReadable(currentValue);

  return (
    <div className={cn("relative", className)}>
      {name && <input type="hidden" name={name} value={currentValue} />}
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            id={id}
            type="button"
            variant="outline"
            className={cn(
              "h-9 w-full justify-between px-3 text-right font-normal",
              !readable && "text-muted-foreground"
            )}
          >
            <span className="flex items-center gap-2 truncate tabular-nums">
              <CalendarDays className="h-4 w-4 shrink-0 text-muted-foreground" />
              <span className="truncate">{readable || placeholder}</span>
            </span>
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-72 p-3" dir="rtl">
          <div className="mb-2 flex items-center justify-between">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              aria-label="ماه قبل"
              onClick={() => setViewMonth((v) => shiftMonth(v.jy, v.jm, -1))}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
            <span className="text-sm font-semibold tabular-nums">
              {monthLabel(viewMonth.jy, viewMonth.jm)}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              aria-label="ماه بعد"
              onClick={() => setViewMonth((v) => shiftMonth(v.jy, v.jm, 1))}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
          </div>

          <div className="mb-1 grid grid-cols-7 gap-1 text-center text-xs font-medium text-muted-foreground">
            {WEEK_DAYS.map((w) => (
              <div key={w} className="py-1">
                {w}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {Array.from({ length: offset }).map((_, idx) => (
              <div key={`empty-${idx}`} />
            ))}
            {Array.from({ length: daysInMonth }).map((_, idx) => {
              const jd = idx + 1;
              const iso = jalaliToIso(viewMonth.jy, viewMonth.jm, jd);
              const isSelected = currentValue === iso;
              const isToday = todayIso === iso;
              return (
                <button
                  key={jd}
                  type="button"
                  onClick={() => commit(iso)}
                  className={cn(
                    "flex h-8 w-full items-center justify-center rounded-md text-xs tabular-nums transition-colors",
                    isSelected
                      ? "bg-primary font-semibold text-primary-foreground"
                      : isToday
                        ? "border border-primary/40 bg-brand-soft font-medium text-primary hover:bg-primary/15"
                        : "hover:bg-muted text-foreground"
                  )}
                >
                  {jd.toLocaleString("fa-IR")}
                </button>
              );
            })}
          </div>

          <div className="mt-3 flex flex-wrap gap-1 border-t pt-2.5">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-xs"
              onClick={() => commit(todayIso)}
            >
              امروز
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-xs"
              onClick={() => commit(addDaysIso(todayIso, 1))}
            >
              فردا
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-xs"
              onClick={() => commit(endOfWeekIso(todayIso))}
            >
              پایان هفته
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-xs"
              onClick={() => commit(addDaysIso(todayIso, 7))}
            >
              هفته بعد
            </Button>
            {allowClear && currentValue && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="mr-auto h-7 px-2 text-xs text-rose-600 hover:text-rose-700"
                onClick={() => commit("")}
              >
                پاک کردن
              </Button>
            )}
          </div>
        </PopoverContent>
      </Popover>
      {/* دکمهٔ پاک‌کردن بیرون از دکمهٔ بازکننده — کنترل درون کنترل نهفته مجاز نیست (BDR-169-19) */}
      {allowClear && currentValue && (
        <button
          type="button"
          aria-label="پاک کردن تاریخ"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            commit("");
          }}
          className="absolute left-2 top-1/2 z-10 -translate-y-1/2 rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
