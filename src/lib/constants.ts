import pkg from "../../package.json";

// ثابت‌های مشترک سامانه — نسخه، وضعیت‌ها و برچسب‌های فارسی (v1.6.9.3)

export function toPersianDigits(input: string | number): string {
  const map = ["۰", "۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹"];
  return String(input).replace(/\d/g, (d) => map[Number(d)] ?? d);
}

export const APP_NAME = "سامانه مدیریت پروژه بیدار";
export const APP_VERSION = pkg.version;
export const APP_VERSION_LABEL = `نسخهٔ ${toPersianDigits(APP_VERSION)}`;
export const APP_BRAND_FOOTER = `${APP_NAME} · ${APP_VERSION_LABEL}`;

// BDR-169-34: رنگ وضعیت پروژه از توکن‌های معنایی می‌آید؛ آیکون از نگاشت Lucide در StatusBadge.
export const PROJECT_STATUS = {
  ACTIVE: { label: "فعال", color: "bg-pstatus-active-bg text-pstatus-active-fg border-pstatus-active-border" },
  OPERATING: { label: "در حال بهره‌برداری", color: "bg-pstatus-operating-bg text-pstatus-operating-fg border-pstatus-operating-border" },
  PAUSED: { label: "متوقف", color: "bg-pstatus-paused-bg text-pstatus-paused-fg border-pstatus-paused-border" },
  COMPLETED: { label: "تکمیل‌شده", color: "bg-pstatus-completed-bg text-pstatus-completed-fg border-pstatus-completed-border" },
  ARCHIVED: { label: "آرشیوشده", color: "bg-pstatus-archived-bg text-pstatus-archived-fg border-pstatus-archived-border" },
  // سازگاری با داده‌های قدیمی
  PLANNING: { label: "برنامه‌ریزی", color: "bg-pstatus-planning-bg text-pstatus-planning-fg border-pstatus-planning-border" },
} as const;

// BDR-169-34 §4: آیکون و علامت غیررنگی وضعیت پروژه
export const PROJECT_STATUS_VISUAL: Record<string, string> = {
  ACTIVE: "Play",
  OPERATING: "Activity",
  PAUSED: "Pause",
  COMPLETED: "CircleCheck",
  ARCHIVED: "Archive",
  PLANNING: "Archive",
};

export const CANONICAL_PROJECT_STATUS_KEYS = [
  "ACTIVE",
  "OPERATING",
  "PAUSED",
  "COMPLETED",
  "ARCHIVED",
] as const;

export type ProjectStatusKey = keyof typeof PROJECT_STATUS;

export const PROJECT_PHASE = {
  ANALYSIS: { label: "تحلیل و نیازمندی‌ها", color: "bg-slate-100 text-slate-700 border-slate-200" },
  DESIGN: { label: "طراحی", color: "bg-violet-50 text-violet-700 border-violet-200" },
  DEVELOPMENT: { label: "توسعه و پیاده‌سازی", color: "bg-brand-soft text-brand-primary border-brand-primary/20" },
  TESTING: { label: "تست و کنترل کیفیت", color: "bg-amber-50 text-amber-800 border-amber-200" },
  REVIEW: { label: "بازبینی و تأیید", color: "bg-orange-50 text-orange-700 border-orange-200" },
  DEPLOYMENT: { label: "استقرار", color: "bg-sky-50 text-sky-700 border-sky-200" },
  SUPPORT: { label: "نگهداری و توسعه مستمر", color: "bg-teal-50 text-teal-700 border-teal-200" },
  // سازگاری با داده‌های قدیمی
  PLANNING: { label: "برنامه‌ریزی", color: "bg-slate-100 text-slate-700 border-slate-200" },
  CLOSED: { label: "بسته‌شده", color: "bg-emerald-50 text-emerald-700 border-emerald-200" },
} as const;

export const PROJECT_PHASE_KEYS = [
  "ANALYSIS",
  "DESIGN",
  "DEVELOPMENT",
  "TESTING",
  "REVIEW",
  "DEPLOYMENT",
  "SUPPORT",
  "PLANNING",
  "CLOSED",
] as const;

export type ProjectPhaseKey = keyof typeof PROJECT_PHASE;

export const PROJECT_HEALTH = {
  ON_TRACK: {
    label: "روال عادی",
    color: "bg-emerald-50 text-emerald-700 border-emerald-200",
    dot: "bg-emerald-600",
  },
  AT_RISK: {
    label: "نیازمند توجه",
    color: "bg-amber-50 text-amber-800 border-amber-200",
    dot: "bg-amber-600",
  },
  OFF_TRACK: {
    label: "عقب‌افتاده",
    color: "bg-rose-50 text-rose-700 border-rose-200",
    dot: "bg-rose-600",
  },
  NO_UPDATE: {
    label: "بدون گزارش جدید",
    color: "bg-slate-100 text-slate-600 border-slate-200",
    dot: "bg-slate-400",
  },
} as const;

export type ProjectHealthKey = keyof typeof PROJECT_HEALTH;

export const TASK_TYPE = {
  TASK: { label: "وظیفه", color: "bg-slate-100 text-slate-700 border-slate-200" },
  BUG: { label: "باگ", color: "bg-rose-50 text-rose-700 border-rose-200" },
  FEATURE: { label: "قابلیت جدید", color: "bg-brand-soft text-brand-primary border-brand-primary/20" },
  SUBTASK: { label: "زیروظیفه", color: "bg-slate-50 text-slate-600 border-slate-200" },
  EPIC: { label: "بخش بزرگ", color: "bg-amber-50 text-amber-800 border-amber-300" },
} as const;

export type TaskTypeKey = keyof typeof TASK_TYPE;

// BDR-169-34: رنگ وضعیت وظیفه از توکن‌های معنایی؛ «نیازمند اصلاح» نارنجی است نه قرمز (قرمز فقط خطا).
export const TASK_STATUS = {
  BACKLOG: {
    label: "بک‌لاگ (برنامه‌ریزی‌نشده)",
    color: "bg-status-backlog-bg text-status-backlog-fg border-status-backlog-border border-dashed",
  },
  NOT_STARTED: {
    label: "انجام نشده",
    color: "bg-status-notstarted-bg text-status-notstarted-fg border-status-notstarted-border",
  },
  CHANGES_REQUESTED: {
    label: "نیازمند اصلاح",
    color: "bg-status-changes-bg text-status-changes-fg border-status-changes-border",
  },
  IN_PROGRESS: {
    label: "در حال انجام",
    color: "bg-status-inprogress-bg text-status-inprogress-fg border-status-inprogress-border",
  },
  IN_REVIEW: {
    label: "در حال بررسی ناظر",
    color: "bg-status-inreview-bg text-status-inreview-fg border-status-inreview-border",
  },
  WAITING_FOR_DATA: {
    label: "منتظر دریافت دیتا",
    color: "bg-status-waitingdata-bg text-status-waitingdata-fg border-status-waitingdata-border",
  },
  AWAITING_SUPERVISOR_APPROVAL: {
    label: "منتظر تأیید ناظر",
    color: "bg-status-awaiting-bg text-status-awaiting-fg border-status-awaiting-border",
  },
  COMPLETED: {
    label: "تمام‌شده",
    color: "bg-status-completed-bg text-status-completed-fg border-status-completed-border",
  },
  CANCELLED: {
    label: "لغوشده",
    color: "bg-status-cancelled-bg text-status-cancelled-fg border-status-cancelled-border",
  },
} as const;

// BDR-169-34 §3: آیکون Lucide و علامت غیررنگی هر وضعیت وظیفه (تمایز بدون رنگ)
export const TASK_STATUS_VISUAL: Record<string, string> = {
  BACKLOG: "Archive",
  NOT_STARTED: "Circle",
  IN_PROGRESS: "CircleDashed",
  IN_REVIEW: "Eye",
  AWAITING_SUPERVISOR_APPROVAL: "UserCheck",
  WAITING_FOR_DATA: "Hourglass",
  CHANGES_REQUESTED: "RotateCcw",
  COMPLETED: "CircleCheck",
  CANCELLED: "CircleX",
};

export type TaskStatusKey = keyof typeof TASK_STATUS;

export const CANONICAL_TASK_STATUSES: TaskStatusKey[] = [
  "NOT_STARTED",
  "CHANGES_REQUESTED",
  "IN_PROGRESS",
  "IN_REVIEW",
  "WAITING_FOR_DATA",
  "AWAITING_SUPERVISOR_APPROVAL",
  "COMPLETED",
  "CANCELLED",
  "BACKLOG",
];

export const BOARD_TASK_STATUSES: TaskStatusKey[] = [
  "NOT_STARTED",
  "CHANGES_REQUESTED",
  "IN_PROGRESS",
  "IN_REVIEW",
  "WAITING_FOR_DATA",
  "AWAITING_SUPERVISOR_APPROVAL",
  "COMPLETED",
  "CANCELLED",
];

export const KANBAN_COLUMNS = [
  {
    id: "NOT_STARTED",
    title: "انجام نشده",
    subtitle: "انجام‌نشده و نیازمند اصلاح",
    statuses: ["NOT_STARTED", "CHANGES_REQUESTED"] as TaskStatusKey[],
    dropStatus: "NOT_STARTED" as TaskStatusKey,
  },
  {
    id: "IN_PROGRESS",
    title: "در حال انجام",
    subtitle: "وظایف در حال اجرا",
    statuses: ["IN_PROGRESS"] as TaskStatusKey[],
    dropStatus: "IN_PROGRESS" as TaskStatusKey,
  },
  {
    id: "IN_REVIEW",
    title: "در حال بررسی",
    subtitle: "بررسی، انتظار داده یا تایید ناظر",
    statuses: ["IN_REVIEW", "WAITING_FOR_DATA", "AWAITING_SUPERVISOR_APPROVAL"] as TaskStatusKey[],
    dropStatus: "IN_REVIEW" as TaskStatusKey,
  },
  {
    id: "COMPLETED",
    title: "بسته‌شده",
    subtitle: "تکمیل‌شده و لغوشده",
    statuses: ["COMPLETED", "CANCELLED"] as TaskStatusKey[],
    dropStatus: "COMPLETED" as TaskStatusKey,
  },
] as const;

export const KANBAN_COLUMN_KEYS: TaskStatusKey[] = [
  "NOT_STARTED",
  "IN_PROGRESS",
  "IN_REVIEW",
  "COMPLETED",
];

/**
 * BDR-169-39: نگاشت برد چهارستونی — ۸ وضعیت داده در ۴ ستون نمایشی گروه می‌شوند و
 * بک‌لاگ هم روی ستون اول می‌آید. گروه‌بندی فقط نمایشی است؛ مقدار status در دیتابیس
 * و workflow-helpers.ts تغییر نمی‌کند و StatusBadge روی هر کارت وضعیت دقیق را نشان می‌دهد.
 */
export const BOARD_COLUMNS = [
  {
    key: "ready",
    title: "آماده برای شروع",
    subtitle: "انجام‌نشده، بک‌لاگ و نیازمند اصلاح",
    statuses: ["BACKLOG", "NOT_STARTED", "CHANGES_REQUESTED"] as TaskStatusKey[],
  },
  {
    key: "doing",
    title: "در حال اجرا",
    subtitle: "وظایفی که اکنون روی آن‌ها کار می‌شود",
    statuses: ["IN_PROGRESS"] as TaskStatusKey[],
  },
  {
    key: "waiting",
    title: "در انتظار",
    subtitle: "بررسی، انتظار داده یا تأیید ناظر",
    statuses: ["IN_REVIEW", "WAITING_FOR_DATA", "AWAITING_SUPERVISOR_APPROVAL"] as TaskStatusKey[],
  },
  {
    key: "closed",
    title: "بسته‌شده",
    subtitle: "تمام‌شده و لغوشده",
    statuses: ["COMPLETED", "CANCELLED"] as TaskStatusKey[],
  },
] as const;

export type BoardColumnKey = (typeof BOARD_COLUMNS)[number]["key"];

/** BDR-169-39 §4: در ستون اول «نیازمند اصلاح» بالاتر از «انجام‌نشده» و آن بالاتر از «بک‌لاگ». */
export const READY_COLUMN_STATUS_ORDER: TaskStatusKey[] = [
  "CHANGES_REQUESTED",
  "NOT_STARTED",
  "BACKLOG",
];

/** BDR-169-39 §8: متن راهنمای بالای برد — شرطی بر اساس قابل جابه‌جایی بودن کارت‌ها. */
export const BOARD_HELPER = {
  movable: "کارت‌ها را بین ستون‌ها بکشید یا وضعیت را از منوی کارت تغییر دهید.",
  readOnly: "این برد فقط برای مشاهده است.",
} as const;

/** BDR-169-39 §5: عنوان منوی انتخاب وضعیت پس از رها کردن کارت در ستون چندوضعیتی. */
export const BOARD_DROP_MENU_TITLE = "به کدام وضعیت؟";

/** BDR-169-41 §9: جملهٔ یک‌بارمصرف و قابل بستن بالای برد/فهرست در حالت داخل پروژه. */
export const PROJECT_CARD_CONTEXT_NOTE =
  "چون داخل پروژه هستید، نام پروژه روی کارت‌ها تکرار نمی‌شود.";

/** BDR-169-45 §1: زیرعنوان یک‌جمله‌ای صفحه‌های اصلی — فقط از همین دیکشنری خوانده می‌شود. */
export const PAGE_SUBTITLES = {
  dashboard: "مهم‌ترین کارها و موعدهای شما در یک نگاه.",
  projects: "وضعیت و پیشرفت پروژه‌هایی که عضو آن‌ها هستید.",
  tasks: "کارهایی که به شما واگذار شده یا در تیم‌های شماست.",
  requests: "درخواست‌های در انتظار بررسی و گفت‌وگوهای باز.",
  calendar: "موعدها، نقاط عطف و رویدادهای همهٔ پروژه‌های شما به تقویم شمسی.",
  messages: "گفت‌وگوهای خصوصی دونفره.",
  reports: "گزارش‌های روزانه، هفتگی و تحلیل پروژه‌ها.",
  notifications: "تغییراتی که برای شما رخ داده است.",
  people: "اعضای سازمان، تیم‌های هر پروژه و دپارتمان‌ها — جدا از هم.",
} as const;

/**
 * برچسب و جملهٔ معنی چهار KPI داشبورد — متن ثابت.
 * طرح 12-10-26 §2: عدد «اقدام‌های من» فقط یک‌بار در KPI می‌آید (سربرگ: جمله، لینک پایین باکس: عدد).
 */
export const DASHBOARD_KPI = {
  pendingActions: { label: "اقدام‌های من", meaning: "مواردی که اکنون منتظر تصمیم یا پاسخ شما هستند." },
  myOpenTasks: { label: "وظایف باز من", meaning: "در انتظار انجام یا بررسی" },
  overdue: {
    label: "دیررس",
    hasItems: "نیازمند برنامه‌ریزی دوباره",
    clear: "هیچ وظیفه‌ای از موعد عقب نیست",
  },
  activeProjects: { label: "پروژه‌های فعال", meaning: "پروژه‌هایی که عضو آن‌ها هستید" },
} as const;

/** جملهٔ پویای سربرگ داشبورد بر اساس داده (طرح 12-10-26 §2: «N اقدام در انتظار شماست»). */
export const DASHBOARD_STATUS_MESSAGE = {
  hasPending: (count: string) => `${count} اقدام در انتظار شماست.`,
  onlyOverdue: (count: string) => `اقدامی منتظر شما نیست، ولی ${count} وظیفهٔ دیررس دارید.`,
  allClear: "همه‌چیز به‌روز است.",
} as const;

/** بخش «برنامهٔ پیش‌رو» داشبورد (طرح 12-10-26 §7): موعد، رویداد و نقطهٔ عطف. */
export const UPCOMING_SECTION = {
  title: "برنامهٔ پیش‌رو",
  subtitle: "مواعد، رویدادها و نقاط عطف نزدیک",
  empty: "در ۷ روز آینده موعدی ندارید.",
  calendarLink: "مشاهده در تقویم",
  /** سقف موارد نمایش در داشبورد */
  maxItems: 5,
  /** گروه‌های زمانی به ترتیب نمایش — فقط گروه‌های دارای داده رندر می‌شوند */
  groups: {
    overdue: "گذشته",
    today: "امروز",
    tomorrow: "فردا",
    thisWeek: "این هفته",
  },
  kinds: { TASK: "موعد", MILESTONE: "نقطهٔ عطف" },
} as const;

export const CALENDAR_KPI = {
  thisMonth: { label: "رویداد در این ماه", meaning: "همهٔ انواع رویداد در ماه شمسی جاری" },
  next7Days: { label: "موعد در ۷ روز آینده", meaning: "موعدهای هفتهٔ پیشِ رو" },
  // BDR-169-72 §2: همان تعریف KPI «دیررس» داشبورد — وظایف خودِ کاربر.
  overdue: {
    label: "موعد عقب‌افتاده",
    meaning: "موعد وظایف شما گذشته و هنوز بسته نشده‌اند",
  },
} as const;

/**
 * BDR-169-56: واژگان ثابت برای تفکیک دو موجودیت.
 *  - Team (دپارتمان سازمانی): ثابت و سراسری، یک دپارتمان برای هر فرد.
 *  - ProjectTeam (تیم پروژه): متفاوت در هر پروژه.
 * تغییر واژگان است، نه مدل داده — schema و منطق مجوز دست‌نخورده می‌مانند.
 */
export const TEAM_VOCAB = {
  department: "دپارتمان سازمانی",
  departmentShort: "دپارتمان",
  projectTeam: "تیم پروژه",
  myDepartment: "دپارتمان من",
  myProjectTeam: "تیم پروژهٔ من",
  hint: "دپارتمان = جایگاه ثابت فرد در سازمان. تیم پروژه = گروه‌بندی کاری همین پروژه.",
  projectTeamHelper:
    "تیم پروژه مخصوص همین پروژه است و دپارتمان سازمانی فرد را تغییر نمی‌دهد.",
} as const;

/** BDR-169-43 §5: حالت خالی فهرست پروژه‌ها برای مدیر سامانهٔ غیرعضو. */
export const PROJECTS_EMPTY_MEMBER = "هنوز عضو پروژه‌ای نیستید.";

// BDR-169-34 §6: اولویت با آیکون خط سیگنال + برچسب متنی؛ فقط «فوری» قرمز است.
export const TASK_PRIORITY = {
  NORMAL: { label: "عادی", color: "text-muted-foreground", icon: "SignalLow" },
  IMPORTANT: { label: "بالا", color: "text-feedback-warning font-medium", icon: "SignalMedium" },
  URGENT: {
    label: "فوری",
    color: "bg-status-changes-bg text-feedback-error border-status-changes-border font-semibold",
    icon: "SignalHigh",
  },
} as const;

export type TaskPriorityKey = keyof typeof TASK_PRIORITY;

export const TASK_ESTIMATE_SIZE = {
  SMALL: { label: "کوچک" },
  MEDIUM: { label: "متوسط" },
  LARGE: { label: "بزرگ" },
} as const;

export const CONVERSATION_TYPE = {
  QUESTION: { label: "سؤال" },
  NEED_OPINION: { label: "توضیح یا نیاز به نظر" },
  NEED_APPROVAL: { label: "نیازمند تأیید ناظر / مدیر" },
} as const;

export const FORM_SAVE_STATUS = {
  IDLE: "آماده",
  DIRTY: "تغییرات ذخیره‌نشده",
  SAVING: "در حال ذخیره",
  SAVED: "ذخیره شد",
  ERROR: "ذخیره نشد؛ تلاش مجدد",
} as const;

export const CONVERSATION_STATUS = {
  OPEN: { label: "باز", color: "bg-slate-100 text-slate-700" },
  WAITING_CLIENT: { label: "منتظر بررسی و پاسخ ناظر", color: "bg-amber-50 text-amber-700" },
  ANSWERED: { label: "پاسخ داده شد", color: "bg-emerald-50 text-emerald-700" },
  CLOSED: { label: "بسته‌شده", color: "bg-slate-100 text-slate-500" },
} as const;

export const REQUEST_TYPE = {
  BUG: { label: "گزارش مشکل (باگ)", short: "باگ", color: "bg-rose-50 text-rose-700 border-rose-200" },
  FEATURE: { label: "قابلیت جدید", short: "قابلیت جدید", color: "bg-brand-soft text-brand-primary border-brand-primary/20" },
  CHANGE: { label: "تغییر در بخش فعلی", short: "تغییر", color: "bg-amber-50 text-amber-800 border-amber-200" },
  QUESTION: { label: "سؤال یا راهنمایی", short: "سؤال", color: "bg-sky-50 text-sky-700 border-sky-200" },
  OTHER: { label: "مورد دیگر", short: "سایر", color: "bg-slate-100 text-slate-700 border-slate-200" },
} as const;

export type RequestTypeKey = keyof typeof REQUEST_TYPE;

export const IDEA_STATUS = {
  NEW: { label: "جدید", color: "bg-slate-100 text-slate-700 border-slate-200" },
  REVIEWING: { label: "در حال بررسی", color: "bg-brand-soft text-brand-primary border-brand-primary/20" },
  NEEDS_INFO: { label: "نیازمند اطلاعات بیشتر", color: "bg-amber-50 text-amber-800 border-amber-200" },
  ACCEPTED: { label: "پذیرفته‌شده", color: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  DEFERRED: { label: "برای آینده نگهداری شد", color: "bg-slate-100 text-slate-600 border-slate-200" },
  REJECTED: { label: "ردشده", color: "bg-rose-50 text-rose-600 border-rose-200" },
  CONVERTED: { label: "تبدیل‌شده به وظیفه", color: "bg-violet-50 text-violet-700 border-violet-200" },
} as const;

export type IdeaStatusKey = keyof typeof IDEA_STATUS;

export const MILESTONE_STATUS = {
  PLANNED: { label: "برنامه‌ریزی‌شده", color: "bg-slate-100 text-slate-700 border-slate-200" },
  IN_PROGRESS: { label: "در حال انجام", color: "bg-brand-soft text-brand-primary border-brand-primary/20" },
  COMPLETED: { label: "تکمیل‌شده", color: "bg-emerald-50 text-emerald-700 border-emerald-200" },
} as const;

export const DOCUMENT_CATEGORIES = {
  PRD: {
    key: "PRD",
    label: "نیازمندی‌های محصول (PRD)",
    short: "نیازمندی‌ها (PRD)",
    summary: "هدف، کاربران، قابلیت‌ها و معیارهای پذیرش محصول",
  },
  TECHNICAL: {
    key: "TECHNICAL",
    label: "مستندات فنی",
    short: "مستندات فنی",
    summary: "معماری، پایگاه داده، API و جزئیات پیاده‌سازی فنی",
  },
  PRODUCT: {
    key: "PRODUCT",
    label: "مستندات محصول",
    short: "مستندات محصول",
    summary: "مسیرهای کاربر، راهنماهای محصول و نقشه‌های کاربردی",
  },
} as const;

export type DocumentCategoryKey = keyof typeof DOCUMENT_CATEGORIES;

export const DOCUMENT_TYPE = {
  PRD: {
    label: "نیازمندی‌های محصول (PRD) — هدف، کاربران و قابلیت‌ها",
    short: "نیازمندی‌های محصول (PRD)",
    summary: "هدف، کاربران، قابلیت‌ها و نیازمندی‌های اصلی محصول",
  },
  TECHNICAL: {
    label: "مستندات فنی — معماری، ساختار کد و تنظیمات",
    short: "مستندات فنی",
    summary: "معماری، پوشه‌ها، اجزای فنی و قراردادهای سامانه",
  },
  PRODUCT: {
    label: "مستندات محصول — نقشه مسیر و جزئیات محصول",
    short: "مستندات محصول",
    summary: "بخش‌ها، صفحه‌ها و مسیرهای اصلی محصول",
  },
  BLUEPRINT: {
    label: "مستندات محصول — نقشه محصول",
    short: "مستندات محصول",
    summary: "بخش‌ها، صفحه‌ها و مسیرهای اصلی محصول",
  },
  CODE_STRUCTURE: {
    label: "مستندات فنی — ساختار فنی برنامه",
    short: "مستندات فنی",
    summary: "تکنولوژی‌ها، پوشه‌ها و اجزای اصلی برنامه",
  },
} as const;

export const DOCUMENT_STATUS = {
  CURRENT: { label: "نسخه جاری", color: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  ARCHIVED: { label: "آرشیوشده", color: "bg-slate-100 text-slate-600 border-slate-200" },
} as const;

export const RELEASE_STATUS = {
  DRAFT: { label: "برنامه‌ریزی‌شده", color: "bg-slate-100 text-slate-700 border-slate-200" },
  READY: { label: "آماده انتشار", color: "bg-sky-50 text-sky-700 border-sky-200" },
  PUBLISHED: { label: "منتشرشده", color: "bg-emerald-50 text-emerald-700 border-emerald-200" },
} as const;

export const GIT_STATUS = {
  NOT_CONNECTED: { label: "متصل نیست", color: "bg-slate-100 text-slate-600" },
  CONNECTED: { label: "متصل", color: "bg-emerald-50 text-emerald-700" },
  ERROR: { label: "خطا در اتصال", color: "bg-rose-50 text-rose-600" },
} as const;

export const MEMBER_ROLE = {
  OWNER: { label: "مدیر پروژه" },
  CLIENT: { label: "ناظر" },
} as const;

export const PROJECT_COLORS = [
  "#53046c",
  "#b45309",
  "#be185d",
  "#6d28d9",
  "#15803d",
  "#b91c1c",
  "#475569",
] as const;

export const AUTOMATION_RULE_DEFINITIONS = [
  {
    key: "DUE_SOON_24H",
    title: "یادآور ۲۴ ساعت مانده به سررسید وظیفه",
    description: "وقتی وظیفه‌ای تا ۲۴ ساعت آینده موعد دارد و هنوز تمام نشده، یادآور در اعلان‌های مسئول انجام ثبت می‌شود.",
  },
  {
    key: "TASK_OVERDUE",
    title: "هشدار عقب‌افتادگی وظیفه",
    description: "هنگامی که موعد یک وظیفهٔ باز می‌گذرد، اعلان هشدار عقب‌افتادگی برای اعضای پروژه ارسال می‌شود.",
  },
  {
    key: "NEW_CLIENT_REQUEST",
    title: "اعلان درخواست جدید در پروژه",
    description: "بلافاصله پس از ثبت درخواست جدید در مرکز درخواست‌ها، اعلان به تیم اجرایی ارسال شود.",
  },
  {
    key: "CLIENT_REPLIED",
    title: "اعلان پاسخ مدیران و ناظران",
    description: "وقتی مدیر یا ناظر در گفت‌وگو یا درخواست تکمیل اطلاعات پاسخ می‌دهد، اعلان به مسئول پروژه ارسال شود.",
  },
  {
    key: "TASK_COMPLETED",
    title: "ثبت رویداد تکمیل وظیفه",
    description: "هنگام تکمیل هر وظیفه، رویداد در خط زمانی ثبت و پیشرفت پروژه به‌روزرسانی شود.",
  },
  {
    key: "MILESTONE_NEAR",
    title: "یادآور نزدیک شدن به نقطه عطف",
    description: "وقتی تا تاریخ هدف یک نقطه عطف ۳ روز یا کمتر باقی مانده و هنوز باز است، یادآور ارسال شود.",
  },
  {
    key: "WEEKLY_UPDATE_REMINDER",
    title: "یادآور ثبت گزارش هفتگی",
    description: "اگر بیش از ۷ روز از آخرین گزارش هفتگی منتشرشده گذشته باشد، به مدیر یا مجری یادآوری شود.",
  },
] as const;

export type AutomationRuleKey = (typeof AUTOMATION_RULE_DEFINITIONS)[number]["key"];

export type TaskTemplatePreset = {
  id: string;
  label: string;
  type: TaskTypeKey;
  priority: TaskPriorityKey;
  titlePrefix: string;
  description: string;
  checklist: string[];
};

export const TASK_TEMPLATES: TaskTemplatePreset[] = [
  {
    id: "BUG_FIX",
    label: "اصلاح باگ",
    type: "BUG",
    priority: "IMPORTANT",
    titlePrefix: "اصلاح مشکل: ",
    description: "مشکل گزارش‌شده:\nمراحل بازتولید:\nنتیجه مورد انتظار:",
    checklist: [
      "بازتولید مشکل در محیط لوکال یا پیش‌نمایش",
      "بررسی ریشه خطا و اصلاح کد مرتبط",
      "تست عدم بازگشت خطا در دسکتاپ و موبایل",
    ],
  },
  {
    id: "NEW_FEATURE",
    label: "توسعه قابلیت جدید",
    type: "FEATURE",
    priority: "NORMAL",
    titlePrefix: "پیاده‌سازی قابلیت ",
    description: "هدف قابلیت:\nرفتار مورد انتظار کاربر:\nنکات فنی یا طراحی:",
    checklist: [
      "طراحی مدل داده و اکشن‌های سمت سرور",
      "پیاده‌سازی رابط کاربری راست‌به‌چپ و واکنش‌گرا",
      "بررسی دسترسی نقش‌های پروژه و ناظران",
      "تست جریان کامل از شروع تا ذخیره",
    ],
  },
  {
    id: "UI_REVIEW",
    label: "بازبینی رابط کاربری",
    type: "TASK",
    priority: "NORMAL",
    titlePrefix: "بازبینی طراحی ",
    description: "بخش‌های مورد بررسی (تایپوگرافی، فاصله‌گذاری، موبایل و RTL):",
    checklist: [
      "بررسی تراز راست‌به‌چپ و خوانایی متن‌ها",
      "تست نمایش در عرض ۳۹۰px موبایل و ۱۴۴۰px دسکتاپ",
      "بررسی پیام‌های خطا و وضعیت خالی",
    ],
  },
  {
    id: "RELEASE_PREP",
    label: "آماده‌سازی Release",
    type: "TASK",
    priority: "IMPORTANT",
    titlePrefix: "آماده‌سازی نسخه ",
    description: "چک‌لیست نهایی پیش از انتشار نسخه برای مدیران و ناظران:",
    checklist: [
      "بررسی تکمیل همه وظایف متصل به نسخه هدف",
      "اجرای lint و تست‌های واحد پروژه",
      "نوشتن خلاصه غیرفنی تغییرات برای گزارش پروژه",
    ],
  },
  {
    id: "QA_DELIVERY",
    label: "تست و تحویل",
    type: "TASK",
    priority: "NORMAL",
    titlePrefix: "تست نهایی و تحویل ",
    description: "موارد تست نهایی پیش از اعلام به مدیر محصول و ناظر:",
    checklist: [
      "تست کامل مسیر کاربر اصلی بدون خطا",
      "بررسی صحت داده‌ها پس از Refresh صفحه",
      "ارسال گزارش یا درخواست تأیید برای بازبینی",
    ],
  },
];

// محاسبه درصد پیشرفت: انجام‌شده ÷ وظایف فعال (لغوشده، Epic و Subtask حذف می‌شوند)
export function calcProgress(counts: { done: number; active: number }) {
  if (counts.active === 0) return null;
  return Math.round((counts.done / counts.active) * 100);
}

// ---------------------------------------------------------------------------
// BDR-169-37: واژگان پنل کارفرما — ذی‌نفع بدون مواجهه با اصطلاحات فنی
// ---------------------------------------------------------------------------

/** نگاشت «وضعیت پروژه + مرحله» به زبان سادهٔ کارفرما */
export const CLIENT_PROJECT_VIEW: Record<string, string> = {
  "ACTIVE|DEVELOPMENT": "در حال ساخت",
  "ACTIVE|DESIGN": "در حال طراحی",
  "ACTIVE|ANALYSIS": "در حال بررسی نیازها",
  "ACTIVE|TESTING": "در حال آزمون",
  "ACTIVE|REVIEW": "در حال آزمون",
  "ACTIVE|DEPLOYMENT": "در حال ساخت",
  "ACTIVE|SUPPORT": "تحویل‌شده و در حال پشتیبانی",
  "ACTIVE|PLANNING": "در حال بررسی نیازها",
  OPERATING: "تحویل‌شده و در حال پشتیبانی",
  COMPLETED: "تحویل‌شده",
  PAUSED: "موقتاً متوقف",
};

/** برچسب سادهٔ وضعیت پروژه برای کارفرما (بدون مرحله) */
export const CLIENT_PROJECT_STATUS_VIEW: Record<string, string> = {
  ACTIVE: "در جریان",
  OPERATING: "تحویل‌شده و در حال پشتیبانی",
  COMPLETED: "تحویل‌شده",
  PAUSED: "موقتاً متوقف",
  ARCHIVED: "بایگانی‌شده",
  PLANNING: "در جریان",
};

/** وضعیت درخواست از دید کارفرما — شناسهٔ داخلی وظیفه هرگز نشان داده نمی‌شود */
export const CLIENT_REQUEST_STATUS_VIEW: Record<string, string> = {
  NEW: "دریافت شد",
  REVIEWING: "در حال بررسی",
  NEEDS_INFO: "در حال بررسی",
  CONVERTED: "در برنامهٔ کار قرار گرفت",
  ACCEPTED: "در برنامهٔ کار قرار گرفت",
  DEFERRED: "در حال بررسی",
  REJECTED: "انجام نمی‌شود",
};

/** ناوبری سادهٔ پوستهٔ کارفرما — فقط سه مقصد */
export const CLIENT_NAV_ITEMS = [
  { href: "/client", label: "پروژه‌های من" },
  { href: "/client/messages", label: "پیام‌ها" },
  { href: "/client/account", label: "حساب من" },
] as const;

// ---------------------------------------------------------------------------
// BDR-169-22: واژگان مشترک پنل مدیر سامانه — یکدست‌سازی (v1.6.9)
// این بلوک فقط الحاق شده است؛ هیچ خط قبلی تغییر یا حذف نشده است.
// ---------------------------------------------------------------------------

/** برچسب ستون‌های جدول تاریخچهٔ مدیریتی/امنیتی (BDR-169-22 §6) */
export const ADMIN_AUDIT_COLUMN_LABELS = {
  time: "زمان",
  actor: "انجام‌دهنده",
  type: "نوع",
  subject: "موضوع",
  ip: "IP",
  detail: "توضیح",
} as const;

/** برچسب فارسی «موضوع» رویدادهای مدیریتی بر اساس targetType (BDR-169-22 §6) */
export const ADMIN_AUDIT_TARGET_LABELS: Record<string, string> = {
  user: "کاربر",
  project: "پروژه",
  passwordResetRequest: "درخواست بازیابی رمز",
  settings: "تنظیمات",
  database: "پایگاه داده",
  audit: "گزارش مدیریتی",
};

/** پیام‌های ثابت پنل مدیر سامانه (BDR-169-22 §1، §2، §4، §5) */
export const ADMIN_MESSAGES = {
  lastActiveAdminReason: "سامانه باید حداقل یک مدیر فعال داشته باشد.",
  suspendConsequence: "همهٔ نشست‌های فعال این کاربر باطل می‌شود و ورود او رد می‌شود.",
  tempPasswordWarning: "این رمز دوباره نمایش داده نمی‌شود. آن را از مسیری امن به کاربر برسانید.",
  projectBoundaryNotice: "مدیر سامانه بدون عضویت در پروژه به محتوای آن دسترسی ندارد.",
  rejectReasonRequired: "دلیل رد درخواست الزامی است.",
  storageTemporary: "ذخیره‌سازی موقت",
  storageStable: "پایدار",
} as const;

/** برچسب وضعیت ذخیره‌سازی پایگاه داده برای کارت وضعیت سامانه (BDR-169-22 §8) */
export const ADMIN_STORAGE_KIND_LABELS = {
  stable: ADMIN_MESSAGES.storageStable,
  temporary: ADMIN_MESSAGES.storageTemporary,
} as const;

// ---------------------------------------------------------------------------
// BDR-169-37 (v1.6.9): برچسب‌های تکمیلی پنل کارفرما — الحاق در پایان پرونده؛
// هیچ خط قبلی تغییر یا حذف نشده است.
// ---------------------------------------------------------------------------

/** وضعیت گفت‌وگو از دید کارفرما — بدون واژگان داخلی */
export const CLIENT_CONVERSATION_STATUS_VIEW: Record<string, string> = {
  OPEN: "در انتظار پاسخ مدیر پروژه",
  WAITING_CLIENT: "منتظر پاسخ شما",
  ANSWERED: "پاسخ داده شد",
  CLOSED: "بسته شد",
};

/** وضعیت نقطه عطف از دید کارفرما — سه حالت انجام‌شده / در جریان / در پیش‌روی */
export const CLIENT_MILESTONE_VIEW: Record<string, string> = {
  COMPLETED: "انجام شد",
  IN_PROGRESS: "در جریان",
  PLANNED: "در پیش‌روی",
};

/** برچسب فارسی انواع رویدادهای مدیریتی و امنیتی (v1.6.9.7) */
export const AUDIT_TYPE_LABELS: Record<string, string> = {
  USER_CREATED: "ایجاد حساب کاربری",
  USER_ACTIVATED: "فعال‌سازی حساب کاربری",
  USER_SUSPENDED: "تعلیق حساب کاربری",
  USER_DISABLED: "غیرفعال‌سازی حساب کاربری",
  USER_PROMOTED_ADMIN: "ارتقا به مدیر سامانه",
  USER_DEMOTED_MEMBER: "لغو نقش مدیر سامانه",
  SESSIONS_INVALIDATED: "پایان اجباری نشست‌های فعال",
  PASSWORD_RESET_REQUESTED: "ثبت درخواست بازیابی رمز",
  PASSWORD_RESET_LINK_ISSUED: "صدور لینک یک‌بارمصرف بازیابی",
  PASSWORD_RESET_REQUEST_CLOSED: "بستن / رد درخواست بازیابی",
  PASSWORD_RESET_STALE_CLOSED: "بستن درخواست‌های قدیمی بازیابی",
  PASSWORD_RESET_SUCCEEDED: "تغییر موفق رمز از طریق بازیابی",
  PASSWORD_RESET_FAILED: "تلاش ناموفق بازیابی رمز",
  PASSWORD_CHANGE_SUCCEEDED: "تغییر رمز عبور توسط کاربر",
  PASSWORD_CHANGE_FAILED: "تلاش ناموفق تغییر رمز عبور",
  PASSWORD_CHANGED_FIRST_LOGIN: "تغییر اجباری رمز در اولین ورود",
  LOGIN_FAILED: "تلاش ناموفق برای ورود",
  LOGIN_RATE_LIMITED: "محدودسازی موقت ورود (تلاش زیاد)",
  SENSITIVE_FILE_DOWNLOADED: "دانلود فایل پیوست پروژه",
  ROLE_PROMOTED_ADMIN: "ارتقای نقش به مدیر سامانه",
  ROLE_DEMOTED_MEMBER: "کاهش نقش از مدیر سامانه",
  ACCOUNT_ACTIVATED: "فعال‌سازی حساب کاربری",
  ACCOUNT_SUSPENDED: "تعلیق حساب کاربری",
  ACCOUNT_DISABLED: "غیرفعال‌سازی حساب کاربری",
  PROJECT_ROLE_CHANGED: "تغییر نقش عضو در پروژه",
  PROJECT_MEMBER_REMOVED: "حذف عضو از پروژه",
  SETTINGS_UPDATED: "ویرایش تنظیمات سامانه",
  PROJECT_ARCHIVED: "بایگانی پروژه",
  PROJECT_RESTORED: "بازگردانی پروژه از بایگانی",
  AUDIT_CSV_EXPORTED: "خروجی CSV گزارش مدیریتی",
};

