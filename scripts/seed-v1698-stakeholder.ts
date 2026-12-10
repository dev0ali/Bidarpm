/**
 * BDR-169-67 (v1.6.9.8) — ساخت حساب ذی‌نفع واقعی «آرش محمدی».
 *
 * اجرا: DEMO_SEED_PASSWORD=... npx tsx scripts/seed-v1698-stakeholder.ts
 *
 * قواعد:
 *  - Idempotent: حساب موجود سالم بازنویسی نمی‌شود؛ فقط نقش/عضویت جبران می‌شود.
 *  - رمز فقط از متغیر محیطی DEMO_SEED_PASSWORD خوانده می‌شود و هرگز در سورس،
 *    لاگ یا گزارش ثبت نمی‌شود.
 *  - client@example.com (سارا احمدی) «مدیر پروژه» است و «کارفرما» نامیده نمی‌شود؛
 *    این اسکریپت آن حساب را تغییر نمی‌دهد.
 */
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const db = new PrismaClient();

const STAKEHOLDER_EMAIL = "arash@bidar.local";
const STAKEHOLDER_NAME = "آرش محمدی";
const STAKEHOLDER_JOB = "مدیرعامل سازمان کارفرما";
const DEPARTMENT_NAME = "مدیریت";

async function main() {
  const password = process.env.DEMO_SEED_PASSWORD || "";
  if (!password) {
    console.error("DEMO_SEED_PASSWORD تنظیم نشده است؛ بدون رمز، حساب ساخته نمی‌شود.");
    process.exitCode = 1;
    return;
  }

  // ۱) دپارتمان «مدیریت» باید موجود باشد (همان نام seed اصلی).
  const department =
    (await db.team.findFirst({ where: { name: DEPARTMENT_NAME } })) ??
    (await db.team.create({ data: { name: DEPARTMENT_NAME } }));

  // ۲) حساب ذی‌نفع: نقش کارفرما (CLIENT) — خانهٔ او /client است.
  let stakeholder = await db.user.findUnique({ where: { email: STAKEHOLDER_EMAIL } });
  if (!stakeholder) {
    stakeholder = await db.user.create({
      data: {
        email: STAKEHOLDER_EMAIL,
        name: STAKEHOLDER_NAME,
        username: "arash",
        jobTitle: STAKEHOLDER_JOB,
        role: "CLIENT",
        globalRole: "MEMBER",
        accountStatus: "ACTIVE",
        departmentId: department.id,
        passwordHash: await bcrypt.hash(password, 12),
        bio: "ذی‌نفع سازمان کارفرما؛ فقط نمای کارفرما را می‌بیند.",
      },
    });
    console.log("حساب ذی‌نفع ساخته شد:", STAKEHOLDER_EMAIL);
  } else {
    // حساب موجود: فقط نقش‌ها هم‌ساز می‌شوند (بدون تغییر رمز کاربر).
    await db.user.update({
      where: { id: stakeholder.id },
      data: { role: "CLIENT", globalRole: "MEMBER", jobTitle: STAKEHOLDER_JOB },
    });
    console.log("حساب ذی‌نفع موجود هم‌ساز شد:", STAKEHOLDER_EMAIL);
  }

  // ۳) عضویت‌ها: فقط در دو پروژهٔ مشخص با نقش STAKEHOLDER (نمای کارفرما).
  const targets = await db.project.findMany({
    where: { code: { in: ["BDR-1001", "BDR-1002"] } },
    select: { id: true, code: true },
  });
  for (const project of targets) {
    const existing = await db.projectMember.findFirst({
      where: { projectId: project.id, userId: stakeholder.id },
    });
    if (!existing) {
      await db.projectMember.create({
        data: { projectId: project.id, userId: stakeholder.id, role: "STAKEHOLDER", isActive: true },
      });
      console.log("عضویت ذی‌نفع در", project.code, "ثبت شد");
    } else if (existing.role !== "STAKEHOLDER") {
      await db.projectMember.update({
        where: { id: existing.id },
        data: { role: "STAKEHOLDER", isActive: true },
      });
      console.log("عضویت", project.code, "به نقش ذی‌نفع اصلاح شد");
    }
  }

  console.log("Seed v1.6.9.8 stakeholder completed:", {
    stakeholder: STAKEHOLDER_EMAIL,
    memberships: targets.length,
  });
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await db.$disconnect();
  });
