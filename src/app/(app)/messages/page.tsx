import { permanentRedirect } from "next/navigation";
import { requireUser } from "@/lib/session";
import { openDirectChat } from "@/lib/actions/chat";

export const dynamic = "force-dynamic";

/**
 * BDR-169-52: مسیر قدیمی /messages به مقصد واحد «صندوق و پیام‌ها» هدایت دائمی (۳۰۸) می‌شود.
 * پارامتر room حفظ می‌شود تا لینک‌های ذخیره‌شده نشکنند؛ ?with= همچنان گفت‌وگو را باز می‌کند.
 */
export default async function MessagesRedirectPage({
  searchParams,
}: {
  searchParams: Promise<{ room?: string; with?: string }>;
}) {
  await requireUser();
  const sp = await searchParams;

  if (sp.with) {
    const res = await openDirectChat(sp.with);
    if (res.ok && res.roomId) {
      permanentRedirect(`/requests?tab=messages&room=${encodeURIComponent(res.roomId)}`);
    }
    permanentRedirect("/requests?tab=messages");
  }

  const params = new URLSearchParams({ tab: "messages" });
  if (sp.room) params.set("room", sp.room);
  permanentRedirect(`/requests?${params.toString()}`);
}
