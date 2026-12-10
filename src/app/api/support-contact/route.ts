import { NextResponse } from "next/server";
import { getSupportContact } from "@/lib/settings";

/**
 * BDR-169-38: نشانی کانال پشتیبانی نباید در HTML اولیهٔ صفحهٔ عمومی چاپ شود.
 * این مسیر فقط پس از تعامل کاربر (فوکوس/کلیک روی دکمهٔ کانال) فراخوانی می‌شود
 * و مقدار کانال را فقط داخل href برمی‌گرداند، نه به‌عنوان متن.
 */

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^[+\d[\]()\s\u06F0-\u06F9-]{6,20}$/;

export async function GET() {
  const value = (await getSupportContact()).trim();
  if (!value) {
    return NextResponse.json({ kind: "none" }, { headers: { "Cache-Control": "no-store" } });
  }
  if (EMAIL_RE.test(value)) {
    return NextResponse.json(
      {
        kind: "email",
        href: `mailto:${value}?subject=${encodeURIComponent("درخواست بازیابی رمز عبور")}`,
        label: "ایمیل به پشتیبانی",
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  }
  if (PHONE_RE.test(value)) {
    const digits = value.replace(/[^\d+]/g, "");
    return NextResponse.json(
      { kind: "phone", href: `tel:${digits}`, label: "تماس با پشتیبانی" },
      { headers: { "Cache-Control": "no-store" } }
    );
  }
  if (/^https?:\/\/\S+$/i.test(value)) {
    return NextResponse.json(
      { kind: "url", href: value, label: "گفت‌وگو با پشتیبانی" },
      { headers: { "Cache-Control": "no-store" } }
    );
  }
  return NextResponse.json(
    {
      kind: "text",
      href: null,
      label: "کانال پشتیبانی سازمان",
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
