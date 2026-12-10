export type NotificationPrefs = {
  taskDueSoon: boolean;
  taskOverdue: boolean;
  clientRequests: boolean;
  clientReplies: boolean;
  taskWaitingClient: boolean;
  milestoneNear: boolean;
  weeklyReminder: boolean;
  updatesAndReleases: boolean;
  /** BDR-169-23: کلیدهای دسته‌ای — «مربوط به من» قابل خاموش‌کردن نیست */
  projectEvents: boolean;
  systemEvents: boolean;
};

export const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = {
  taskDueSoon: true,
  taskOverdue: true,
  clientRequests: true,
  clientReplies: true,
  taskWaitingClient: true,
  milestoneNear: true,
  weeklyReminder: true,
  updatesAndReleases: true,
  projectEvents: true,
  systemEvents: true,
};

export type NotificationPrefItem = {
  key: keyof NotificationPrefs;
  label: string;
  description: string;
  roles: ("DEVELOPER" | "CLIENT")[];
};

export const NOTIFICATION_PREF_ITEMS: NotificationPrefItem[] = [
  {
    key: "taskDueSoon",
    label: "یادآور ۲۴ ساعت مانده به سررسید وظایف",
    description: "هنگام نزدیک شدن به موعد انجام وظایف باز به شما اطلاع داده شود.",
    roles: ["DEVELOPER"],
  },
  {
    key: "taskOverdue",
    label: "هشدار وظایف عقب‌افتاده",
    description: "اگر موعد کاری بگذرد و هنوز تکمیل نشده باشد اعلان ثبت شود.",
    roles: ["DEVELOPER"],
  },
  {
    key: "clientRequests",
    label: "درخواست‌های جدید در پروژه",
    description: "با ثبت باگ، قابلیت یا پیشنهاد جدید در مرکز درخواست‌ها اعلان دریافت کنید.",
    roles: ["DEVELOPER"],
  },
  {
    key: "clientReplies",
    label: "پاسخ‌ها، تصمیم‌ها و گفت‌وگوها",
    description: "وقتی همکار یا ناظر در گفت‌وگوها پیام بگذارد یا تأیید ثبت کند اعلان دریافت کنید.",
    roles: ["DEVELOPER", "CLIENT"],
  },
  {
    key: "taskWaitingClient",
    label: "وظایف و موارد منتظر بررسی ناظر",
    description: "وقتی کاری منتظر بررسی یا پاسخ ناظر یا مدیر محصول باشد اعلان ارسال شود.",
    roles: ["CLIENT", "DEVELOPER"],
  },
  {
    key: "milestoneNear",
    label: "یادآور نقاط عطف نزدیک",
    description: "وقتی تا موعد یک نقطه عطف ۳ روز یا کمتر مانده است یادآوری دریافت کنید.",
    roles: ["DEVELOPER"],
  },
  {
    key: "weeklyReminder",
    label: "یادآور ثبت گزارش هفتگی",
    description: "اگر بیش از ۷ روز از آخرین گزارش هفتگی گذشته باشد یادآوری ارسال شود.",
    roles: ["DEVELOPER"],
  },
  {
    key: "updatesAndReleases",
    label: "انتشار گزارش هفتگی، اسناد و نسخه‌ها",
    description: "هنگام انتشار گزارش پیشرفت، نسخه جدید یا سند در نمای نظارت اعلان ثبت شود.",
    roles: ["CLIENT"],
  },
];

export function parseNotificationPrefs(raw: string | null | undefined): NotificationPrefs {
  if (!raw) return { ...DEFAULT_NOTIFICATION_PREFS };
  try {
    const obj = JSON.parse(raw) as Partial<Record<keyof NotificationPrefs, unknown>>;
    return {
      taskDueSoon:
        typeof obj.taskDueSoon === "boolean"
          ? obj.taskDueSoon
          : DEFAULT_NOTIFICATION_PREFS.taskDueSoon,
      taskOverdue:
        typeof obj.taskOverdue === "boolean"
          ? obj.taskOverdue
          : DEFAULT_NOTIFICATION_PREFS.taskOverdue,
      clientRequests:
        typeof obj.clientRequests === "boolean"
          ? obj.clientRequests
          : DEFAULT_NOTIFICATION_PREFS.clientRequests,
      clientReplies:
        typeof obj.clientReplies === "boolean"
          ? obj.clientReplies
          : DEFAULT_NOTIFICATION_PREFS.clientReplies,
      taskWaitingClient:
        typeof obj.taskWaitingClient === "boolean"
          ? obj.taskWaitingClient
          : DEFAULT_NOTIFICATION_PREFS.taskWaitingClient,
      milestoneNear:
        typeof obj.milestoneNear === "boolean"
          ? obj.milestoneNear
          : DEFAULT_NOTIFICATION_PREFS.milestoneNear,
      weeklyReminder:
        typeof obj.weeklyReminder === "boolean"
          ? obj.weeklyReminder
          : DEFAULT_NOTIFICATION_PREFS.weeklyReminder,
      updatesAndReleases:
        typeof obj.updatesAndReleases === "boolean"
          ? obj.updatesAndReleases
          : DEFAULT_NOTIFICATION_PREFS.updatesAndReleases,
      projectEvents:
        typeof obj.projectEvents === "boolean"
          ? obj.projectEvents
          : DEFAULT_NOTIFICATION_PREFS.projectEvents,
      systemEvents:
        typeof obj.systemEvents === "boolean"
          ? obj.systemEvents
          : DEFAULT_NOTIFICATION_PREFS.systemEvents,
    };
  } catch {
    return { ...DEFAULT_NOTIFICATION_PREFS };
  }
}

export function shouldNotifyForType(prefs: NotificationPrefs, notificationType: string): boolean {
  // BDR-169-23: دستهٔ «مربوط به من» همیشه اعلان می‌شود؛ دو دستهٔ دیگر با کلید خود خاموش می‌شوند.
  const category = notificationCategory(notificationType);
  if (category === "projects" && !prefs.projectEvents) return false;
  if (category === "system" && !prefs.systemEvents) return false;
  switch (notificationType) {
    case "DUE_SOON_24H":
      return prefs.taskDueSoon;
    case "TASK_OVERDUE":
      return prefs.taskOverdue;
    case "IDEA_CREATED":
      return prefs.clientRequests;
    case "CLIENT_REPLIED":
    case "MESSAGE_SENT":
    case "CONVERSATION_CREATED":
    case "APPROVAL_REQUESTED":
    case "APPROVAL_DECIDED":
    case "IDEA_UPDATED":
      return prefs.clientReplies;
    case "TASK_WAITING":
      return prefs.taskWaitingClient;
    case "MILESTONE_NEAR":
      return prefs.milestoneNear;
    case "WEEKLY_UPDATE_REMINDER":
      return prefs.weeklyReminder;
    case "UPDATE_PUBLISHED":
    case "LOG_PUBLISHED":
    case "DOC_PUBLISHED":
    case "RELEASE_PUBLISHED":
      return prefs.updatesAndReleases;
    default:
      return true;
  }
}

export const NOTIFICATION_TYPE_LABELS: Record<string, string> = {
  DUE_SOON_24H: "نزدیک به سررسید",
  TASK_OVERDUE: "وظیفه عقب‌افتاده",
  IDEA_CREATED: "درخواست جدید",
  IDEA_UPDATED: "به‌روزرسانی درخواست",
  CLIENT_REPLIED: "پاسخ ناظر",
  MESSAGE_SENT: "پیام جدید",
  CONVERSATION_CREATED: "گفت‌وگوی جدید",
  APPROVAL_REQUESTED: "درخواست تأیید",
  APPROVAL_DECIDED: "ثبت تصمیم",
  TASK_WAITING: "منتظر بررسی ناظر",
  MILESTONE_NEAR: "نقطه عطف نزدیک",
  WEEKLY_UPDATE_REMINDER: "یادآور گزارش هفتگی",
  UPDATE_PUBLISHED: "گزارش هفتگی",
  LOG_PUBLISHED: "گزارش روزانه",
  DOC_PUBLISHED: "انتشار سند",
  RELEASE_PUBLISHED: "انتشار نسخه",
  INVITE_ACCEPTED: "پذیرش دعوت",
  GIT_SYNC_ERROR: "خطای همگام‌سازی کد",
  PROJECT_CHAT: "پیام گروهی قدیمی",
};

// ---------------------------------------------------------------------------
// BDR-169-23: دسته‌بندی اعلان‌ها — «مربوط به من»، «پروژه‌های من»، «سامانه»
// ---------------------------------------------------------------------------

export type NotificationCategory = "mine" | "projects" | "system";

/** اعلان‌هایی که مستقیماً به خود کاربر مربوط‌اند (منشن، واگذاری، اصلاح کار او، پاسخ به درخواست او) */
const MINE_TYPES = new Set([
  "MENTIONED",
  "TASK_ASSIGNED",
  "TASK_SUBMITTED_FOR_REVIEW",
  "TASK_REVIEW_DECIDED",
  "TASK_REVISED_BY_OBSERVER",
  "TASK_CHECKLIST_REVISED_BY_OBSERVER",
  "TASK_COMMENT",
  "TASK_WAITING",
  "APPROVAL_REQUESTED",
  "APPROVAL_DECIDED",
  "CLIENT_REPLIED",
  "IDEA_UPDATED",
  "IDEA_CONVERTED",
  "IDEA_EDITED",
  "DUE_SOON_24H",
  "TASK_OVERDUE",
  "DM_RECEIVED",
]);

/** رویدادهای سامانه‌ای: تغییر نقش، عضویت و امنیت حساب */
const SYSTEM_TYPES = new Set([
  "ROLE_CHANGED",
  "MEMBER_ADDED",
  "MEMBER_JOINED",
  "MEMBER_REMOVED",
  "MEMBER_RESTORED",
  "MEMBER_ROLE_CHANGED",
  "MEMBER_TEAM_CHANGED",
  "ADDED_TO_PROJECT",
  "REMOVED_FROM_PROJECT",
  "INVITATION_SENT",
  "INVITE_ACCEPT_FAILED",
  "INVITE_ACCEPT_SUCCEEDED",
  "ACCOUNT_ACTIVATED",
  "PASSWORD_CHANGED_FIRST_LOGIN",
  "PASSWORD_CHANGE_FAILED",
  "PASSWORD_CHANGE_SUCCEEDED",
  "PASSWORD_RESET_FAILED",
  "PASSWORD_RESET_LINK_ISSUED",
  "PASSWORD_RESET_REQUESTED",
  "PASSWORD_RESET_SUCCEEDED",
]);

export function notificationCategory(type: string): NotificationCategory {
  if (MINE_TYPES.has(type)) return "mine";
  if (SYSTEM_TYPES.has(type)) return "system";
  return "projects";
}

/** فهرست نوع‌های دستهٔ «مربوط به من» برای شمارندهٔ زنگ */
export const MINE_NOTIFICATION_TYPES: string[] = Array.from(MINE_TYPES);
