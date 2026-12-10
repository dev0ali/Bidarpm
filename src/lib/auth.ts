import type { NextAuthOptions, User } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { rateLimit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/request";
import { ensureRuntimeAuthSecret } from "@/lib/runtime-env";
import { logSecurityEvent } from "@/lib/security-log";

export const SESSION_MAX_AGE_MEMBER_SEC = 7 * 24 * 60 * 60;
export const SESSION_MAX_AGE_ADMIN_SEC = 24 * 60 * 60;

export function isSessionExpiredForRole(
  issuedAtMs: number | undefined,
  globalRole: string | undefined,
  nowMs: number = Date.now()
): boolean {
  if (!issuedAtMs || !Number.isFinite(issuedAtMs)) return false;
  const maxAgeMs =
    globalRole === "SITE_ADMIN"
      ? SESSION_MAX_AGE_ADMIN_SEC * 1000
      : SESSION_MAX_AGE_MEMBER_SEC * 1000;
  return nowMs - issuedAtMs > maxAgeMs;
}

type AuthUser = User & {
  role: string;
  sessionVersion: number;
  globalRole?: string;
  mustChangePassword: boolean;
};

// هش bcrypt معتبر برای مقایسهٔ زمانی یکسان در حالت نبودن کاربر
const DUMMY_HASH =
  "$2b$12$u0YsYP6BIBjh9T6x8t8TCe6sMalwWZAeuPPv5wa.mf5GgzxgtJ1S2";

export function getAuthSecret(): string {
  return ensureRuntimeAuthSecret();
}

export function isHttpsHeaders(h: { get(name: string): string | null }): boolean {
  const proto = h.get("x-forwarded-proto")?.split(",")[0]?.trim();
  if (proto === "https") return true;
  if (proto === "http") return false;
  const host = h.get("host") ?? "";
  if (host.startsWith("localhost") || host.startsWith("127.0.0.1")) return false;
  return (process.env.NEXTAUTH_URL ?? process.env.APP_URL ?? "").startsWith("https://");
}

export function buildAuthOptions(useSecure: boolean): NextAuthOptions {
  return {
    secret: getAuthSecret(),
    useSecureCookies: useSecure,
    ...(useSecure
      ? {
          cookies: {
            sessionToken: {
              name: "__Secure-next-auth.session-token",
              options: {
                httpOnly: true,
                sameSite: "lax" as const,
                path: "/",
                secure: true,
              },
            },
            csrfToken: {
              name: "__Host-next-auth.csrf-token",
              options: {
                httpOnly: true,
                sameSite: "lax" as const,
                path: "/",
                secure: true,
              },
            },
          },
        }
      : {}),
    session: { strategy: "jwt", maxAge: SESSION_MAX_AGE_MEMBER_SEC },
  providers: [
    CredentialsProvider({
      name: "ایمیل و رمز عبور",
      credentials: {
        email: { label: "ایمیل", type: "email" },
        password: { label: "رمز عبور", type: "password" },
      },
      async authorize(credentials) {
        const email = String(credentials?.email || "").trim().toLowerCase();
        const password = String(credentials?.password || "");
        if (!email || !password) return null;

        const ip = await getClientIp();
        const ipLimit = await rateLimit(`login-ip:${ip}`, 30, 15 * 60 * 1000);
        const emailLimit = await rateLimit(`login-email:${email}`, 8, 15 * 60 * 1000);
        if (!ipLimit.ok || !emailLimit.ok) {
          await logSecurityEvent({
            type: "LOGIN_RATE_LIMITED",
            email,
            ip,
            detail: !ipLimit.ok ? "ip-limit" : "email-limit",
          });
          return null;
        }

        const user = await db.user.findUnique({ where: { email } });
        if (!user) {
          // مقایسهٔ عمدی برای کاهش تفاوت زمانی بین ایمیل موجود و ناموجود
          await bcrypt.compare(password, DUMMY_HASH).catch(() => false);
          await logSecurityEvent({
            type: "LOGIN_FAILED",
            email,
            ip,
            detail: "unknown-email",
          });
          return null;
        }

        // v1.5: حساب‌های تعلیق/غیرفعال نمی‌توانند وارد شوند.
        if (user.accountStatus !== "ACTIVE") {
          await logSecurityEvent({
            type: "LOGIN_FAILED",
            userId: user.id,
            email,
            ip,
            detail: `inactive-status:${user.accountStatus}`,
          });
          return null;
        }

        const ok = await bcrypt.compare(password, user.passwordHash);
        if (!ok) {
          await logSecurityEvent({
            type: "LOGIN_FAILED",
            userId: user.id,
            email,
            ip,
            detail: "bad-password",
          });
          return null;
        }

        // ثبت آخرین ورود موفق برای پنل مدیر سامانه (B164-09 / A19)
        await db.user.update({
          where: { id: user.id },
          data: { lastLoginAt: new Date() },
          select: { id: true },
        });

        const authUser: AuthUser = {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          sessionVersion: user.sessionVersion,
          globalRole: user.globalRole,
          mustChangePassword: user.mustChangePassword,
        };
        return authUser;
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.uid = user.id;
        token.role = (user as AuthUser).role ?? "DEVELOPER";
        token.globalRole = (user as AuthUser).globalRole ?? "MEMBER";
        token.sessionVersion = (user as AuthUser).sessionVersion ?? 0;
        token.mustChangePassword = (user as AuthUser).mustChangePassword ?? false;
        token.issuedAt = Date.now();
      }

      if (token.uid) {
        // هر نشست با نسخهٔ فعلی کاربر و وضعیت حساب مقایسه می‌شود؛ تغییر رمز/نقش حساس یا خروج، توکن قبلی را باطل می‌کند.
        const dbUser = await db.user.findUnique({
          where: { id: token.uid as string },
          select: {
            role: true,
            globalRole: true,
            accountStatus: true,
            sessionVersion: true,
            mustChangePassword: true,
          },
        });
        const expiredForRole = isSessionExpiredForRole(
          typeof token.issuedAt === "number" ? token.issuedAt : undefined,
          dbUser?.globalRole
        );
        if (
          !dbUser ||
          dbUser.accountStatus !== "ACTIVE" ||
          dbUser.sessionVersion !== token.sessionVersion ||
          expiredForRole
        ) {
          token.uid = "";
          token.role = "";
          token.globalRole = "";
          token.sessionVersion = -1;
          token.mustChangePassword = false;
        } else {
          token.role = dbUser.role;
          token.globalRole = dbUser.globalRole;
          token.mustChangePassword = dbUser.mustChangePassword;
        }
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = (token.uid as string) ?? "";
        session.user.role = (token.role as string) ?? "";
      }
      if (!token.uid) {
        // نشست بی‌اعتبار شده؛ کلاینت باید دوباره وارد شود.
        session.expires = new Date(0).toISOString();
      }
      return session;
    },
  },
  events: {
    async signOut(message) {
      const uid =
        (message.token?.uid as string | undefined) ??
        message.session?.user?.id ??
        "";
      if (!uid) return;
      // خروج، همهٔ نشست‌های فعلی کاربر را بی‌اعتبار می‌کند (JWT بدون این کار باقی می‌ماند).
      await db.user.update({
        where: { id: uid },
        data: { sessionVersion: { increment: 1 } },
      });
    },
  },
  pages: { signIn: "/login", error: "/auth-error" },
  };
}

export function getAuthOptions(useSecure?: boolean): NextAuthOptions {
  const defaultSecure =
    (process.env.NEXTAUTH_URL ?? process.env.APP_URL ?? "").startsWith("https://");
  return buildAuthOptions(useSecure ?? defaultSecure);
}
