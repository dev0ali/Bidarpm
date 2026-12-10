"use server";

import { db } from "@/lib/db";
import { requireDeveloper } from "@/lib/session";
import { requireProjectOwner } from "@/lib/access";
import { normalizeTaskStatus } from "@/lib/dashboard-helpers";
import { normalizeProjectRole } from "@/lib/project-roles";
import { generateText, isGeminiConfigured, sanitizeForAi } from "@/lib/gemini";
import { formatRetryAfterFa, rateLimit } from "@/lib/rate-limit";
import type { AiResult } from "@/lib/gemini";

async function assertAiAllowed(projectId: string) {
  const user = await requireDeveloper();
  await requireProjectOwner(projectId, user);
  if (!isGeminiConfigured()) {
    return { user, blocked: "Gemini متصل نیست. کلید GEMINI_API_KEY در سرور تنظیم نشده است." } as const;
  }
  if (!user.aiEnabled) {
    return { user, blocked: "استفاده از هوش مصنوعی در تنظیمات حساب خاموش شده است." } as const;
  }
  const limit = await rateLimit(`ai:${user.id}`, 30, 60 * 60 * 1000);
  if (!limit.ok) {
    return {
      user,
      blocked: `محدودیت استفاده از AI در این ساعت پر شده است؛ حدود ${formatRetryAfterFa(limit.retryAfterSec)} بعد دوباره تلاش کنید.`,
    } as const;
  }
  return { user, blocked: null } as const;
}

function fail(message: string): AiResult {
  return { ok: false, error: message };
}

/** بررسی اتصال مدیر به Gemini — فقط یک درخواست کوتاه، بدون دادهٔ پروژه */
export async function checkGeminiConnection(): Promise<{
  ok: boolean;
  message: string;
}> {
  const user = await requireDeveloper();
  const limit = await rateLimit(`ai-check:${user.id}`, 3, 60 * 1000);
  if (!limit.ok) {
    return {
      ok: false,
      message: `تعداد بررسی‌ها زیاد بوده؛ حدود ${formatRetryAfterFa(limit.retryAfterSec)} بعد دوباره تلاش کنید.`,
    };
  }
  if (!isGeminiConfigured()) {
    return {
      ok: false,
      message: "Gemini متصل نیست. کلید GEMINI_API_KEY در سرور تنظیم نشده است.",
    };
  }

  const result = await generateText("پاسخ کوتاه بده: اتصال برقرار است.");
  if (!result.ok) {
    return { ok: false, message: result.error || "اتصال Gemini برقرار نشد." };
  }
  return { ok: true, message: "اتصال Gemini برقرار است." };
}

/** ۱) خلاصهٔ سادهٔ یک Commit برای اعضای ناظر و محصول */
export async function generateCommitSummary(
  projectId: string,
  commitId: string
): Promise<AiResult> {
  const guard = await assertAiAllowed(projectId);
  if (guard.blocked) return fail(guard.blocked);

  const commit = await db.gitCommit.findFirst({
    where: { id: commitId, integration: { projectId } },
  });
  if (!commit) return fail("Commit یافت نشد.");

  const prompt = `تو دستیار نوشتن گزارش پروژه هستی. این پیام Commit را به یک خلاصهٔ کوتاه و سادهٔ فارسی برای مدیران و اعضای غیرفنی سازمان تبدیل کن. اصطلاح فنی به کار نبر، حداقل دو و حداکثر سه جمله، بدون اغراق. اگر پیام نامشخص است فقط بگو تغییرات جزئی اعمال شد.\n\nپیام Commit:\n${sanitizeForAi(commit.message, 1000)}`;
  return generateText(prompt);
}

/** ۲) پیش‌نویس گزارش روزانه از فعالیت‌های واقعی */
export async function generateDailyReport(projectId: string): Promise<AiResult> {
  const guard = await assertAiAllowed(projectId);
  if (guard.blocked) return fail(guard.blocked);

  const [doneTasks, recentLogs, commits, waiting] = await Promise.all([
    db.task.findMany({
      where: { projectId, status: { in: ["COMPLETED", "DONE"] } },
      orderBy: { updatedAt: "desc" },
      take: 8,
      select: { title: true, updatedAt: true },
    }),
    db.dailyLog.findMany({
      where: { projectId },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: { doneText: true, nextText: true, blockerText: true, createdAt: true },
    }),
    db.gitCommit.findMany({
      where: { integration: { projectId } },
      orderBy: { committedAt: "desc" },
      take: 8,
      select: { message: true },
    }),
    db.conversation.count({ where: { projectId, status: { in: ["OPEN", "WAITING_CLIENT"] } } }),
  ]);

  const input = sanitizeForAi(
    JSON.stringify(
      {
        کارهای_انجام‌شده: doneTasks.map((t) => t.title),
        گزارش‌های_اخیر: recentLogs,
        پیام‌های_Commit: commits.map((c) => c.message.split("\n")[0]),
        موضوعات_باز: waiting,
      },
      null,
      2
    ),
    3500
  );

  const prompt = `بر اساس این فعالیت‌های واقعی پروژه، یک پیش‌نویس گزارش روزانهٔ فارسی و ساده بنویس با سه بخش دقیقاً به این شکل:\nامروز چه کاری انجام شد؟\nقدم بعدی چیست؟\nچه مانع یا مشکلی وجود دارد؟\n\nخروجی فقط متن گزارش باشد، بدون مقدمه و بدون عنوان اضافی. اگر اطلاعاتی نیست، بنویس «چیز مشخصی ثبت نشده است».\n\nداده‌ها (JSON):\n${input}`;
  return generateText(prompt);
}

/** ۳) پیشنهاد بهبود برای سند (PRD و ...) */
export async function improveDocument(
  projectId: string,
  documentId: string
): Promise<AiResult> {
  const guard = await assertAiAllowed(projectId);
  if (guard.blocked) return fail(guard.blocked);

  const doc = await db.document.findFirst({ where: { id: documentId, projectId } });
  if (!doc) return fail("سند یافت نشد.");

  const prompt = `این سند محصول را بخوان و ۵ پیشنهاد مشخص برای بهتر شدنش بده. سند را بازنویسی نکن؛ فقط پیشنهاد بده. فارسی ساده، بدون اصطلاح فنی پیچیده.\n\nعنوان سند: ${doc.title}\nمحتوا:\n${sanitizeForAi(doc.content, 3500)}`;
  return generateText(prompt);
}

/** ۴) تبدیل پیشنهاد/درخواست به شرح وظیفهٔ اولیه */
export async function ideaToTaskDraft(
  projectId: string,
  ideaId: string
): Promise<AiResult> {
  const guard = await assertAiAllowed(projectId);
  if (guard.blocked) return fail(guard.blocked);

  const idea = await db.idea.findFirst({ where: { id: ideaId, projectId } });
  if (!idea) return fail("پیشنهاد یافت نشد.");

  const prompt = `این درخواست ثبت‌شده در پروژه را به یک شرح وظیفهٔ اولیه و قابل انجام تبدیل کن. توضیح دو تا چهار جمله‌ای و ۲ تا ۳ معیار پذیرش ساده بنویس. فارسی ساده. خروجی فقط متن شرح وظیفه باشد.\n\nنوع درخواست: ${idea.requestType}\nعنوان: ${idea.title}\nتوضیح: ${sanitizeForAi(idea.body, 1500)}\nجزئیات ساختاریافته: ${sanitizeForAi(idea.detailsJson, 800)}`;
  return generateText(prompt);
}

/** ۵) پیش‌نویس توضیحات Release — قبل از ساخت نسخه، بر اساس Commitهای اخیر و کارهای متصل */
export async function generateReleaseNotesDraft(projectId: string): Promise<AiResult> {
  const guard = await assertAiAllowed(projectId);
  if (guard.blocked) return fail(guard.blocked);

  const [commits, doneTasks] = await Promise.all([
    db.gitCommit.findMany({
      where: { integration: { projectId } },
      orderBy: { committedAt: "desc" },
      take: 20,
      select: { message: true },
    }),
    db.task.findMany({
      where: { projectId, status: { in: ["COMPLETED", "DONE"] }, isPrivate: false },
      orderBy: { updatedAt: "desc" },
      take: 10,
      select: { title: true, type: true },
    }),
  ]);

  const input = sanitizeForAi(
    JSON.stringify(
      {
        کارهای_تکمیل‌شده: doneTasks,
        پیام‌های_Commit: commits.map((c) => c.message.split("\n")[0]),
      },
      null,
      2
    ),
    2800
  );

  const prompt = `برای نسخهٔ بعدی این پروژه یک پیش‌نویس توضیحات انتشار به فارسی ساده و غیرفنی برای مدیران و اعضای سازمان بنویس: چه چیزهای جدید اضافه شده و چه چیزی بهتر شده است. فقط بر اساس داده‌های زیر و حداکثر ۶ بولت بنویس؛ هیچ موردی جعل نکن.\n\nداده‌ها:\n${input}`;
  return generateText(prompt);
}

/** ۵-ب) پیش‌نویس توضیحات Release برای نسخهٔ ثبت‌شده */
export async function generateReleaseNotes(
  projectId: string,
  releaseId: string
): Promise<AiResult> {
  const guard = await assertAiAllowed(projectId);
  if (guard.blocked) return fail(guard.blocked);

  const release = await db.release.findFirst({
    where: { id: releaseId, projectId },
    include: {
      tasks: {
        where: { isPrivate: false },
        select: { title: true, type: true, status: true },
      },
    },
  });
  if (!release) return fail("نسخه یافت نشد.");

  const commits = await db.gitCommit.findMany({
    where: { integration: { projectId } },
    orderBy: { committedAt: "desc" },
    take: 20,
    select: { message: true },
  });

  const input = sanitizeForAi(
    JSON.stringify(
      {
        نسخه: release.version,
        کارهای_متصل_به_نسخه: release.tasks,
        پیام‌های_Commit: commits.map((c) => c.message.split("\n")[0]),
      },
      null,
      2
    ),
    2800
  );

  const prompt = `برای نسخهٔ ${release.version} یک متن توضیحات انتشار به فارسی ساده برای اعضای سازمان و ناظران بنویس: چه چیزهای جدید، چه چیزی بهتر شده. فقط از این کارها و پیام‌های Commit استفاده کن و چیزی که در آنها نیست اضافه نکن. حداکثر ۶ بولت.\n\nداده‌ها:\n${input}`;
  return generateText(prompt);
}

/** ۶) پیشنهاد بهبود توضیح یک کار (وظیفه) */
export async function improveTaskDescription(
  projectId: string,
  title: string,
  description: string
): Promise<AiResult> {
  const guard = await assertAiAllowed(projectId);
  if (guard.blocked) return fail(guard.blocked);

  const cleanTitle = sanitizeForAi(title, 200);
  const cleanDesc = sanitizeForAi(description, 1500);
  if (!cleanTitle && !cleanDesc) {
    return fail("ابتدا عنوان یا توضیح کوتاهی برای کار بنویسید.");
  }

  const prompt = `به عنوان دستیار مدیریت پروژه، برای این وظیفه یک توضیح شفاف، کوتاه و قابل اقدام به فارسی ساده بنویس (۲ تا ۴ جمله و در صورت نیاز ۲ معیار انجام ساده). از اصطلاح فنی پیچیده و زیاده‌گویی پرهیز کن. خروجی فقط متن پیشنهادی توضیح باشد.\n\nعنوان کار: ${cleanTitle}\nتوضیح فعلی: ${cleanDesc || "—"}`;
  return generateText(prompt);
}

/** ۷) جدید ۱.۴: پیش‌نویس گزارش هفتگی وضعیت پروژه بر اساس ۷ روز اخیر */
export async function generateWeeklyUpdateDraft(projectId: string): Promise<{
  ok: boolean;
  error?: string;
  draft?: {
    summary: string;
    completedItems: string;
    inProgressItems: string;
    nextSteps: string;
    blockers: string;
    clientNeeds: string;
    deadlineNote: string;
  };
}> {
  const guard = await assertAiAllowed(projectId);
  if (guard.blocked) return { ok: false, error: guard.blocked };

  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const [project, recentTasks, recentLogs, waitingConvs, blockedTasks] = await Promise.all([
    db.project.findUnique({
      where: { id: projectId },
      select: { name: true, healthStatus: true, deadline: true },
    }),
    db.task.findMany({
      where: {
        projectId,
        updatedAt: { gte: sevenDaysAgo },
        status: { notIn: ["CANCELLED", "CANCELED"] },
      },
      select: { title: true, status: true, isPrivate: true, isBlocked: true, blockedReason: true },
      take: 25,
    }),
    db.dailyLog.findMany({
      where: { projectId, createdAt: { gte: sevenDaysAgo } },
      orderBy: { logDate: "desc" },
      take: 7,
      select: { doneText: true, nextText: true, blockerText: true },
    }),
    db.conversation.findMany({
      where: { projectId, status: "WAITING_CLIENT" },
      select: { title: true },
      take: 6,
    }),
    db.task.findMany({
      where: {
        projectId,
        isBlocked: true,
        status: { notIn: ["COMPLETED", "DONE", "CANCELLED", "CANCELED"] },
      },
      select: { title: true, blockedReason: true },
      take: 6,
    }),
  ]);

  const input = sanitizeForAi(
    JSON.stringify(
      {
        پروژه: project?.name,
        وضعیت_سلامت: project?.healthStatus,
        کارهای_تکمیل‌شده_۷_روز: recentTasks
          .filter((t) => normalizeTaskStatus(t.status) === "COMPLETED" && !t.isPrivate)
          .map((t) => t.title),
        کارهای_درحال_انجام: recentTasks
          .filter((t) => normalizeTaskStatus(t.status) === "IN_PROGRESS" && !t.isPrivate)
          .map((t) => t.title),
        گزارش‌های_روزانه: recentLogs,
        موارد_منتظر_بررسی_ناظر: waitingConvs.map((c) => c.title),
        کارهای_مسدود: blockedTasks,
      },
      null,
      2
    ),
    3800
  );

  const prompt = `بر اساس این داده‌های واقعی ۷ روز اخیر پروژه، یک پیش‌نویس گزارش هفتگی وضعیت برای مدیران و ناظران پروژه به فارسی ساده بنویس.
خروجی را دقیقاً با این برچسب‌ها در خطوط مجزا بده (بدون Markdown اضافه و بدون جعل عدد یا درصد):
[خلاصه]: ...
[تکمیل‌شده]: ...
[درحال‌انجام]: ...
[برنامه‌بعد]: ...
[موانع]: ...
[نیازبه_همکاری]: ...
[موعد]: ...

اگر برای بخشی داده‌ای نیست عبارت کوتاه «مورد جدیدی ثبت نشده است» را بنویس.
داده‌ها:
${input}`;

  const res = await generateText(prompt, { maxOutputTokens: 1600 });
  if (!res.ok || !res.text) {
    return { ok: false, error: res.error || "ساخت پیش‌نویس ناموفق بود." };
  }

  const pickSection = (label: string, nextLabels: string[]) => {
    const startIdx = res.text!.indexOf(`[${label}]:`);
    if (startIdx === -1) return "";
    const afterStart = res.text!.slice(startIdx + label.length + 3);
    let endIdx = afterStart.length;
    for (const nl of nextLabels) {
      const idx = afterStart.indexOf(`[${nl}]:`);
      if (idx !== -1 && idx < endIdx) endIdx = idx;
    }
    return afterStart.slice(0, endIdx).trim();
  };

  const labels = ["خلاصه", "تکمیل‌شده", "درحال‌انجام", "برنامه‌بعد", "موانع", "نیازبه_همکاری", "موعد"];
  const summary = pickSection("خلاصه", labels.slice(1)) || res.text.trim();
  return {
    ok: true,
    draft: {
      summary,
      completedItems: pickSection("تکمیل‌شده", labels.slice(2)),
      inProgressItems: pickSection("درحال‌انجام", labels.slice(3)),
      nextSteps: pickSection("برنامه‌بعد", labels.slice(4)),
      blockers: pickSection("موانع", labels.slice(5)),
      clientNeeds: pickSection("نیازبه_همکاری", labels.slice(6)),
      deadlineNote: pickSection("موعد", []),
    },
  };
}

/** ۸) جدید ۱.۴: پیشنهاد چک‌لیست شرایط انجام (Acceptance Criteria) برای کار */
export async function suggestTaskChecklist(
  projectId: string,
  title: string,
  description: string
): Promise<{ ok: boolean; items?: string[]; error?: string }> {
  const guard = await assertAiAllowed(projectId);
  if (guard.blocked) return { ok: false, error: guard.blocked };

  const cleanTitle = sanitizeForAi(title, 200);
  if (!cleanTitle) return { ok: false, error: "ابتدا عنوان وظیفه را وارد کنید." };

  const prompt = `برای این کار پروژه، ۳ تا ۵ شرط انجام (Acceptance Criteria) کوتاه، عملی و قابل تست به فارسی ساده پیشنهاد بده.
هر مورد را فقط در یک خط با علامت خط تیره (-) بنویس و هیچ مقدمه یا توضیح اضافی ننویس.

عنوان کار: ${cleanTitle}
توضیح: ${sanitizeForAi(description, 1200) || "—"}`;

  const res = await generateText(prompt, { maxOutputTokens: 600 });
  if (!res.ok || !res.text) {
    return { ok: false, error: res.error || "پیشنهاد چک‌لیست ناموفق بود." };
  }

  const items = res.text
    .split("\n")
    .map((line) => line.replace(/^[-•*\d.)\s]+/, "").trim())
    .filter((line) => line.length >= 3)
    .slice(0, 6);

  if (items.length === 0) {
    return { ok: false, error: "پیشنهاد معتبری دریافت نشد." };
  }
  return { ok: true, items };
}

/** ۹) جدید ۱.۴: پیشنهاد تقسیم یک Feature بزرگ به زیرکارهای کوچک */
export async function suggestSubtasksForFeature(
  projectId: string,
  taskId: string
): Promise<{ ok: boolean; items?: string[]; error?: string }> {
  const guard = await assertAiAllowed(projectId);
  if (guard.blocked) return { ok: false, error: guard.blocked };

  const task = await db.task.findFirst({
    where: { id: taskId, projectId },
    select: { title: true, description: true, type: true },
  });
  if (!task) return { ok: false, error: "کار یافت نشد." };

  const prompt = `این کار یا قابلیت را به ۳ تا ۵ زیرکار کوچک و اجرایی به فارسی ساده بشکن.
هر زیرکار فقط یک عنوان کوتاه در یک خط با علامت - باشد. هیچ متن اضافه‌ای ننویس.

عنوان: ${sanitizeForAi(task.title, 200)}
توضیح: ${sanitizeForAi(task.description, 1200) || "—"}`;

  const res = await generateText(prompt, { maxOutputTokens: 500 });
  if (!res.ok || !res.text) {
    return { ok: false, error: res.error || "پیشنهاد زیرکار ناموفق بود." };
  }

  const items = res.text
    .split("\n")
    .map((line) => line.replace(/^[-•*\d.)\s]+/, "").trim())
    .filter((line) => line.length >= 3)
    .slice(0, 6);

  if (items.length === 0) return { ok: false, error: "زیرکار معتبری پیشنهاد نشد." };
  return { ok: true, items };
}

/** ۱۰) جدید ۱.۴: خلاصه گفتگوهای طولانی */
export async function summarizeConversationThread(
  projectId: string,
  conversationId: string
): Promise<AiResult> {
  const guard = await assertAiAllowed(projectId);
  if (guard.blocked) return fail(guard.blocked);

  const conv = await db.conversation.findFirst({
    where: { id: conversationId, projectId },
    include: {
      messages: {
        orderBy: { createdAt: "asc" },
        include: { author: { select: { name: true, role: true } } },
      },
    },
  });
  if (!conv) return fail("گفت‌وگو یافت نشد.");

  const threadText = conv.messages
    .map(
      (m) =>
        `${m.author.name} (${normalizeProjectRole(m.author.role) === "OBSERVER" ? "ناظر" : "عضو تیم"}): ${m.body}`
    )
    .join("\n---\n");

  const prompt = `این گفت‌وگو را در ۳ تا ۵ خط کوتاه به فارسی ساده خلاصه کن: موضوع اصلی، تصمیم یا نتیجه فعلی، و اقدام بعدی چیست. فقط بر اساس متن زیر بنویس.\n\nعنوان: ${conv.title}\nمتن پیام‌ها:\n${sanitizeForAi(threadText, 3500)}`;
  return generateText(prompt, { maxOutputTokens: 600 });
}
