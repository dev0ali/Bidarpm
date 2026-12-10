"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { cookies, headers } from "next/headers";
import { getServerSession } from "next-auth";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { buildAuthOptions, isHttpsHeaders } from "@/lib/auth";
import { sha256 } from "@/lib/crypto";
import { rateLimit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/request";
import { logSecurityEvent } from "@/lib/security-log";
import { logActivity, notifyProjectMembers } from "@/lib/notify";
import { requireDeveloper } from "@/lib/session";
import { requireProjectManager } from "@/lib/access";
import type { ActionState } from "@/lib/actions/auth";

export type InviteStatus = "valid" | "invalid" | "expired" | "accepted" | "cancelled";

export async function getInvitation(token: string) {
  const record = await db.projectInvitation.findUnique({
    where: { tokenHash: sha256(token) },
    include: {
      project: {
        select: {
          id: true,
          name: true,
          description: true,
          ownerId: true,
          owner: { select: { name: true } },
        },
      },
    },
  });
  if (!record) return { record: null, status: "invalid" as InviteStatus };
  if (record.cancelledAt) return { record, status: "cancelled" as InviteStatus };
  if (record.acceptedAt) return { record, status: "accepted" as InviteStatus };
  if (record.expiresAt < new Date()) return { record, status: "expired" as InviteStatus };
  return { record, status: "valid" as InviteStatus };
}

export async function acceptInvitation(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const token = String(formData.get("token") || "");
  const tokenHash = sha256(token);

  const ip = await getClientIp();
  const ipLimit = await rateLimit(`invite-accept-ip:${ip}`, 20, 15 * 60 * 1000);
  if (!ipLimit.ok) {
    return { ok: false, error: "تعداد تلاش‌ها زیاد بوده؛ کمی بعد دوباره تلاش کنید." };
  }
  const tokenLimit = await rateLimit(`invite-accept:${tokenHash.slice(0, 24)}`, 5, 15 * 60 * 1000);
  if (!tokenLimit.ok) {
    return { ok: false, error: "تعداد تلاش‌ها زیاد بوده؛ کمی بعد دوباره تلاش کنید." };
  }

  const { record, status } = await getInvitation(token);

  if (!record || status !== "valid") {
    await logSecurityEvent({
      type: "INVITE_ACCEPT_FAILED",
      ip,
      detail: record ? `invite-${status}` : "unknown-invite",
    });
    return { ok: false, error: "این دعوت معتبر نیست یا منقضی شده است." };
  }

  const [h, c] = await Promise.all([headers(), cookies()]);
  const useSecure = c.has("__Secure-next-auth.session-token") || isHttpsHeaders(h);
  const session = await getServerSession(buildAuthOptions(useSecure));
  let userId: string | null = null;
  let createdAccount = false;
  let newPasswordHash: string | null = null;

  // همهٔ اعتبارسنجی‌ها قبل از مصرف‌شدن دعوت انجام می‌شوند.
  if (session?.user?.id) {
    const me = await db.user.findUnique({ where: { id: session.user.id } });
    if (!me) return { ok: false, error: "حساب کاربری یافت نشد." };
    if (me.accountStatus !== "ACTIVE") {
      return { ok: false, error: "این حساب فعال نیست و امکان پذیرش دعوت ندارد." };
    }
    if (me.email.toLowerCase() !== record.email.toLowerCase()) {
      return {
        ok: false,
        error: "این دعوت برای ایمیل دیگری است. با حساب مربوطه وارد شوید.",
      };
    }
    userId = me.id;
  } else {
    const existing = await db.user.findUnique({ where: { email: record.email } });
    if (existing) {
      return {
        ok: false,
        error: "برای این ایمیل حساب وجود دارد. ابتدا وارد شوید سپس دعوت را بپذیرید.",
      };
    }

    const name = String(formData.get("name") || "").trim();
    const password = String(formData.get("password") || "");
    if (name.length < 2) return { ok: false, error: "نام خود را وارد کنید." };
    if (password.length < 8) {
      return { ok: false, error: "رمز عبور باید حداقل ۸ کاراکتر باشد." };
    }

    newPasswordHash = await bcrypt.hash(password, 12);
    userId = null;
  }

  // مصرف دعوت، ایجاد حساب (در صورت نیاز) و عضویت پروژه باید اتمیک باشند.
  // در صورت شکست هر مرحله، تراکنش rollback می‌شود و دعوت مصرف‌نشده باقی می‌ماند.
  try {
    const accepted = await db.$transaction(async (tx) => {
      const now = new Date();
      const claimed = await tx.projectInvitation.updateMany({
        where: {
          id: record.id,
          acceptedAt: null,
          cancelledAt: null,
          expiresAt: { gte: now },
        },
        data: { acceptedAt: now },
      });
      if (claimed.count !== 1) {
        throw new Error("INVITATION_NOT_CLAIMABLE");
      }

      let finalUserId = userId;
      let accountCreated = false;
      if (!finalUserId) {
        const name = String(formData.get("name") || "").trim();
        const created = await tx.user.create({
          data: {
            name,
            email: record.email,
            passwordHash: newPasswordHash!,
            role: "CLIENT",
          },
          select: { id: true },
        });
        finalUserId = created.id;
        accountCreated = true;
      }

      await tx.projectMember.upsert({
        where: {
          projectId_userId: {
            projectId: record.projectId,
            userId: finalUserId,
          },
        },
        update: { role: "CLIENT", isActive: true, removedAt: null },
        create: {
          projectId: record.projectId,
          userId: finalUserId,
          role: "CLIENT",
          isActive: true,
        },
      });

      return { userId: finalUserId, accountCreated };
    });
    userId = accepted.userId;
    createdAccount = accepted.accountCreated;
  } catch (error) {
    if (error instanceof Error && error.message === "INVITATION_NOT_CLAIMABLE") {
      return { ok: false, error: "این دعوت قبلاً استفاده شده، لغو شده یا منقضی شده است." };
    }
    console.error("[invitation] پذیرش دعوت ناموفق بود:", error);
    return { ok: false, error: "پذیرش دعوت انجام نشد؛ دوباره تلاش کنید." };
  }

  await logSecurityEvent({
    type: "INVITE_ACCEPT_SUCCEEDED",
    userId,
    email: record.email,
    ip,
  });

  await logActivity({
    projectId: record.projectId,
    type: "MEMBER_JOINED",
    title: "همکار جدید به پروژه ملحق شد",
    actorId: userId,
  });
  await notifyProjectMembers({
    projectId: record.projectId,
    actorId: userId,
    type: "MEMBER_JOINED",
    title: "همکار دعوت را پذیرفت",
    body: `عضو جدید به پروژهٔ «${record.project.name}» ملحق شد.`,
    link: `/projects/${record.projectId}`,
  });

  revalidatePath(`/projects/${record.projectId}`);

  if (createdAccount) {
    // حساب تازه ساخته شده است؛ کاربر باید با رمز خود وارد شود
    const target = encodeURIComponent(`/client/projects/${record.projectId}`);
    redirect(`/login?created=1&callbackUrl=${target}`);
  }
  redirect(`/client/projects/${record.projectId}`);
}

/** لغو دعوت — فقط توسعه‌دهندهٔ صاحب پروژه */
export async function cancelInvitation(
  projectId: string,
  invitationId: string
): Promise<void> {
  const user = await requireDeveloper();
  await requireProjectManager(projectId, user);
  await db.projectInvitation.updateMany({
    where: {
      id: invitationId,
      projectId,
      acceptedAt: null,
      cancelledAt: null,
    },
    data: { cancelledAt: new Date() },
  });
  revalidatePath(`/projects/${projectId}`);
}
