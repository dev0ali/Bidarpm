// توابع خالص و قابل تست برای گردش کار روزانه (وظایف، اسناد، وابستگی‌ها، نقاط عطف، @mention و نسخه‌ها) — v1.6.6

import {
  isTaskOverdue,
  computeProjectTaskProgress,
  normalizeTaskStatus,
} from "./dashboard-helpers";
import { TASK_PRIORITY, TASK_STATUS } from "./constants";

export type ChecklistItem = {
  id: string;
  text: string;
  done: boolean;
};

export type TimeLogEntry = {
  id: string;
  minutes: number;
  note: string;
  date: string;
  createdAt: string;
};

export function parseChecklistJson(raw: string | null | undefined): ChecklistItem[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && typeof item.text === "string")
      .map((item, idx) => ({
        id: typeof item.id === "string" && item.id ? item.id : `chk-${idx}`,
        text: String(item.text).trim(),
        done: Boolean(item.done),
      }))
      .filter((item) => item.text.length > 0);
  } catch {
    return [];
  }
}

export function parseLabelsJson(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((x) => String(x).trim()).filter(Boolean);
  } catch {
    return [];
  }
}

export function parseTimeLogJson(raw: string | null | undefined): TimeLogEntry[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((x) => x && typeof x.minutes === "number" && x.minutes > 0)
      .map((x, idx) => ({
        id: typeof x.id === "string" && x.id ? x.id : `tl-${idx}`,
        minutes: Math.max(1, Math.round(Number(x.minutes))),
        note: typeof x.note === "string" ? x.note : "",
        date: typeof x.date === "string" ? x.date : "",
        createdAt: typeof x.createdAt === "string" ? x.createdAt : "",
      }));
  } catch {
    return [];
  }
}

export type FilterableTask = {
  id: string;
  title: string;
  description: string;
  status: string;
  priority: string;
  type?: string;
  position?: number;
  isBlocked?: boolean;
  parentTaskId?: string | null;
  epicId?: string | null;
  labelsJson?: string;
  dueDate: Date | string | null;
  isPrivate: boolean;
  updatedAt: Date | string;
};

export type TaskFilterOptions = {
  query?: string;
  status?: string;
  priority?: string;
  type?: string;
  epicId?: string;
  label?: string;
  overdueOnly?: boolean;
  blockedOnly?: boolean;
  excludeEpics?: boolean;
  excludeSubtasks?: boolean;
  sortBy?: "default" | "dueDate" | "updatedAt" | "position";
  now?: Date;
};

const DEFAULT_STATUS_ORDER = [
  "BACKLOG",
  "NOT_STARTED",
  "CHANGES_REQUESTED",
  "IN_PROGRESS",
  "IN_REVIEW",
  "WAITING_FOR_DATA",
  "AWAITING_SUPERVISOR_APPROVAL",
  "COMPLETED",
  "CANCELLED",
];

/** نگاشت هر وضعیت برد به یکی از ۴ ستون ثابت کانبان (بک‌لاگ روی برد نیست). */
export function getKanbanColumnForStatus(
  status: string
): "NOT_STARTED" | "IN_PROGRESS" | "IN_REVIEW" | "COMPLETED" | null {
  const s = normalizeTaskStatus(status);
  switch (s) {
    case "BACKLOG":
      return null;
    case "NOT_STARTED":
    case "CHANGES_REQUESTED":
      return "NOT_STARTED";
    case "IN_PROGRESS":
      return "IN_PROGRESS";
    case "IN_REVIEW":
    case "WAITING_FOR_DATA":
    case "AWAITING_SUPERVISOR_APPROVAL":
      return "IN_REVIEW";
    case "COMPLETED":
    case "CANCELLED":
      return "COMPLETED";
    default:
      return "NOT_STARTED";
  }
}

export function filterAndSortTasks<T extends FilterableTask>(
  tasks: T[],
  options: TaskFilterOptions = {}
): T[] {
  const query = (options.query ?? "").trim().toLowerCase();
  const status = options.status ?? "ALL";
  const normalizedTargetStatus = status === "ALL" ? "ALL" : normalizeTaskStatus(status);
  const priority = options.priority ?? "ALL";
  const type = options.type ?? "ALL";
  const epicId = options.epicId ?? "ALL";
  const label = options.label ?? "ALL";
  const overdueOnly = Boolean(options.overdueOnly);
  const blockedOnly = Boolean(options.blockedOnly);
  const excludeEpics = Boolean(options.excludeEpics);
  const excludeSubtasks = Boolean(options.excludeSubtasks);
  const sortBy = options.sortBy ?? "default";
  const now = options.now ?? new Date();

  const filtered = tasks.filter((t) => {
    if (excludeEpics && t.type === "EPIC") return false;
    if (excludeSubtasks && (t.type === "SUBTASK" || Boolean(t.parentTaskId))) return false;
    if (query) {
      const hay = `${t.title} ${t.description}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    if (normalizedTargetStatus !== "ALL" && normalizeTaskStatus(t.status) !== normalizedTargetStatus) {
      return false;
    }
    if (priority !== "ALL" && t.priority !== priority) return false;
    if (type !== "ALL" && (t.type ?? "TASK") !== type) return false;
    if (epicId !== "ALL" && t.epicId !== epicId) return false;
    if (label !== "ALL") {
      const labels = parseLabelsJson(t.labelsJson);
      if (!labels.includes(label)) return false;
    }
    if (overdueOnly && !isTaskOverdue(t.dueDate, t.status, now)) return false;
    if (blockedOnly && !t.isBlocked) return false;
    return true;
  });

  return [...filtered].sort((a, b) => {
    if (sortBy === "dueDate") {
      const da = a.dueDate ? new Date(a.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
      const db = b.dueDate ? new Date(b.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
      if (da !== db) return da - db;
    }
    if (sortBy === "updatedAt") {
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    }
    if (sortBy === "position") {
      const pa = a.position ?? 0;
      const pb = b.position ?? 0;
      if (pa !== pb) return pa - pb;
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    }
    const sa = DEFAULT_STATUS_ORDER.indexOf(normalizeTaskStatus(a.status));
    const sb = DEFAULT_STATUS_ORDER.indexOf(normalizeTaskStatus(b.status));
    if (sa !== sb) return sa - sb;
    const pa = a.position ?? 0;
    const pb = b.position ?? 0;
    if (pa !== pb) return pa - pb;
    return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
  });
}

export function detectDependencyCycle(
  existingLinks: { sourceTaskId: string; targetTaskId: string; type: string }[],
  sourceTaskId: string,
  targetTaskId: string,
  linkType: string = "BLOCKS"
): boolean {
  if (sourceTaskId === targetTaskId) return true;
  if (linkType !== "BLOCKS") return false;

  const adj = new Map<string, string[]>();
  for (const link of existingLinks) {
    if (link.type !== "BLOCKS") continue;
    const list = adj.get(link.sourceTaskId) ?? [];
    list.push(link.targetTaskId);
    adj.set(link.sourceTaskId, list);
  }

  const visited = new Set<string>();
  const queue: string[] = [targetTaskId];
  while (queue.length > 0) {
    const curr = queue.shift()!;
    if (curr === sourceTaskId) return true;
    if (visited.has(curr)) continue;
    visited.add(curr);
    for (const next of adj.get(curr) ?? []) {
      if (!visited.has(next)) queue.push(next);
    }
  }
  return false;
}

export function computeGroupProgress(
  tasks: { status: string; type?: string | null; parentTaskId?: string | null; isPrivate?: boolean }[],
  options: { forClient?: boolean } = {}
): { done: number; active: number; percent: number | null } {
  const { done, active } = computeProjectTaskProgress(tasks, options);
  const percent = active === 0 ? null : Math.round((done / active) * 100);
  return { done, active, percent };
}

/** استخراج نام‌های کاربری mentionشده در متن (@username) بدون تکرار. */
export function extractMentionUsernames(text: string | null | undefined): string[] {
  if (!text) return [];
  const matches = text.matchAll(/(?:^|[\s،؛:(])@([a-zA-Z0-9._-]{2,32})/g);
  const found = new Set<string>();
  for (const m of matches) {
    if (m[1]) found.add(m[1].toLowerCase());
  }
  return Array.from(found);
}

/** اعتبارسنجی قالب شماره نسخه اسناد (مانند 1.0 یا 2.1.3). */
export function isValidVersionNumber(version: string | null | undefined): boolean {
  if (!version) return false;
  return /^\d+(?:\.\d+){1,2}$/.test(version.trim());
}

/** پیشنهاد شماره نسخه بعدی بر اساس نسخه فعلی سند. */
export function suggestNextVersion(current: string | null | undefined): string {
  const clean = (current ?? "1.0").trim();
  const parts = clean.split(".").map((n) => Number(n));
  if (parts.length < 2 || parts.some((n) => !Number.isInteger(n) || n < 0)) {
    return "1.1";
  }
  parts[parts.length - 1] += 1;
  return parts.join(".");
}

/** اعتبارسنجی ساخت یا ویرایش نقطه عطف (عنوان معتبر + حداقل یک وظیفه متصل). */
export function validateMilestoneInput(input: {
  title: string;
  linkedTaskIds: string[];
}): { ok: boolean; error?: string } {
  if (input.title.trim().length < 2) {
    return { ok: false, error: "عنوان نقطه عطف باید حداقل ۲ نویسه باشد." };
  }
  const uniqueTasks = Array.from(new Set(input.linkedTaskIds.filter(Boolean)));
  if (uniqueTasks.length === 0) {
    return { ok: false, error: "هر نقطه عطف باید حداقل به یک وظیفهٔ پروژه متصل باشد." };
  }
  return { ok: true };
}

export type DiffLine = {
  kind: "same" | "added" | "removed";
  text: string;
};

export function computeLineDiff(oldText: string, newText: string): DiffLine[] {
  const a = oldText.split("\n");
  const b = newText.split("\n");
  const n = a.length;
  const m = b.length;

  if (n * m > 40000) {
    const out: DiffLine[] = [];
    for (const line of a) out.push({ kind: "removed", text: line });
    for (const line of b) out.push({ kind: "added", text: line });
    return out;
  }

  const dp: number[][] = Array.from({ length: n + 1 }, () => Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      if (a[i] === b[j]) dp[i][j] = dp[i + 1][j + 1] + 1;
      else dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  const result: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      result.push({ kind: "same", text: a[i] });
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      result.push({ kind: "removed", text: a[i] });
      i += 1;
    } else {
      result.push({ kind: "added", text: b[j] });
      j += 1;
    }
  }
  while (i < n) {
    result.push({ kind: "removed", text: a[i] });
    i += 1;
  }
  while (j < m) {
    result.push({ kind: "added", text: b[j] });
    j += 1;
  }
  return result;
}

export type TurnOwner = "CLIENT" | "DEVELOPER" | "CLOSED";

export function getConversationTurn(params: {
  status: string;
  createdByRole?: string | null;
  lastMessageAuthorRole?: string | null;
}): {
  turn: TurnOwner;
  label: string;
} {
  if (params.status === "CLOSED") {
    return { turn: "CLOSED", label: "بسته‌شده / حل‌شده" };
  }
  if (params.status === "WAITING_CLIENT") {
    return { turn: "CLIENT", label: "نوبت پاسخ ناظر / محصول" };
  }
  if (params.lastMessageAuthorRole === "DEVELOPER" || params.lastMessageAuthorRole === "EXECUTOR") {
    return { turn: "CLIENT", label: "نوبت پاسخ ناظر / محصول" };
  }
  if (params.lastMessageAuthorRole === "CLIENT" || params.lastMessageAuthorRole === "OBSERVER") {
    return { turn: "DEVELOPER", label: "نوبت پاسخ تیم اجرا" };
  }
  if (params.createdByRole === "CLIENT" || params.createdByRole === "OBSERVER") {
    return { turn: "DEVELOPER", label: "نوبت پاسخ تیم اجرا" };
  }
  return { turn: "CLIENT", label: "نوبت پاسخ ناظر / محصول" };
}

export type StarterTemplateId = "EMPTY" | "WEBSITE" | "ECOMMERCE" | "DASHBOARD" | "MVP";

export type StarterTaskPreset = {
  key: string;
  title: string;
  description: string;
  priority: "NORMAL" | "IMPORTANT";
  type?: "TASK" | "FEATURE";
  epicKey?: string;
};

export type StarterEpicPreset = {
  key: string;
  title: string;
  description: string;
};

export type StarterMilestonePreset = {
  title: string;
  description: string;
  offsetDays: number;
};

export type StarterTemplate = {
  id: StarterTemplateId;
  label: string;
  summary: string;
  epics?: StarterEpicPreset[];
  milestones?: StarterMilestonePreset[];
  tasks: StarterTaskPreset[];
};

export const PROJECT_STARTER_TEMPLATES: StarterTemplate[] = [
  {
    id: "EMPTY",
    label: "پروژه خالی",
    summary: "بدون وظیفه پیش‌فرض؛ وظایف و بخش‌ها را خودتان بعداً اضافه می‌کنید.",
    tasks: [],
  },
  {
    id: "WEBSITE",
    label: "وب‌سایت شرکتی",
    summary: "چیدمان صفحات معرفی، فرم تماس، سئو پایه و بررسی نهایی.",
    epics: [
      { key: "web-design", title: "طراحی و ساختار صفحات", description: "چیدمان و تایید رابط صفحات معرفی" },
      { key: "web-launch", title: "توسعه، سئو و تحویل", description: "پیاده‌سازی فرم‌ها، سئو پایه و تحویل نهایی" },
    ],
    milestones: [
      { title: "تأیید طراحی و ساختار محتوا", description: "تأیید وایرفریم و ساختار منوها", offsetDays: 7 },
      { title: "تحویل نسخه نهایی وب‌سایت", description: "راه‌اندازی نهایی روی دامنه اصلی", offsetDays: 21 },
    ],
    tasks: [
      {
        key: "web-architecture",
        title: "تأیید ساختار صفحات و محتوای اصلی",
        description: "نهایی کردن منوها، بخش معرفی و ساختار صفحه اصلی",
        priority: "IMPORTANT",
        epicKey: "web-design",
      },
      {
        key: "web-home-design",
        title: "پیاده‌سازی صفحه اصلی و صفحات معرفی",
        description: "ساخت رابط واکنش‌گرا برای موبایل و دسکتاپ",
        priority: "IMPORTANT",
        type: "FEATURE",
        epicKey: "web-design",
      },
      {
        key: "web-contact",
        title: "راه‌اندازی فرم تماس و اطلاعات ارتباطی",
        description: "اتصال فرم درخواست و بررسی اعتبارسنجی ورودی‌ها",
        priority: "NORMAL",
        type: "FEATURE",
        epicKey: "web-launch",
      },
      {
        key: "web-seo-launch",
        title: "بررسی سرعت، متاهای سئو و تحویل نهایی",
        description: "تست نهایی لینک‌ها، عنوان صفحات و آماده انتشار",
        priority: "NORMAL",
        epicKey: "web-launch",
      },
    ],
  },
  {
    id: "ECOMMERCE",
    label: "فروشگاه اینترنتی",
    summary: "کاتالوگ محصولات، سبد خرید، درگاه پرداخت، پنل سفارش و تحویل.",
    epics: [
      { key: "ecom-catalog", title: "کاتالوگ و صفحه محصول", description: "مدیریت دسته‌بندی، جست‌وجو و نمایش محصول" },
      { key: "ecom-checkout", title: "سبد خرید و پرداخت آنلاین", description: "فرآیند خرید، آدرس و اتصال به درگاه پرداخت" },
      { key: "ecom-orders", title: "مدیریت سفارش‌ها و ارسال", description: "پیگیری سفارش برای تیم محصول و خریدار" },
    ],
    milestones: [
      { title: "آماده‌سازی کاتالوگ محصولات", description: "نمایش دسته‌بندی‌ها، جست‌وجو و صفحه جزئیات محصول", offsetDays: 10 },
      { title: "اتصال درگاه پرداخت و تست خرید", description: "آزمایش کامل سبد خرید و ثبت سفارش واقعی", offsetDays: 20 },
      { title: "افتتاح فروشگاه و تحویل نهایی", description: "بررسی امنیتی و تحویل نهایی به تیم نظارت", offsetDays: 30 },
    ],
    tasks: [
      {
        key: "ecom-catalog-ui",
        title: "طراحی و پیاده‌سازی لیست محصولات و فیلترها",
        description: "صفحه دسته‌بندی، فیلتر قیمت و صفحه جزئیات محصول",
        priority: "IMPORTANT",
        type: "FEATURE",
        epicKey: "ecom-catalog",
      },
      {
        key: "ecom-cart",
        title: "پیاده‌سازی سبد خرید و ثبت آدرس ارسال",
        description: "افزودن به سبد، تغییر تعداد و محاسبه هزینه ارسال",
        priority: "IMPORTANT",
        type: "FEATURE",
        epicKey: "ecom-checkout",
      },
      {
        key: "ecom-payment",
        title: "اتصال درگاه پرداخت و تاییدیه سفارش",
        description: "تراکنش امن و نمایش رسید سفارش برای خریدار",
        priority: "IMPORTANT",
        type: "FEATURE",
        epicKey: "ecom-checkout",
      },
      {
        key: "ecom-admin",
        title: "بخش مدیریت سفارش‌ها و وضعیت ارسال",
        description: "مشاهده و تغییر وضعیت سفارش از ثبت تا ارسال",
        priority: "NORMAL",
        epicKey: "ecom-orders",
      },
    ],
  },
  {
    id: "DASHBOARD",
    label: "پنل مدیریتی / داشبورد",
    summary: "احراز هویت، جداول و فیلترها، مدیریت کاربران و گزارش‌ها.",
    epics: [
      { key: "dash-core", title: "هسته دسترسی و نمای کلی", description: "ورود امن و داشبورد شاخص‌ها" },
      { key: "dash-data", title: "مدیریت داده‌ها و گزارش‌ها", description: "جداول، جست‌وجو و گزارش‌گیری" },
    ],
    milestones: [
      { title: "نسخه آزمایشی داشبورد", description: "آماده شدن ورود و نمای کلی شاخص‌ها", offsetDays: 10 },
      { title: "تحویل نسخه کامل پنل", description: "تکمیل جداول و تست جریان‌های مدیریتی", offsetDays: 24 },
    ],
    tasks: [
      {
        key: "dash-auth",
        title: "پیاده‌سازی ورود و سطوح دسترسی",
        description: "ساخت صفحه ورود و محدودسازی بخش‌های مدیریتی بر اساس نقش",
        priority: "IMPORTANT",
        epicKey: "dash-core",
      },
      {
        key: "dash-overview",
        title: "ساخت نمای کلی و کارت‌های وضعیت",
        description: "نمایش شاخص‌های کلیدی و دسترسی سریع به بخش‌های روزمره",
        priority: "IMPORTANT",
        type: "FEATURE",
        epicKey: "dash-core",
      },
      {
        key: "dash-crud",
        title: "پیاده‌سازی جدول‌ها، جست‌وجو و ثبت اطلاعات",
        description: "فرم‌های ثبت/ویرایش همراه با فیلتر و صفحه‌بندی",
        priority: "NORMAL",
        type: "FEATURE",
        epicKey: "dash-data",
      },
      {
        key: "dash-qa",
        title: "تست جریان‌های اصلی و تحویل برای بازبینی ناظر",
        description: "بررسی خطاهای احتمالی در دسکتاپ و موبایل",
        priority: "NORMAL",
        epicKey: "dash-data",
      },
    ],
  },
  {
    id: "MVP",
    label: "محصول اولیه (MVP)",
    summary: "تعیین محدوده نسخه اول، جریان اصلی کاربر و انتشار آزمایشی.",
    epics: [
      { key: "mvp-build", title: "پیاده‌سازی هسته MVP", description: "تایید محدوده و ساخت مسیر اصلی کاربر" },
      { key: "mvp-pilot", title: "بازبینی و انتشار آزمایشی", description: "تست با تیم محصول و کاربران اولیه" },
    ],
    milestones: [
      { title: "تأیید محدوده MVP", description: "نهایی شدن قابلیت‌های ضروری نسخه اول", offsetDays: 5 },
      { title: "انتشار آزمایشی نسخه اول", description: "ارائه نسخه قابل تست به ناظران پروژه", offsetDays: 18 },
    ],
    tasks: [
      {
        key: "mvp-scope",
        title: "تأیید محدوده نسخهٔ اول (MVP)",
        description: "مشخص کردن ویژگی‌های ضروری نسخه اول و موارد خارج از محدوده",
        priority: "IMPORTANT",
        epicKey: "mvp-build",
      },
      {
        key: "mvp-core-flow",
        title: "ساخت جریان اصلی محصول",
        description: "پیاده‌سازی مسیر کلیدی از ورود کاربر تا نتیجه اصلی",
        priority: "IMPORTANT",
        type: "FEATURE",
        epicKey: "mvp-build",
      },
      {
        key: "mvp-feedback",
        title: "بازبینی آزمایشی با مدیر محصول و ناظران",
        description: "ارائه نسخه اولیه و ثبت اصلاحات اولویت‌دار",
        priority: "NORMAL",
        epicKey: "mvp-pilot",
      },
      {
        key: "mvp-release",
        title: "انتشار نسخهٔ اولیه برای تست کاربران",
        description: "آماده‌سازی نسخه پایدار و ثبت یادداشت انتشار",
        priority: "NORMAL",
        epicKey: "mvp-pilot",
      },
    ],
  },
];

export function getStarterTemplate(id: string | null | undefined): StarterTemplate {
  return (
    PROJECT_STARTER_TEMPLATES.find((t) => t.id === id) ?? PROJECT_STARTER_TEMPLATES[0]
  );
}

export function resolveStarterTasks(
  templateId: string | null | undefined,
  selectedKeys: string[]
): StarterTaskPreset[] {
  const tpl = getStarterTemplate(templateId);
  if (tpl.tasks.length === 0 || selectedKeys.length === 0) return [];
  const wanted = new Set(selectedKeys);
  return tpl.tasks.filter((t) => wanted.has(t.key));
}

export type ActivityCategory = "ALL" | "LOGS" | "TASKS" | "CONVERSATIONS" | "RELEASES";

export const ACTIVITY_FILTER_OPTIONS: { id: ActivityCategory; label: string }[] = [
  { id: "ALL", label: "همه" },
  { id: "LOGS", label: "گزارش پیشرفت" },
  { id: "TASKS", label: "وظایف" },
  { id: "CONVERSATIONS", label: "گفت‌وگو و تصمیم‌ها" },
  { id: "RELEASES", label: "نسخه‌های منتشرشده" },
];

export function classifyActivityCategory(type: string): Exclude<ActivityCategory, "ALL"> | "OTHER" {
  if (type.startsWith("LOG_") || type.startsWith("UPDATE_")) return "LOGS";
  if (type.startsWith("TASK_") || type.startsWith("MILESTONE_")) return "TASKS";
  if (
    type.startsWith("CONVERSATION_") ||
    type === "MESSAGE_SENT" ||
    type === "APPROVAL_DECIDED" ||
    type.startsWith("IDEA_")
  ) {
    return "CONVERSATIONS";
  }
  if (type.startsWith("RELEASE_")) return "RELEASES";
  return "OTHER";
}

export function filterActivitiesByCategory<T extends { type: string }>(
  activities: T[],
  category: ActivityCategory
): T[] {
  if (category === "ALL") return activities;
  return activities.filter((a) => classifyActivityCategory(a.type) === category);
}

export function getActivityHref(
  projectId: string,
  type: string,
  isClient: boolean = false
): string {
  const base = isClient ? `/client/projects/${projectId}` : `/projects/${projectId}`;
  if (type.startsWith("LOG_") || type.startsWith("UPDATE_")) return `${base}?tab=logs`;
  if (type.startsWith("TASK_")) return `${base}?tab=tasks`;
  if (type.startsWith("MILESTONE_")) return `${base}?tab=roadmap`;
  if (type.startsWith("IDEA_")) return `${base}?tab=conversations&section=ideas`;
  if (
    type.startsWith("CONVERSATION_") ||
    type === "MESSAGE_SENT" ||
    type === "APPROVAL_DECIDED"
  ) {
    return `${base}?tab=conversations`;
  }
  if (type.startsWith("RELEASE_")) {
    return isClient ? `${base}?tab=logs` : `${base}?tab=roadmap`;
  }
  if (type.startsWith("DOCUMENT_")) return `${base}?tab=documents`;
  if (type.startsWith("GIT_") || type.startsWith("COMMITS_")) {
    return isClient ? `${base}?tab=overview` : `${base}?tab=github`;
  }
  if (type === "COMMIT_SUMMARY_PUBLISHED") {
    return isClient ? `${base}?tab=logs` : `${base}?tab=github`;
  }
  if (type.startsWith("INVITATION_") || type === "MEMBER_JOINED" || type.startsWith("PROJECT_")) {
    return isClient ? `${base}?tab=overview` : `${base}?tab=settings`;
  }
  return `${base}?tab=overview`;
}

export function formatTaskVisibilityLabel(isPrivate: boolean): string {
  return isPrivate ? "فقط داخلی" : "قابل مشاهده برای ناظران";
}

export function formatTaskRevisionValue(field: string, raw: string | null | undefined): string {
  if (!raw) return "—";
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      if (typeof parsed.status === "string") {
        const norm = normalizeTaskStatus(parsed.status);
        return TASK_STATUS[norm]?.label ?? parsed.status;
      }
      if (typeof parsed.priority === "string") {
        return TASK_PRIORITY[parsed.priority as keyof typeof TASK_PRIORITY]?.label ?? parsed.priority;
      }
      const entries = Object.entries(parsed)
        .filter(([, v]) => v !== undefined && v !== null && String(v).trim() !== "")
        .map(([k, v]) => {
          if (k === "status") {
            const norm = normalizeTaskStatus(String(v));
            return TASK_STATUS[norm]?.label ?? String(v);
          }
          if (k === "priority") {
            return TASK_PRIORITY[String(v) as keyof typeof TASK_PRIORITY]?.label ?? String(v);
          }
          return `${k}: ${String(v)}`;
        });
      return entries.length > 0 ? entries.join(" · ") : "—";
    }
    return String(parsed);
  } catch {
    if (field === "status") {
      const norm = normalizeTaskStatus(raw);
      return TASK_STATUS[norm]?.label ?? raw;
    }
    return raw;
  }
}
