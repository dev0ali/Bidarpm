"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireDeveloper, requireUser } from "@/lib/session";
import { requireProjectManager, requireProjectOwner } from "@/lib/access";
import { logActivity, notifyUser } from "@/lib/notify";
import { randomToken, sha256 } from "@/lib/crypto";
import { rateLimit } from "@/lib/rate-limit";
import { isoToDate } from "@/lib/format";
import { getStarterTemplate, resolveStarterTasks } from "@/lib/workflow-helpers";
import { allowMemberProjectCreation, generateProjectCode } from "@/lib/settings";
import { normalizeProjectRole, type ProjectRole } from "@/lib/project-roles";
import type { ActionState } from "@/lib/actions/auth";

const ROLE_ENUM = z.enum([
  "PROJECT_MANAGER",
  "EXECUTOR",
  "OBSERVER",
  "DEVELOPER",
  "PRODUCT_MANAGER",
  "STAKEHOLDER",
  "CLIENT",
  "OWNER",
]);

const PROJECT_STATUS_ENUM = z.enum([
  "ACTIVE",
  "OPERATING",
  "PAUSED",
  "COMPLETED",
  "ARCHIVED",
  "PLANNING",
]);

const PROJECT_PHASE_ENUM = z.enum([
  "ANALYSIS",
  "DESIGN",
  "DEVELOPMENT",
  "TESTING",
  "REVIEW",
  "DEPLOYMENT",
  "SUPPORT",
  "PLANNING",
  "CLOSED",
]);

function normalizeProjectStatusInput(status: string): string {
  if (status === "PLANNING") return "ACTIVE";
  return status;
}

const memberSelectionSchema = z.object({
  // teamName اختیاری است؛ در حالت چندتیمی (BDR-07) نام یکی از تیم‌های جدید پروژه است.
  userId: z.string().min(1),
  role: ROLE_ENUM,
  teamName: z.string().trim().max(80).optional(),
});

const createProjectSchema = z.object({
  name: z.string().trim().min(2, "نام پروژه را وارد کنید"),
  description: z.string().trim().max(2000).optional().default(""),
  goal: z.string().trim().max(2000).optional().default(""),
  clientName: z.string().trim().max(200).optional().default(""),
  clientEmail: z.union([z.email("ایمیل هماهنگ‌کننده معتبر نیست"), z.literal("")]).optional().default(""),
  startDate: z.string().optional().default(""),
  deadline: z.string().optional().default(""),
  status: PROJECT_STATUS_ENUM.default("ACTIVE"),
  phase: PROJECT_PHASE_ENUM.default("ANALYSIS"),
  color: z.string().default("#53046c"),
  templateId: z.string().optional().default("EMPTY"),
  nextStep: z.enum(["overview", "members"]).optional().default("overview"),
  myRole: ROLE_ENUM.optional().default("PROJECT_MANAGER"),
  defaultTeamName: z.string().trim().max(80).optional().default("تیم توسعه"),
});

const projectSchema = z.object({
  name: z.string().trim().min(2, "نام پروژه را وارد کنید"),
  description: z.string().trim().max(2000).optional().default(""),
  goal: z.string().trim().max(2000).optional().default(""),
  clientName: z.string().trim().max(200).optional().default(""),
  clientEmail: z.union([z.email("ایمیل هماهنگ‌کننده معتبر نیست"), z.literal("")]).optional().default(""),
  startDate: z.string().optional().default(""),
  deadline: z.string().optional().default(""),
  status: PROJECT_STATUS_ENUM.default("ACTIVE"),
  phase: PROJECT_PHASE_ENUM.default("ANALYSIS"),
  color: z.string().default("#53046c"),
  repoUrl: z.union([z.url("آدرس Repository معتبر نیست"), z.literal("")]).optional().default(""),
  riskNote: z.preprocess(
    (v) => (v == null ? "" : v),
    z.string().trim().max(1000).default("")
  ),
});

const EMPTY_DOC_TEMPLATES = {
  PRD: `# نیازمندی‌های پروژه

## این محصول چیست؟
_توضیح کوتاهی از محصول بنویسید._

## برای چه کسی ساخته می‌شود؟
_کاربران اصلی را معرفی کنید._

## چه مشکلی را حل می‌کند؟
_مشکل اصلی و ارزش محصول را توضیح دهید._

## قابلیت‌های اصلی
- قابلیت ۱
- قابلیت ۲

## محدوده خارج از نسخهٔ فعلی
- موارد خارج از محدوده

## معیارهای پذیرش
- معیار پذیرش ۱
- معیار پذیرش ۲
`,
  PRODUCT: `# سند محصول و جریان کاربری

## بخش‌ها و صفحات اصلی
- داشبورد و نمای کلی
- صفحهٔ پروژه و وظایف

## مسیرهای اصلی کاربر
1. ورود ← نمای کلی ← باز کردن پروژه
2. ثبت وظیفه ← پیگیری وضعیت ← بررسی و تأیید
`,
  TECHNICAL: `# سند فنی و معماری

## زبان‌ها و زیرساخت
- Next.js + TypeScript + Tailwind
- Prisma + SQLite

## ساختار پوشه‌ها
- \`src/app\` — صفحه‌ها و مسیرهای API
- \`src/components\` — اجزای رابط کاربری
- \`src/lib\` — منطق دامنه و دسترسی

## متغیرهای محیطی و نکات استقرار
_فقط نام متغیرها را بنویسید؛ هرگز مقدار محرمانه ثبت نکنید._
`,
};

function parseDate(value: string): Date | null {
  return isoToDate(value);
}

export async function createProject(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const user = await requireUser();

  if (user.globalRole !== "SITE_ADMIN") {
    const allowed = await allowMemberProjectCreation();
    if (!allowed) {
      return {
        ok: false,
        error: "ساخت پروژه توسط اعضا محدود شده است؛ با مدیر سامانه هماهنگ کنید.",
      };
    }
  }

  const parsed = createProjectSchema.safeParse({
    name: formData.get("name"),
    description: formData.get("description"),
    goal: formData.get("goal"),
    clientName: formData.get("clientName"),
    clientEmail: formData.get("clientEmail"),
    startDate: formData.get("startDate"),
    deadline: formData.get("deadline"),
    status: formData.get("status") || "ACTIVE",
  defaultTeamName: String(formData.get("defaultTeamName") || "تیم توسعه"),
    phase: formData.get("phase") || "ANALYSIS",
    color: formData.get("color") || "#53046c",
    templateId: formData.get("templateId") || "EMPTY",
    nextStep: formData.get("nextStep") === "members" ? "members" : "overview",
    myRole: formData.get("myRole") || "PROJECT_MANAGER",
  });

  if (!parsed.success) {
    return {
      ok: false,
      error: "لطفاً خطاهای فرم را برطرف کنید.",
      fieldErrors: parsed.error.flatten().fieldErrors as Record<string, string[]>,
    };
  }

  const data = parsed.data;
  const canonicalStatus = normalizeProjectStatusInput(data.status);
  const selectedKeys = formData.getAll("starterTask").map((v) => String(v));
  const starterTemplate = getStarterTemplate(data.templateId);
  const starterTasks = resolveStarterTasks(data.templateId, selectedKeys);
  const parsedStartDate = parseDate(data.startDate);
  const baseStartMs = (parsedStartDate ?? new Date()).getTime();

  let selectedMembers: { userId: string; role: ProjectRole; teamName?: string }[] = [];
  try {
    const raw = JSON.parse(String(formData.get("members") || "[]"));
    const parsedMembers = z.array(memberSelectionSchema).safeParse(raw);
    if (!parsedMembers.success) {
      return { ok: false, error: "فهرست اعضا معتبر نیست." };
    }
    selectedMembers = parsedMembers.data
      .filter((m) => m.userId !== user.id)
      .map((m) => ({
        userId: m.userId,
        role: normalizeProjectRole(m.role),
        teamName: m.teamName?.trim() || undefined,
      }))
      .filter((m) => m.role !== "PENDING");
  } catch {
    return { ok: false, error: "فهرست اعضا معتبر نیست." };
  }

  // BDR-07: حالت چندتیمی — فهرست نام تیم‌های پروژه که در ویزارد تعریف شده است.
  let projectTeamNames: string[] = [];
  try {
    const rawTeams = JSON.parse(String(formData.get("projectTeams") || "[]"));
    if (Array.isArray(rawTeams)) {
      projectTeamNames = rawTeams
        .map((t) => String(t ?? "").trim().slice(0, 80))
        .filter(Boolean)
        .slice(0, 8);
    }
  } catch {
    projectTeamNames = [];
  }

  if (selectedMembers.length > 0) {
    const memberIds = [...new Set(selectedMembers.map((m) => m.userId))];
    const validUsers = await db.user.findMany({
      where: { id: { in: memberIds }, accountStatus: "ACTIVE" },
      select: { id: true },
    });
    const validIds = new Set(validUsers.map((u) => u.id));
    if (validIds.size !== memberIds.length) {
      return { ok: false, error: "برخی اعضای انتخابی حساب فعال ندارند." };
    }
  }

  const creatorRole = normalizeProjectRole(data.myRole);
  if (creatorRole === "PENDING") {
    return { ok: false, error: "نقش انتخابی معتبر نیست." };
  }
  const hasPm =
    creatorRole === "PROJECT_MANAGER" ||
    selectedMembers.some((m) => m.role === "PROJECT_MANAGER");
  if (!hasPm) {
    return {
      ok: false,
      error: "هر پروژه حداقل به یک مدیر پروژه نیاز دارد؛ نقش خود یا یکی از اعضا را «مدیر پروژه» کنید.",
    };
  }

  const code = await generateProjectCode();

  const defaultTeamName = (data.defaultTeamName ?? "تیم توسعه").trim().slice(0, 80) || "تیم توسعه";

  // BDR-07: اعتبارسنجی حالت چندتیمی — نام تیم‌ها یکتا و ارجاع اعضا معتبر باید باشد.
  const isMultiTeam = projectTeamNames.length > 0;
  if (isMultiTeam) {
    const lower = projectTeamNames.map((n) => n.toLowerCase());
    if (new Set(lower).size !== lower.length) {
      return {
        ok: false,
        error: "نام تیم‌های پروژه تکراری است؛ در مرحلهٔ «اعضا» نام تیم‌ها را اصلاح کنید.",
      };
    }
    const referenced = new Set(
      selectedMembers.map((m) => m.teamName?.toLowerCase()).filter(Boolean) as string[]
    );
    for (const ref of referenced) {
      if (!lower.includes(ref)) {
        return {
          ok: false,
          error: `عضوی به تیم «${ref}» نسبت داده شده که در فهرست تیم‌ها نیست؛ تیم را اضافه کنید یا عضو را به تیم دیگری بدهید.`,
        };
      }
    }
  }

  const project = await db.project.create({
    data: {
      name: data.name,
      description: data.description,
      goal: data.goal,
      clientName: data.clientName || null,
      clientEmail: data.clientEmail ? data.clientEmail.toLowerCase() : null,
      startDate: parsedStartDate,
      deadline: parseDate(data.deadline),
      status: canonicalStatus,
      phase: data.phase,
      color: data.color,
      code,
      riskNote: "",
      ownerId: user.id,
      members: {
        create: [
          { userId: user.id, role: creatorRole, isActive: true, addedById: user.id },
          ...selectedMembers.map((m) => ({
            userId: m.userId,
            role: m.role,
            isActive: true,
            addedById: user.id,
          })),
        ],
      },
      projectTeams: {
        create: (isMultiTeam ? projectTeamNames : [defaultTeamName]).map((name, i) => ({
          name,
          description: i === 0 ? "تیم اصلی پروژه" : "تیم پروژه (ساخت در ویزارد)",
          position: i,
          createdById: user.id,
        })),
      },
      documents: {
        create: [
          {
            type: "PRD",
            category: "PRD",
            title: "سند نیازمندی‌های محصول (PRD)",
            description: "تعریف هدف، مخاطبان، قابلیت‌ها و معیارهای پذیرش",
            content: EMPTY_DOC_TEMPLATES.PRD,
            currentVersionNumber: "1.0",
            status: "CURRENT",
            isPublished: true,
            createdById: user.id,
            updatedById: user.id,
            versions: {
              create: {
                title: "سند نیازمندی‌های محصول (PRD)",
                versionNumber: "1.0",
                content: EMPTY_DOC_TEMPLATES.PRD,
                changeSummary: "نسخه پایه هنگام ایجاد پروژه",
                isCurrent: true,
                createdByUserId: user.id,
              },
            },
          },
          {
            type: "PRODUCT",
            category: "PRODUCT",
            title: "سند محصول و جریان کاربری",
            description: "معماری صفحات و جریان‌های اصلی کاربر",
            content: EMPTY_DOC_TEMPLATES.PRODUCT,
            currentVersionNumber: "1.0",
            status: "CURRENT",
            isPublished: true,
            createdById: user.id,
            updatedById: user.id,
            versions: {
              create: {
                title: "سند محصول و جریان کاربری",
                versionNumber: "1.0",
                content: EMPTY_DOC_TEMPLATES.PRODUCT,
                changeSummary: "نسخه پایه هنگام ایجاد پروژه",
                isCurrent: true,
                createdByUserId: user.id,
              },
            },
          },
          {
            type: "TECHNICAL",
            category: "TECHNICAL",
            title: "سند فنی و معماری",
            description: "فناوری‌ها، ساختار ماژول‌ها و نکات استقرار",
            content: EMPTY_DOC_TEMPLATES.TECHNICAL,
            currentVersionNumber: "1.0",
            status: "CURRENT",
            isPublished: true,
            createdById: user.id,
            updatedById: user.id,
            versions: {
              create: {
                title: "سند فنی و معماری",
                versionNumber: "1.0",
                content: EMPTY_DOC_TEMPLATES.TECHNICAL,
                changeSummary: "نسخه پایه هنگام ایجاد پروژه",
                isCurrent: true,
                createdByUserId: user.id,
              },
            },
          },
        ],
      },
    },
  });

  // اتصال اعضای اولیه به تیم پروژه (BDR-07): حالت تک‌تیمی همه به تیم اصلی؛
  // حالت چندتیمی هر عضو به تیم انتخاب‌شدهٔ خودش یا تیم اول می‌رود.
  const projectTeamsRows = await db.projectTeam.findMany({
    where: { projectId: project.id },
    select: { id: true, name: true },
  });
  const teamByName = new Map(projectTeamsRows.map((t) => [t.name.toLowerCase(), t.id]));
  const fallbackTeamId = projectTeamsRows[0]?.id ?? null;

  for (const m of selectedMembers) {
    const teamId =
      (m.teamName && teamByName.get(m.teamName.toLowerCase())) || fallbackTeamId;
    await db.projectMember.updateMany({
      where: { projectId: project.id, userId: m.userId },
      data: { teamId },
    });
  }
  // سازندهٔ پروژه هم عضو تیم اصلی/انتخابی است.
  if (fallbackTeamId) {
    await db.projectMember.updateMany({
      where: { projectId: project.id, userId: user.id },
      data: { teamId: fallbackTeamId },
    });
  }

  const epicIdMap = new Map<string, string>();
  if (starterTemplate.epics && starterTemplate.epics.length > 0 && starterTasks.length > 0) {
    let epicPos = 0;
    for (const ep of starterTemplate.epics) {
      const createdEpic = await db.task.create({
        data: {
          projectId: project.id,
          title: ep.title,
          description: ep.description,
          type: "EPIC",
          status: "NOT_STARTED",
          priority: "NORMAL",
          position: epicPos++,
          isPrivate: false,
          createdByUserId: user.id,
        },
        select: { id: true },
      });
      epicIdMap.set(ep.key, createdEpic.id);
    }
  }

  const createdStarterTaskIds: string[] = [];
  if (starterTasks.length > 0) {
    let taskPos = 0;
    for (const t of starterTasks) {
      const createdTask = await db.task.create({
        data: {
          projectId: project.id,
          title: t.title,
          description: t.description,
          priority: t.priority,
          type: t.type ?? "TASK",
          status: "NOT_STARTED",
          position: taskPos++,
          epicId: t.epicKey ? epicIdMap.get(t.epicKey) ?? null : null,
          isPrivate: false,
          createdByUserId: user.id,
        },
        select: { id: true },
      });
      createdStarterTaskIds.push(createdTask.id);
    }
  }

  if (
    starterTemplate.milestones &&
    starterTemplate.milestones.length > 0 &&
    createdStarterTaskIds.length > 0
  ) {
    let msPos = 0;
    for (let i = 0; i < starterTemplate.milestones.length; i++) {
      const m = starterTemplate.milestones[i];
      const linkedId = createdStarterTaskIds[Math.min(i, createdStarterTaskIds.length - 1)];
      await db.milestone.create({
        data: {
          projectId: project.id,
          title: m.title,
          description: m.description,
          dueDate: new Date(baseStartMs + m.offsetDays * 24 * 60 * 60 * 1000),
          status: "PLANNED",
          isPrivate: false,
          position: msPos++,
          ownerId: user.id,
          tasks: {
            connect: [{ id: linkedId }],
          },
        },
      });
    }
  }

  await logActivity({
    projectId: project.id,
    type: "PROJECT_CREATED",
    entityType: "PROJECT",
    entityId: project.id,
    title:
      starterTasks.length > 0
        ? `پروژه با ${starterTasks.length} وظیفهٔ پیشنهادی ساخته شد`
        : "پروژه ساخته شد",
    actorId: user.id,
  });

  for (const m of selectedMembers) {
    await notifyUser({
      userId: m.userId,
      projectId: project.id,
      type: "ADDED_TO_PROJECT",
      title: "به پروژه جدیدی اضافه شدید",
      body: `شما به پروژهٔ «${project.name}» اضافه شدید.`,
      link: `/projects/${project.id}`,
      dedupeKey: `ADDED_TO_PROJECT:${project.id}`,
    });
  }

  revalidatePath("/");
  revalidatePath("/dashboard");
  revalidatePath("/projects");
  revalidatePath("/tasks");
  revalidatePath("/calendar");

  redirect(`/projects/${project.id}?tab=overview&created=1`);
}

const VALID_HEALTH_STATUSES = ["ON_TRACK", "AT_RISK", "OFF_TRACK", "NO_UPDATE"] as const;

export async function updateProjectHealth(
  projectId: string,
  healthStatus: string,
  healthNote: string = ""
): Promise<{ ok: boolean; error?: string }> {
  try {
    const user = await requireDeveloper();
    await requireProjectOwner(projectId, user);

    if (
      !VALID_HEALTH_STATUSES.includes(
        healthStatus as (typeof VALID_HEALTH_STATUSES)[number]
      )
    ) {
      return { ok: false, error: "وضعیت سلامت انتخاب‌شده معتبر نیست." };
    }

    const cleanNote = healthNote.trim().slice(0, 1000);

    await db.project.update({
      where: { id: projectId },
      data: {
        healthStatus,
        healthNote: cleanNote,
        healthUpdatedAt: new Date(),
      },
    });

    const healthLabelMap: Record<string, string> = {
      ON_TRACK: "روال عادی",
      AT_RISK: "نیازمند توجه",
      OFF_TRACK: "عقب‌افتاده",
      NO_UPDATE: "بدون گزارش جدید",
    };

    await logActivity({
      projectId,
      type: "PROJECT_HEALTH_UPDATED",
      entityType: "PROJECT",
      entityId: projectId,
      title: `وضعیت سلامت پروژه به «${healthLabelMap[healthStatus] ?? healthStatus}» تغییر کرد`,
      actorId: user.id,
      isPrivate: false,
    });

    revalidatePath(`/projects/${projectId}`);
    revalidatePath(`/client/projects/${projectId}`);
    revalidatePath("/");
    revalidatePath("/dashboard");
    revalidatePath("/projects");
    revalidatePath("/client");
    return { ok: true };
  } catch {
    return { ok: false, error: "به‌روزرسانی وضعیت سلامت انجام نشد." };
  }
}

export async function updateProject(
  projectId: string,
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const user = await requireDeveloper();
  await requireProjectManager(projectId, user);

  const parsed = projectSchema.safeParse({
    name: formData.get("name"),
    description: formData.get("description"),
    goal: formData.get("goal"),
    clientName: formData.get("clientName"),
    clientEmail: formData.get("clientEmail"),
    startDate: formData.get("startDate"),
    deadline: formData.get("deadline"),
    status: formData.get("status") || "ACTIVE",
    phase: formData.get("phase") || "ANALYSIS",
    color: formData.get("color") || "#53046c",
    repoUrl: formData.get("repoUrl"),
    riskNote: formData.get("riskNote"),
  });

  if (!parsed.success) {
    return {
      ok: false,
      error: "لطفاً خطاهای فرم را برطرف کنید.",
      fieldErrors: parsed.error.flatten().fieldErrors as Record<string, string[]>,
    };
  }

  const data = parsed.data;
  const canonicalStatus = normalizeProjectStatusInput(data.status);
  const previous = await db.project.findUnique({
    where: { id: projectId },
    select: { status: true, phase: true },
  });

  await db.project.update({
    where: { id: projectId },
    data: {
      name: data.name,
      description: data.description,
      goal: data.goal,
      clientName: data.clientName || null,
      clientEmail: data.clientEmail ? data.clientEmail.toLowerCase() : null,
      startDate: parseDate(data.startDate),
      deadline: parseDate(data.deadline),
      status: canonicalStatus,
      phase: data.phase,
      color: data.color,
      riskNote: data.riskNote,
      archivedAt: canonicalStatus === "ARCHIVED" ? new Date() : null,
    },
  });

  if (data.repoUrl) {
    await db.gitIntegration.upsert({
      where: { projectId },
      update: { repoUrl: data.repoUrl },
      create: { projectId, repoUrl: data.repoUrl },
    });
  }

  const statusChanged = previous && previous.status !== canonicalStatus;
  const phaseChanged = previous && previous.phase !== data.phase;

  await logActivity({
    projectId,
    type: statusChanged
      ? "PROJECT_STATUS_CHANGED"
      : phaseChanged
        ? "PROJECT_PHASE_CHANGED"
        : "PROJECT_UPDATED",
    entityType: "PROJECT",
    entityId: projectId,
    beforeJson: previous ? JSON.stringify(previous) : null,
    afterJson: JSON.stringify({ status: canonicalStatus, phase: data.phase }),
    title: statusChanged
      ? "وضعیت پروژه تغییر کرد"
      : phaseChanged
        ? "فاز پروژه به‌روزرسانی شد"
        : "اطلاعات پروژه ویرایش شد",
    actorId: user.id,
    isPrivate: !statusChanged && !phaseChanged,
  });

  revalidatePath(`/projects/${projectId}`);
  revalidatePath(`/client/projects/${projectId}`);
  revalidatePath("/");
  revalidatePath("/dashboard");
  revalidatePath("/projects");
  revalidatePath("/client");
  return { ok: true, success: "اطلاعات پروژه ذخیره شد." };
}

export async function archiveProject(projectId: string): Promise<void> {
  const user = await requireDeveloper();
  await requireProjectManager(projectId, user);
  await db.project.update({
    where: { id: projectId },
    data: { status: "ARCHIVED", archivedAt: new Date() },
  });
  await logActivity({
    projectId,
    type: "PROJECT_ARCHIVED",
    entityType: "PROJECT",
    entityId: projectId,
    title: "پروژه بایگانی شد",
    actorId: user.id,
  });
  revalidatePath("/");
  revalidatePath("/dashboard");
  revalidatePath("/projects");
  revalidatePath(`/projects/${projectId}`);
}

export async function restoreProject(projectId: string): Promise<void> {
  const user = await requireDeveloper();
  await requireProjectManager(projectId, user);
  await db.project.update({
    where: { id: projectId },
    data: { status: "ACTIVE", archivedAt: null },
  });
  await logActivity({
    projectId,
    type: "PROJECT_RESTORED",
    entityType: "PROJECT",
    entityId: projectId,
    title: "پروژه از بایگانی بازگردانده شد",
    actorId: user.id,
  });
  revalidatePath("/");
  revalidatePath("/dashboard");
  revalidatePath("/projects");
  revalidatePath(`/projects/${projectId}`);
}

export async function deleteProject(projectId: string): Promise<void> {
  const user = await requireDeveloper();
  await requireProjectManager(projectId, user);
  await db.project.delete({ where: { id: projectId } });
  revalidatePath("/");
  revalidatePath("/dashboard");
  revalidatePath("/projects");
  redirect("/dashboard");
}

const inviteSchema = z.object({ email: z.email("ایمیل معتبر وارد کنید") });

export async function inviteClient(
  projectId: string,
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const user = await requireDeveloper();
  await requireProjectManager(projectId, user);

  const parsed = inviteSchema.safeParse({ email: formData.get("email") });
  if (!parsed.success) {
    return { ok: false, error: "ایمیل معتبر وارد کنید." };
  }

  const email = parsed.data.email.toLowerCase();
  const limit = await rateLimit(`invite:${user.id}`, 10, 60 * 60 * 1000);
  if (!limit.ok) {
    return { ok: false, error: "تعداد دعوت‌ها زیاد بوده؛ بعداً تلاش کنید." };
  }

  if (email === user.email.toLowerCase()) {
    return { ok: false, error: "نمی‌توانید خودتان را به این پروژه دعوت کنید." };
  }

  const existingMember = await db.projectMember.findFirst({
    where: { projectId, user: { email } },
  });
  if (existingMember) {
    return { ok: false, error: "این ایمیل قبلاً عضو پروژه است." };
  }

  await db.projectInvitation.updateMany({
    where: {
      projectId,
      email,
      acceptedAt: null,
      cancelledAt: null,
    },
    data: { cancelledAt: new Date() },
  });

  const token = randomToken(32);
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  await db.projectInvitation.create({
    data: {
      projectId,
      email,
      tokenHash: sha256(token),
      expiresAt,
      inviterId: user.id,
    },
  });

  await logActivity({
    projectId,
    type: "INVITATION_SENT",
    entityType: "INVITATION",
    title: `دعوت عضو ناظر برای ${email}`,
    actorId: user.id,
    isPrivate: true,
  });

  revalidatePath(`/projects/${projectId}`);

  return {
    ok: true,
    success: `دعوت برای ${email} ساخته شد.`,
    resetLink: `/invite/${encodeURIComponent(token)}`,
  };
}
