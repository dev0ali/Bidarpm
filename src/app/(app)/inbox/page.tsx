import { permanentRedirect } from "next/navigation";

/**
 * BDR-169-52 §3: مسیر /inbox حذف و به مقصد زندهٔ «صندوق و پیام‌ها» هدایت دائمی (۳۰۸) می‌شود.
 * فرم «درخواست سریع» پیشین به دکمهٔ «درخواست سریع» در تب درخواست‌ها منتقل شده است.
 */
export default function InboxRedirectPage() {
  permanentRedirect("/requests");
}
