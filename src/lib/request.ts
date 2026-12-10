import { isIP } from "node:net";
import { headers } from "next/headers";

/**
 * Resolve the client IP behind the bundled Caddy reverse proxy.
 * Production proxy configuration MUST overwrite (not append) X-Real-IP and
 * X-Forwarded-For with the socket peer address; never trust client-supplied
 * forwarding headers when exposing the app directly.
 */
export async function getClientIp(): Promise<string> {
  const h = await headers();
  const realIp = h.get("x-real-ip")?.trim() || "";
  if (isIP(realIp)) return realIp;

  const forwarded = h.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim() || "";
    if (isIP(first)) return first;
  }
  return "unknown";
}
