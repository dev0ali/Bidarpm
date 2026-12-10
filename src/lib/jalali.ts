import { toJalaali, toGregorian, jalaaliMonthLength } from "jalaali-js";
import { APP_TIMEZONE, getZonedYmd } from "./format";

export type JalaliDate = { jy: number; jm: number; jd: number };

export function toJalali(date: Date | string, timeZone: string = APP_TIMEZONE): JalaliDate {
  const ymd = getZonedYmd(date, timeZone);
  if (!ymd) {
    const fallback = typeof date === "string" ? new Date(date) : date;
    return toJalaali(fallback.getUTCFullYear(), fallback.getUTCMonth() + 1, fallback.getUTCDate());
  }
  return toJalaali(ymd.year, ymd.month, ymd.day);
}

export function jalaliToIso(jy: number, jm: number, jd: number): string {
  const g = toGregorian(jy, jm, jd);
  const mm = String(g.gm).padStart(2, "0");
  const dd = String(g.gd).padStart(2, "0");
  return `${g.gy}-${mm}-${dd}`;
}

export function jalaliMonthStartWeekday(jy: number, jm: number): number {
  const g = toGregorian(jy, jm, 1);
  const utcDay = new Date(Date.UTC(g.gy, g.gm - 1, g.gd)).getUTCDay(); // 0=Sun..6=Sat
  return (utcDay + 1) % 7; // 0=Shanbeh .. 6=Jomeh
}

export function monthLength(jy: number, jm: number): number {
  return jalaaliMonthLength(jy, jm);
}

export const JALALI_MONTHS = [
  "فروردین",
  "اردیبهشت",
  "خرداد",
  "تیر",
  "مرداد",
  "شهریور",
  "مهر",
  "آبان",
  "آذر",
  "دی",
  "بهمن",
  "اسفند",
];

export const WEEK_DAYS = ["ش", "ی", "د", "س", "چ", "پ", "ج"];

export function monthLabel(jy: number, jm: number): string {
  return `${JALALI_MONTHS[jm - 1] ?? ""} ${jy.toLocaleString("fa-IR")}`;
}

export function formatJalaliReadable(isoDate: string): string {
  if (!isoDate) return "";
  const match = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return "";
  const d = new Date(`${isoDate}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return "";
  const j = toJalali(d);
  return `${j.jd.toLocaleString("fa-IR")} ${JALALI_MONTHS[j.jm - 1] ?? ""} ${j.jy.toLocaleString("fa-IR")}`;
}

export function parseMonth(value: string | undefined | null): { jy: number; jm: number } {
  if (value) {
    const match = value.match(/^(\d{4})-(\d{1,2})$/);
    if (match) {
      const jy = Number(match[1]);
      const jm = Number(match[2]);
      if (jm >= 1 && jm <= 12) return { jy, jm };
    }
  }
  const now = toJalali(new Date());
  return { jy: now.jy, jm: now.jm };
}

export function shiftMonth(jy: number, jm: number, delta: number): { jy: number; jm: number } {
  const total = jy * 12 + (jm - 1) + delta;
  const ny = Math.floor(total / 12);
  const nm = (((total % 12) + 12) % 12) + 1;
  return { jy: ny, jm: nm };
}

