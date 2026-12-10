// BDR-169-37 (v1.6.9): واژگان و کمک‌تابع‌های نمای کارفرما
// کارفرما کاربر غیرفنی و کم‌مراجعه است؛ هیچ وضعیت/شناسه/اصطلاح داخلی
// در پنل کارفرما نمایش داده نمی‌شود — همه‌چیز از نگاشت‌های CLIENT_* می‌آید.

import {
  CLIENT_PROJECT_VIEW,
  CLIENT_PROJECT_STATUS_VIEW,
  CLIENT_REQUEST_STATUS_VIEW,
  CLIENT_CONVERSATION_STATUS_VIEW,
  CLIENT_MILESTONE_VIEW,
} from "@/lib/constants";

/** برچسب سادهٔ «وضعیت + مرحله» پروژه از دید کارفرما؛ نمونه: «در حال ساخت» */
export function clientProjectStatusLabel(status: string, phase?: string | null): string {
  if (phase) {
    const combo = CLIENT_PROJECT_VIEW[`${status}|${phase}`];
    if (combo) return combo;
  }
  return (
    CLIENT_PROJECT_VIEW[status] ??
    CLIENT_PROJECT_STATUS_VIEW[status] ??
    CLIENT_PROJECT_STATUS_VIEW.ACTIVE
  );
}

/** برچسب سادهٔ وضعیت درخواست کارفرما؛ نمونه: «در برنامهٔ کار قرار گرفت» */
export function clientRequestStatusLabel(status: string): string {
  return CLIENT_REQUEST_STATUS_VIEW[status] ?? "دریافت شد";
}

/** برچسب سادهٔ وضعیت گفت‌وگو؛ نمونه: «منتظر پاسخ شما» */
export function clientConversationStatusLabel(status: string): string {
  return CLIENT_CONVERSATION_STATUS_VIEW[status] ?? "در انتظار پاسخ مدیر پروژه";
}

/** برچسب سادهٔ وضعیت نقطه عطف؛ نمونه: «انجام شد» */
export function clientMilestoneStatusLabel(status: string): string {
  return CLIENT_MILESTONE_VIEW[status] ?? "در پیش‌روی";
}

/** اولین جملهٔ متن گزارش — برای خلاصهٔ یک‌جمله‌ای وضعیت در نمای کارفرما */
export function firstSentence(text: string): string {
  const clean = text.trim();
  if (!clean) return "";
  const match = clean.match(/^[^.!?؟!…]*[.!?؟…]/);
  return match ? match[0].trim() : clean;
}
