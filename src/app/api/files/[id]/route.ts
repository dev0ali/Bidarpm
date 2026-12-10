import { NextRequest, NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";
import { getAuthSecret } from "@/lib/auth";
import { canDownloadFile } from "@/lib/actions/files";
import { readStoredFile } from "@/lib/attachments";
import { db } from "@/lib/db";
import { logSecurityEvent } from "@/lib/security-log";

/**
 * دانلود امن پیوست — v1.6.9.6
 * آدرس فایل به‌تنهایی کافی نیست؛ دسترسی به والد (پیام/کار/پروژه) بررسی می‌شود.
 * تصویر و PDF با نمایش درون‌صفحه‌ای امن؛ فایل‌های متنی با sandbox یا دانلود، سایر فایل‌ها فقط دانلودی.
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  const cookieName = req.cookies.has("__Secure-next-auth.session-token")
    ? "__Secure-next-auth.session-token"
    : "next-auth.session-token";
  const token = await getToken({ req, secret: getAuthSecret(), cookieName });
  if (!token?.uid) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const activeUser = await db.user.findUnique({
    where: { id: String(token.uid) },
    select: { accountStatus: true, sessionVersion: true },
  });
  if (
    !activeUser ||
    activeUser.accountStatus !== "ACTIVE" ||
    activeUser.sessionVersion !== token.sessionVersion
  ) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const access = await canDownloadFile(id, String(token.uid));
  if (!access.ok || !access.file) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }

  const buffer = readStoredFile(access.file.storageKey);
  if (!buffer) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }

  if (!access.isAvatar) {
    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("x-real-ip")?.trim() ||
      "";
    await logSecurityEvent({
      type: "SENSITIVE_FILE_DOWNLOADED",
      userId: String(token.uid),
      ip,
      detail: `file=${id}; mime=${access.file.mimeType}`,
    });
  }

  const safeName = access.file.originalName.replace(/[\r\n"\\/\u0000-\u001f]/g, "_");
  const isInline =
    access.file.mimeType.startsWith("image/") ||
    access.file.mimeType === "application/pdf";

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": access.file.mimeType || "application/octet-stream",
      "Content-Disposition": isInline
        ? `inline; filename="${safeName}"`
        : `attachment; filename="${safeName}"`,
      "Content-Security-Policy": "sandbox; default-src 'none'",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}
