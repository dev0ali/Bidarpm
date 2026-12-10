import { cookies, headers } from "next/headers";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { buildAuthOptions, isHttpsHeaders } from "@/lib/auth";
import { db } from "@/lib/db";
import { getUserProjectScopes } from "@/lib/access";
import { can } from "@/lib/project-roles";

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  role: string;
  globalRole: string;
  accountStatus: string;
  aiEnabled: boolean;
  mustChangePassword: boolean;
};

export async function getCurrentUser(): Promise<SessionUser | null> {
  const [h, c] = await Promise.all([headers(), cookies()]);
  const allCookies = c.getAll();
  const hasSessionCookie = allCookies.some(
    (ck) =>
      ck.name === "next-auth.session-token" ||
      ck.name.startsWith("next-auth.session-token.") ||
      ck.name === "__Secure-next-auth.session-token" ||
      ck.name.startsWith("__Secure-next-auth.session-token.")
  );
  if (!hasSessionCookie) return null;

  const useSecure =
    c.has("__Secure-next-auth.session-token") ||
    allCookies.some((ck) => ck.name.startsWith("__Secure-next-auth.session-token.")) ||
    isHttpsHeaders(h);
  const session = await getServerSession(buildAuthOptions(useSecure));
  const id = session?.user?.id;
  if (!id) return null;
  const user = await db.user.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      globalRole: true,
      accountStatus: true,
      aiEnabled: true,
      mustChangePassword: true,
    },
  });
  if (!user) return null;
  if (user.accountStatus !== "ACTIVE") return null;
  return user;
}

export async function requireUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

/**
 * مسیر پیش‌فرض خانه — v1.6.9.8 (BDR-169-67):
 *  - نقش کارفرما (user.role=CLIENT) → پنل کارفرما
 *  - عضوِ فقط-ذی‌نفع (همهٔ عضویت‌ها بدون manageContent) → پنل کارفرما
 *  - سایر اعضا و مدیر سامانهٔ غیرعضو → داشبورد یکپارچه
 * منطق همان گارد /client است؛ access.ts و project-roles.ts دست‌نخورده‌اند.
 */
export async function getDefaultHomePath(user: SessionUser): Promise<string> {
  if (user.role === "CLIENT") return "/client";
  const scopes = await getUserProjectScopes(user.id);
  if (scopes.length > 0 && !scopes.some((scope) => can(scope.role, "manageContent"))) {
    return "/client";
  }
  return "/dashboard";
}

export async function requireDeveloper(): Promise<SessionUser> {
  return requireUser();
}

export async function requireClient(): Promise<SessionUser> {
  return requireUser();
}
