/**
 * Seed دادهٔ نمونهٔ نسخهٔ ۱.۶ — افزایشی و Idempotent.
 * اجرا: DEMO_SEED_PASSWORD=... npx tsx scripts/seed-v16-demo.ts
 *
 * قواعد:
 *  - دادهٔ واقعی موجود حذف یا بازنویسی نمی‌شود.
 *  - فقط حساب‌های دموی موجود (dev@example.com / client@example.com) به هویت بلوپرینت به‌روزرسانی می‌شوند.
 *  - رمز دمو از محیط خوانده می‌شود و در Repository ذخیره نمی‌شود.
 */
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const db = new PrismaClient();

const DEMO_PASSWORD = process.env.DEMO_SEED_PASSWORD || "";
const DAY = 24 * 60 * 60 * 1000;
const now = new Date();
const daysFromNow = (n: number) => new Date(now.getTime() + n * DAY);

type UserSpec = {
  key: string;
  email: string;
  name: string;
  username: string;
  jobTitle: string;
  team: string;
  globalRole: "MEMBER" | "SITE_ADMIN";
  status?: "ACTIVE" | "SUSPENDED";
  existingEmail?: string;
};

const USERS: UserSpec[] = [
  { key: "mehdi", email: "dev@example.com", name: "مهدی کاظمی", username: "mehdi", jobTitle: "مدیر فنی", team: "تیم فنی", globalRole: "SITE_ADMIN" },
  { key: "sara", email: "client@example.com", name: "سارا احمدی", username: "sara", jobTitle: "مدیر مارکتینگ", team: "بازاریابی و فروش", globalRole: "MEMBER" },
  { key: "reza", email: "reza@bidar.local", name: "رضا نوری", username: "reza", jobTitle: "توسعه‌دهنده", team: "تیم فنی", globalRole: "MEMBER" },
  { key: "neda", email: "neda@bidar.local", name: "ندا صالحی", username: "neda", jobTitle: "طراح گرافیست", team: "محصول و طراحی", globalRole: "MEMBER" },
  { key: "ali", email: "ali@bidar.local", name: "علی رضایی", username: "ali", jobTitle: "مدیر محصول", team: "محصول و طراحی", globalRole: "MEMBER" },
  { key: "maryam", email: "maryam@bidar.local", name: "مریم حسینی", username: "maryam", jobTitle: "مدیرعامل", team: "مدیریت", globalRole: "MEMBER" },
  { key: "kaveh", email: "kaveh@bidar.local", name: "کاوه فرهادی", username: "kaveh", jobTitle: "کارشناس مارکتینگ", team: "بازاریابی و فروش", globalRole: "MEMBER" },
  { key: "elham", email: "elham@bidar.local", name: "الهام رستمی", username: "elham", jobTitle: "کارشناس محصول", team: "محصول و طراحی", globalRole: "MEMBER" },
  { key: "pouya", email: "pouya@bidar.local", name: "پویا مرادی", username: "pouya", jobTitle: "کارشناس تضمین کیفیت", team: "تیم فنی", globalRole: "MEMBER" },
  { key: "negar", email: "negar@bidar.local", name: "نگار شریفی", username: "negar", jobTitle: "مدیر فناوری اطلاعات", team: "تیم فنی", globalRole: "SITE_ADMIN" },
  { key: "amir", email: "amir@bidar.local", name: "امیر داوودی", username: "amir", jobTitle: "توسعه‌دهندهٔ سابق", team: "تیم فنی", globalRole: "MEMBER", status: "SUSPENDED" },
];

const TEAMS = ["تیم فنی", "بازاریابی و فروش", "محصول و طراحی", "مدیریت"];

type MemberSpec = { user: string; role: "PROJECT_MANAGER" | "OBSERVER" | "EXECUTOR" };

type ProjectSpec = {
  code: string;
  name: string;
  description: string;
  goal: string;
  status: "PLANNING" | "ACTIVE" | "OPERATING" | "PAUSED" | "COMPLETED" | "ARCHIVED";
  phase: "ANALYSIS" | "DESIGN" | "DEVELOPMENT" | "TESTING" | "REVIEW" | "DEPLOYMENT" | "SUPPORT";
  color: string;
  pm: string;
  members: MemberSpec[];
  suspensionReason?: string;
};

const PROJECTS: ProjectSpec[] = [
  {
    code: "BDR-1001",
    name: "فروشگاه آنلاین",
    description: "پلتفرم فروش آنلاین محصولات شرکت با سبد خرید، پرداخت و پنل مدیریت.",
    goal: "راه‌اندازی فروشگاه آنلاین تا پایان فصل",
    status: "ACTIVE",
    phase: "DEVELOPMENT",
    color: "#0f766e",
    pm: "mehdi",
    members: [
      { user: "mehdi", role: "PROJECT_MANAGER" },
      { user: "sara", role: "OBSERVER" },
      { user: "maryam", role: "OBSERVER" },
      { user: "reza", role: "EXECUTOR" },
      { user: "neda", role: "EXECUTOR" },
      { user: "pouya", role: "EXECUTOR" },
      { user: "ali", role: "EXECUTOR" },
    ],
  },
  {
    code: "BDR-1002",
    name: "اپلیکیشن موبایل مشتریان",
    description: "اپلیکیشن مشتریان برای مشاهده سفارش و پیگیری خرید.",
    goal: "انتشار نسخهٔ اول اپلیکیشن",
    status: "ACTIVE",
    phase: "DESIGN",
    color: "#6d28d9",
    pm: "reza",
    members: [
      { user: "reza", role: "PROJECT_MANAGER" },
      { user: "maryam", role: "OBSERVER" },
      { user: "sara", role: "OBSERVER" },
      { user: "neda", role: "EXECUTOR" },
      { user: "ali", role: "EXECUTOR" },
    ],
  },
  {
    code: "BDR-1003",
    name: "پنل گزارش فروش",
    description: "پنل تحلیل فروش ماهانه برای مدیران بازاریابی و فروش.",
    goal: "دسترسی مدیران به گزارش فروش به‌صورت زنده",
    status: "OPERATING",
    phase: "SUPPORT",
    color: "#b45309",
    pm: "reza",
    members: [
      { user: "reza", role: "PROJECT_MANAGER" },
      { user: "mehdi", role: "OBSERVER" },
      { user: "ali", role: "OBSERVER" },
      { user: "neda", role: "EXECUTOR" },
      { user: "pouya", role: "EXECUTOR" },
      { user: "kaveh", role: "EXECUTOR" },
    ],
  },
  {
    code: "BDR-1004",
    name: "سایت معرفی شرکت (نسخهٔ ۲)",
    description: "بازطراحی سایت معرفی شرکت و فرصت‌های شغلی.",
    goal: "انتشار نسخهٔ دوم سایت",
    status: "COMPLETED",
    phase: "DEPLOYMENT",
    color: "#15803d",
    pm: "mehdi",
    members: [
      { user: "mehdi", role: "PROJECT_MANAGER" },
      { user: "maryam", role: "OBSERVER" },
      { user: "neda", role: "EXECUTOR" },
      { user: "pouya", role: "EXECUTOR" },
    ],
  },
  {
    code: "BDR-1005",
    name: "پشتیبان‌گیری خودکار",
    description: "زمان‌بندی نسخهٔ پشتیبان شبانه و بازیابی آزمایشی.",
    goal: "اطمینان از بازیابی دادهٔ سازمان",
    status: "PAUSED",
    phase: "TESTING",
    color: "#475569",
    pm: "reza",
    members: [
      { user: "reza", role: "PROJECT_MANAGER" },
      { user: "maryam", role: "OBSERVER" },
      { user: "pouya", role: "EXECUTOR" },
    ],
    suspensionReason: "تا تعیین تکلیف زیرساخت ذخیره‌سازی جدید، اجرای پروژه متوقف شده است.",
  },
  {
    code: "BDR-1006",
    name: "کمپین مارکتینگ دیجیتال",
    description: "طراحی و اجرای کمپین دیجیتال برای معرفی محصول جدید با محوریت محتوا و لندینگ.",
    goal: "افزایش آگاهی از برند و تولید سرنخ فروش در یک فصل",
    status: "ACTIVE",
    phase: "ANALYSIS",
    color: "#be185d",
    pm: "sara",
    members: [
      { user: "sara", role: "PROJECT_MANAGER" },
      { user: "kaveh", role: "EXECUTOR" },
      { user: "elham", role: "EXECUTOR" },
      { user: "neda", role: "EXECUTOR" },
      { user: "ali", role: "OBSERVER" },
      { user: "maryam", role: "OBSERVER" },
    ],
  },
];

type TaskSpec = {
  project: string;
  title: string;
  description?: string;
  status: string;
  priority?: string;
  type?: string;
  assignee?: string;
  requester?: string;
  creator?: string;
  dueInDays?: number;
  blocked?: string;
  checklist?: string[];
  doneCount?: number;
  parentTitle?: string;
  review?: "APPROVED" | "REJECTED" | "QUESTION" | "OPEN";
  reviewReason?: string;
};

const TASKS: TaskSpec[] = [
  // فروشگاه آنلاین
  { project: "BDR-1001", title: "بازبینی امنیت ورود کاربران", description: "بررسی جریان ورود، محدودسازی تلاش‌ها و تست بازیابی رمز.", status: "NOT_STARTED", priority: "URGENT", type: "BUG", assignee: "reza", requester: "sara", dueInDays: -3 },
  { project: "BDR-1001", title: "پیاده‌سازی سبد خرید و پرداخت", description: "Epic سبد خرید: افزودن کالا، به‌روزرسانی تعداد و اتصال درگاه.", status: "IN_PROGRESS", priority: "IMPORTANT", type: "EPIC", assignee: "reza", requester: "sara", dueInDays: 6, checklist: ["افزودن کالا به سبد", "به‌روزرسانی تعداد", "حذف کالا", "محاسبهٔ ارسال", "اتصال درگاه پرداخت", "تست پرداخت آزمایشی"], doneCount: 3 },
  { project: "BDR-1001", title: "افزودن دکمهٔ خرید به کارت کالا", status: "COMPLETED", priority: "NORMAL", type: "SUBTASK", parentTitle: "پیاده‌سازی سبد خرید و پرداخت", assignee: "reza", requester: "sara", dueInDays: -4 },
  { project: "BDR-1001", title: "محاسبهٔ هزینهٔ ارسال", status: "IN_PROGRESS", priority: "NORMAL", type: "SUBTASK", parentTitle: "پیاده‌سازی سبد خرید و پرداخت", assignee: "reza", requester: "sara", dueInDays: 3 },
  { project: "BDR-1001", title: "نمایش خطای درگاه پرداخت", status: "NOT_STARTED", priority: "NORMAL", type: "SUBTASK", parentTitle: "پیاده‌سازی سبد خرید و پرداخت", assignee: "neda", requester: "sara", dueInDays: 5 },
  { project: "BDR-1001", title: "طراحی صفحهٔ پرداخت", description: "طراحی رابط صفحهٔ پرداخت با رعایت RTL و دسترسی صفحه‌کلید.", status: "CHANGES_REQUESTED", priority: "IMPORTANT", assignee: "neda", requester: "sara", dueInDays: -1, review: "REJECTED", reviewReason: "معیار پذیرش کامل نیست؛ حالت خطای درگاه و پیام‌های فارسی طراحی نشده‌اند." },
  { project: "BDR-1001", title: "تعریف معیارهای پذیرش سبد خرید", description: "مستند کردن معیارهای پذیرش و سناریوهای تست.", status: "IN_REVIEW", priority: "NORMAL", assignee: "ali", requester: "sara", dueInDays: 2, review: "OPEN" },
  { project: "BDR-1001", title: "بهینه‌سازی کوئری فهرست کالا", description: "کاهش زمان پاسخ فهرست کالا در صفحات پرترافیک.", status: "IN_PROGRESS", priority: "IMPORTANT", assignee: "mehdi", requester: "sara", dueInDays: 4 },
  { project: "BDR-1001", title: "انتشار نسخهٔ آزمایشی", description: "انتشار نسخهٔ آزمایشی برای بررسی ناظران.", status: "COMPLETED", priority: "NORMAL", assignee: "mehdi", requester: "maryam", dueInDays: -8, review: "APPROVED" },
  { project: "BDR-1001", title: "نظرات مشتریان زیر هر کالا", description: "امکان ثبت و نمایش نظرات خریداران.", status: "BACKLOG", priority: "NORMAL", type: "FEATURE", requester: "sara" },
  { project: "BDR-1001", title: "بازیابی رمز عبور با پیامک", description: "جریان بازیابی رمز با کد یکبارمصرف.", status: "WAITING_FOR_DATA", priority: "NORMAL", assignee: "pouya", requester: "ali", dueInDays: 3 },
  { project: "BDR-1001", title: "تست سازگاری موبایل صفحات فروش", description: "تست عرض‌های ۳۹۰ و ۴۳۰ پیکسل.", status: "COMPLETED", priority: "NORMAL", assignee: "pouya", requester: "neda", dueInDays: -5, review: "APPROVED" },
  { project: "BDR-1001", title: "مستندسازی API سبد خرید", description: "مستند برای تیم موبایل.", status: "CANCELLED", priority: "NORMAL", requester: "ali" },

  // اپلیکیشن موبایل
  { project: "BDR-1002", title: "ورود با کد یکبارمصرف", description: "جریان ورود با شماره موبایل و کد تأیید.", status: "BACKLOG", priority: "NORMAL", type: "FEATURE", requester: "maryam" },
  { project: "BDR-1002", title: "صفحهٔ سفارش‌های من", description: "فهرست سفارش‌ها با وضعیت ارسال.", status: "BACKLOG", priority: "IMPORTANT", assignee: "neda", requester: "maryam", dueInDays: 12 },
  { project: "BDR-1002", title: "اتصال اپلیکیشن به سرویس فروشگاه", description: "اتصال API و احراز هویت.", status: "NOT_STARTED", priority: "NORMAL", assignee: "reza", requester: "ali", dueInDays: 9 },
  { project: "BDR-1002", title: "طراحی آیکون و راهنمای شروع", description: "طراحی آیکون و سه صفحهٔ راهنما.", status: "BACKLOG", priority: "NORMAL", assignee: "neda", requester: "sara", dueInDays: 15 },
  { project: "BDR-1002", title: "تحلیل نیازهای اپلیکیشن", description: "مصاحبه با مشتریان و تدوین نیازمندی‌ها.", status: "COMPLETED", priority: "NORMAL", assignee: "ali", requester: "maryam", dueInDays: -20, review: "APPROVED" },
  { project: "BDR-1002", title: "راه‌اندازی محیط ساخت اپلیکیشن", description: "آماده‌سازی React Native و لاین‌های CI.", status: "COMPLETED", priority: "NORMAL", assignee: "reza", requester: "mehdi", dueInDays: -14 },

  // پنل گزارش فروش
  { project: "BDR-1003", title: "ساخت داشبورد خلاصهٔ فروش", description: "Epic داشبورد: کارت‌ها، فیلترها و خروجی.", status: "IN_PROGRESS", priority: "IMPORTANT", type: "EPIC", assignee: "neda", requester: "ali", dueInDays: 7, checklist: ["کارت KPI", "نمودار روند", "فیلتر تاریخ", "خروجی گزارش"], doneCount: 2 },
  { project: "BDR-1003", title: "کارت‌های شاخص فروش", status: "COMPLETED", priority: "NORMAL", type: "SUBTASK", parentTitle: "ساخت داشبورد خلاصهٔ فروش", assignee: "neda", requester: "ali", dueInDays: -2 },
  { project: "BDR-1003", title: "نمودار روند فروش", status: "IN_PROGRESS", priority: "NORMAL", type: "SUBTASK", parentTitle: "ساخت داشبورد خلاصهٔ فروش", assignee: "neda", requester: "ali", dueInDays: 2 },
  { project: "BDR-1003", title: "فیلتر بازهٔ تاریخ", status: "NOT_STARTED", priority: "NORMAL", type: "SUBTASK", parentTitle: "ساخت داشبورد خلاصهٔ فروش", assignee: "kaveh", requester: "ali", dueInDays: 4 },

  { project: "BDR-1003", title: "اتصال به پایگاه دادهٔ فروش", description: "اتصال امن به منبع دادهٔ فروش و تست اتصال.", status: "IN_PROGRESS", priority: "URGENT", assignee: "reza", requester: "ali", dueInDays: -2, blocked: "دسترسی به منبع دادهٔ فروش هنوز صادر نشده است." },
  { project: "BDR-1003", title: "نمودار فروش ماهانه", description: "نمودار میله‌ای فروش ماهانه با فیلتر بازه.", status: "IN_REVIEW", priority: "IMPORTANT", assignee: "neda", requester: "ali", dueInDays: 1, review: "REJECTED", reviewReason: "محور افقی نمودار خوانا نیست و بازهٔ پیش‌فرض باید ماه جاری باشد." },
  { project: "BDR-1003", title: "فیلتر گزارش بر اساس منطقه", description: "افزودن فیلتر استان و شهر.", status: "NOT_STARTED", priority: "NORMAL", assignee: "kaveh", requester: "ali", dueInDays: 8 },
  { project: "BDR-1003", title: "خروجی Excel از گزارش", description: "دریافت خروجی Excel با حفظ فیلترها.", status: "BACKLOG", priority: "NORMAL", type: "FEATURE", requester: "kaveh" },
  { project: "BDR-1003", title: "تست دسترسی مدیران فروش", description: "بررسی نقش‌ها و محدودهٔ داده.", status: "IN_PROGRESS", priority: "NORMAL", assignee: "pouya", requester: "mehdi", dueInDays: 5 },
  { project: "BDR-1003", title: "طراحی داشبورد خلاصهٔ فروش", description: "کارت‌های KPI و روند فروش.", status: "COMPLETED", priority: "NORMAL", assignee: "neda", requester: "ali", dueInDays: -9, review: "APPROVED" },

  // سایت معرفی شرکت
  { project: "BDR-1004", title: "بازنویسی صفحهٔ دربارهٔ ما", description: "بازنویسی متن و چیدمان صفحه.", status: "CANCELLED", priority: "NORMAL", requester: "maryam" },
  { project: "BDR-1004", title: "به‌روزرسانی صفحهٔ فرصت‌های شغلی", description: "درخواست تغییر جدید پس از تکمیل پروژه.", status: "BACKLOG", priority: "IMPORTANT", assignee: "neda", requester: "maryam", dueInDays: 10 },
  { project: "BDR-1004", title: "انتشار نسخهٔ دوم سایت", description: "انتشار نهایی و بررسی لینک‌ها.", status: "COMPLETED", priority: "NORMAL", assignee: "mehdi", requester: "maryam", dueInDays: -30, review: "APPROVED" },
  { project: "BDR-1004", title: "بهینه‌سازی سرعت بارگذاری", description: "بهبود Core Web Vitals.", status: "COMPLETED", priority: "NORMAL", assignee: "pouya", requester: "mehdi", dueInDays: -25 },

  // پشتیبان‌گیری خودکار
  { project: "BDR-1005", title: "زمان‌بندی نسخهٔ شبانه", description: "زمان‌بندی پشتیبان‌گیری خودکار شبانه.", status: "NOT_STARTED", priority: "IMPORTANT", assignee: "pouya", requester: "maryam", dueInDays: 7 },
  { project: "BDR-1005", title: "تست بازیابی روی سرور آزمایشی", description: "بازیابی نسخهٔ پشتیبان و بررسی سلامت داده.", status: "NOT_STARTED", priority: "NORMAL", assignee: "pouya", requester: "maryam", dueInDays: 14 },
  { project: "BDR-1005", title: "مستندسازی رویهٔ بازیابی", description: "مستند گام‌به‌گام بازیابی.", status: "BACKLOG", priority: "NORMAL", requester: "reza" },
  { project: "BDR-1005", title: "انتخاب سرویس ذخیره‌سازی", description: "ارزیابی گزینه‌های ذخیره‌سازی.", status: "COMPLETED", priority: "NORMAL", assignee: "reza", requester: "maryam", dueInDays: -12 },

  // کمپین مارکتینگ دیجیتال
  { project: "BDR-1006", title: "تدوین استراتژی و پیام کمپین", description: "تعیین مخاطب هدف، پیام کلیدی و کانال‌های انتشار.", status: "IN_PROGRESS", priority: "URGENT", assignee: "sara", requester: "maryam", dueInDays: 2 },
  { project: "BDR-1006", title: "تحلیل مخاطب هدف و رقبا", description: "تحلیل دادهٔ بازار و تدوین پرسونای مخاطب.", status: "COMPLETED", priority: "NORMAL", assignee: "elham", requester: "sara", dueInDays: -6, review: "APPROVED" },
  { project: "BDR-1006", title: "طراحی بنر و قالب محتوای کمپین", description: "طراحی بنر، قالب پست و اسلاید معرفی.", status: "IN_REVIEW", priority: "IMPORTANT", assignee: "neda", requester: "sara", dueInDays: 1, review: "OPEN" },
  { project: "BDR-1006", title: "تولید محتوای معرفی محصول", description: "متن معرفی محصول برای لندینگ و شبکه‌های اجتماعی.", status: "NOT_STARTED", priority: "NORMAL", assignee: "kaveh", requester: "sara", dueInDays: 4 },
  { project: "BDR-1006", title: "راه‌اندازی لندینگ کمپین", description: "ساخت لندینگ با فرم سرنخ و اتصال تحلیل.", status: "WAITING_FOR_DATA", priority: "IMPORTANT", assignee: "reza", requester: "sara", dueInDays: 5, blocked: "دسترسی به حساب تحلیل وب هنوز صادر نشده است." },
  { project: "BDR-1006", title: "کمپین ایمیل خبرنامه", description: "طراحی و ارسال کمپین ایمیلی به مشتریان موجود.", status: "BACKLOG", priority: "NORMAL", type: "FEATURE", requester: "kaveh" },
  { project: "BDR-1006", title: "گزارش عملکرد کمپین", description: "گزارش سرنخ‌ها، نرخ تبدیل و هزینهٔ جذب.", status: "CHANGES_REQUESTED", priority: "IMPORTANT", assignee: "kaveh", requester: "sara", dueInDays: -1, review: "REJECTED", reviewReason: "گزارش باید نرخ تبدیل را به تفکیک کانال نشان دهد." },
  { project: "BDR-1006", title: "هماهنگی وبینار معرفی محصول", description: "هماهنگی زمان، سخنران و پلتفرم وبینار.", status: "CANCELLED", priority: "NORMAL", requester: "sara" },
];

const IDEAS = [
  { project: "BDR-1001", title: "افزودن فیلتر قیمت در فهرست کالا", type: "FEATURE", status: "NEW", creator: "sara" },
  { project: "BDR-1001", title: "گزارش خطای پرداخت در مرورگر Safari", type: "BUG", status: "REVIEWING", creator: "kaveh" },
  { project: "BDR-1001", title: "تغییر متن دکمهٔ خرید", type: "CHANGE", status: "NEEDS_INFO", creator: "sara" },
  { project: "BDR-1002", title: "پشتیبانی از حالت تیره", type: "FEATURE", status: "ACCEPTED", creator: "maryam" },
  { project: "BDR-1003", title: "افزودن گزارش مقایسهٔ سالانه", type: "FEATURE", status: "NEW", creator: "kaveh" },
  { project: "BDR-1003", title: "خطا در خروجی Excel با فیلتر منطقه", type: "BUG", status: "REJECTED", creator: "ali" },
  { project: "BDR-1004", title: "افزودن فرم درخواست همکاری", type: "FEATURE", status: "NEW", creator: "maryam" },
  { project: "BDR-1005", title: "بازیابی نسخهٔ پشتیبان روی حساب دیگر", type: "CHANGE", status: "DEFERRED", creator: "reza" },
];

async function main() {
  if (!DEMO_PASSWORD) {
    throw new Error("DEMO_SEED_PASSWORD تنظیم نشده است. مقدار را از محیط آزمایشی بدهید.");
  }
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);

  // تیم‌ها
  const teamMap = new Map<string, string>();
  for (const name of TEAMS) {
    const team = await db.team.upsert({ where: { name }, update: {}, create: { name } });
    teamMap.set(name, team.id);
  }

  // کاربران
  const userMap = new Map<string, string>();
  for (const spec of USERS) {
    const existing = await db.user.findUnique({ where: { email: spec.email } });
    const data = {
      name: spec.name,
      username: spec.username,
      jobTitle: spec.jobTitle,
      globalRole: spec.globalRole,
      accountStatus: spec.status ?? "ACTIVE",
      passwordHash: existing ? existing.passwordHash : passwordHash,
    };
    const user = existing
      ? await db.user.update({ where: { id: existing.id }, data })
      : await db.user.create({ data: { ...data, email: spec.email, role: "DEVELOPER" } });
    userMap.set(spec.key, user.id);
    const teamId = teamMap.get(spec.team);
    if (teamId) {
      await db.teamMember.upsert({
        where: { teamId_userId: { teamId, userId: user.id } },
        update: {},
        create: { teamId, userId: user.id },
      });
    }
  }

  // پروژه‌ها
  const projectMap = new Map<string, string>();
  for (const spec of PROJECTS) {
    const existing = await db.project.findFirst({ where: { code: spec.code } });
    const project = existing
      ? await db.project.update({
          where: { id: existing.id },
          data: {
            name: spec.name,
            description: spec.description,
            goal: spec.goal,
            status: spec.status,
            phase: spec.phase,
            color: spec.color,
            ownerId: userMap.get(spec.pm)!,
            ...(spec.status === "PAUSED"
              ? {
                  suspendedAt: daysFromNow(-2),
                  suspendedById: userMap.get("maryam")!,
                  suspensionReason: spec.suspensionReason ?? "",
                }
              : {}),
          },
        })
      : await db.project.create({
          data: {
            code: spec.code,
            name: spec.name,
            description: spec.description,
            goal: spec.goal,
            status: spec.status,
            phase: spec.phase,
            color: spec.color,
            ownerId: userMap.get(spec.pm)!,
            ...(spec.status === "PAUSED"
              ? {
                  suspendedAt: daysFromNow(-2),
                  suspendedById: userMap.get("maryam")!,
                  suspensionReason: spec.suspensionReason ?? "",
                }
              : {}),
          },
        });
    projectMap.set(spec.code, project.id);

    for (const member of spec.members) {
      const userId = userMap.get(member.user);
      if (!userId) continue;
      await db.projectMember.upsert({
        where: { projectId_userId: { projectId: project.id, userId } },
        update: { role: member.role, isActive: true, removedAt: null },
        create: { projectId: project.id, userId, role: member.role, isActive: true },
      });
    }
  }

  // کارها
  let taskCount = 0;
  const createdTaskIds = new Map<string, string>();
  for (const spec of TASKS) {
    const projectId = projectMap.get(spec.project)!;
    const existing = await db.task.findFirst({ where: { projectId, title: spec.title } });
    if (existing) {
      createdTaskIds.set(`${spec.project}:${spec.title}`, existing.id);
      if (spec.review) {
        const hasReview = await db.taskReview.findFirst({ where: { taskId: existing.id } });
        if (!hasReview) {
          const reviewer = spec.project === "BDR-1001" ? "sara" : spec.project === "BDR-1003" ? "mehdi" : "maryam";
          await db.taskReview.create({
            data: {
              taskId: existing.id,
              projectId,
              round: 1,
              status: spec.review,
              reviewerId: spec.review === "OPEN" ? null : userMap.get(reviewer),
              reviewerName: spec.review === "OPEN" ? "" : USERS.find((u) => u.key === reviewer)?.name ?? "",
              reviewerJobTitle: spec.review === "OPEN" ? "" : USERS.find((u) => u.key === reviewer)?.jobTitle ?? "",
              reviewerProjectRole: "OBSERVER",
              reason: spec.reviewReason ?? "",
              decidedAt: spec.review === "OPEN" ? null : daysFromNow(-1),
            },
          });
        }
      }
      continue;
    }
    const checklist = (spec.checklist ?? []).map((text, index) => ({
      id: `chk-${index}`,
      text,
      done: index < (spec.doneCount ?? 0),
    }));
    const task = await db.task.create({
      data: {
        projectId,
        title: spec.title,
        description: spec.description ?? "",
        status: spec.status,
        priority: ["NORMAL", "IMPORTANT", "URGENT"].includes(spec.priority ?? "")
          ? (spec.priority as string)
          : "NORMAL",
        type: spec.type ?? "TASK",
        dueDate: spec.dueInDays !== undefined ? daysFromNow(spec.dueInDays) : null,
        isBlocked: Boolean(spec.blocked),
        blockedReason: spec.blocked ?? "",
        assigneeId: spec.assignee ? userMap.get(spec.assignee) : null,
        requesterId: spec.requester ? userMap.get(spec.requester) : null,
        createdByUserId:
          userMap.get(spec.creator ?? spec.requester ?? spec.assignee ?? "mehdi")!,
        parentTaskId: spec.parentTitle
          ? createdTaskIds.get(`${spec.project}:${spec.parentTitle}`) ?? null
          : null,
        checklistJson: JSON.stringify(checklist),
        isPrivate: false,
      },
    });
    taskCount += 1;
    createdTaskIds.set(`${spec.project}:${spec.title}`, task.id);

    // چک‌لیست رابطه‌ای
    for (let index = 0; index < checklist.length; index += 1) {
      const item = checklist[index];
      await db.checklistItem.create({
        data: {
          taskId: task.id,
          projectId,
          title: item.text,
          isDone: item.done,
          position: index,
          createdByLabel: "Seed نسخهٔ ۱.۶",
          doneByLabel: item.done ? "Seed نسخهٔ ۱.۶" : "",
          doneAt: item.done ? daysFromNow(-1) : null,
        },
      });
    }

    // دورهای بررسی
    if (spec.review) {
      const reviewer = spec.project === "BDR-1001" ? "sara" : spec.project === "BDR-1003" ? "mehdi" : "maryam";
      await db.taskReview.create({
        data: {
          taskId: task.id,
          projectId,
          round: 1,
          status: spec.review,
          reviewerId: userMap.get(reviewer),
          reviewerName: USERS.find((u) => u.key === reviewer)?.name ?? "",
          reviewerJobTitle: USERS.find((u) => u.key === reviewer)?.jobTitle ?? "",
          reviewerProjectRole: "OBSERVER",
          reason: spec.reviewReason ?? "",
          decidedAt: spec.review === "OPEN" ? null : daysFromNow(-1),
        },
      });
      if (spec.review === "REJECTED" && spec.reviewReason) {
        await db.taskRevision.create({
          data: {
            taskId: task.id,
            projectId,
            round: 1,
            actorId: userMap.get(reviewer),
            actorName: USERS.find((u) => u.key === reviewer)?.name ?? "",
            actorJobTitle: USERS.find((u) => u.key === reviewer)?.jobTitle ?? "",
            actorProjectRole: "OBSERVER",
            field: "task-details",
            beforeJson: JSON.stringify({ status: "IN_REVIEW" }),
            afterJson: JSON.stringify({ status: "CHANGES_REQUESTED", reason: spec.reviewReason }),
            reason: spec.reviewReason,
          },
        });
      }
    }
  }

  // درخواست‌ها
  let ideaCount = 0;
  for (const spec of IDEAS) {
    const projectId = projectMap.get(spec.project)!;
    const existing = await db.idea.findFirst({ where: { projectId, title: spec.title } });
    if (existing) continue;
    await db.idea.create({
      data: {
        projectId,
        title: spec.title,
        status: spec.status,
        requestType: spec.type,
        createdById: userMap.get(spec.creator)!,
        isChangeRequest: spec.type === "CHANGE",
      },
    });
    ideaCount += 1;
  }

  // نقاط عطف و نسخه‌ها
  const milestoneSets: Record<string, string[]> = {
    "BDR-1001": ["راه‌اندازی سبد خرید", "اتصال درگاه پرداخت", "انتشار نسخهٔ آزمایشی"],
    "BDR-1002": ["تکمیل نیازمندی‌ها", "انتشار نسخهٔ اول"],
    "BDR-1003": ["اتصال منبع داده", "انتشار داشبورد"],
    "BDR-1004": ["انتشار نسخهٔ دوم"],
    "BDR-1005": ["انتخاب ذخیره‌سازی"],
    "BDR-1006": ["تأیید استراتژی کمپین", "انتشار لندینگ و محتوا"],
  };
  let milestoneCount = 0;
  for (const [code, titles] of Object.entries(milestoneSets)) {
    const projectId = projectMap.get(code)!;
    for (let index = 0; index < titles.length; index += 1) {
      const existing = await db.milestone.findFirst({ where: { projectId, title: titles[index] } });
      if (existing) continue;
      await db.milestone.create({
        data: {
          projectId,
          title: titles[index],
          dueDate: daysFromNow(7 + index * 10),
          status: index === 0 && code === "BDR-1001" ? "IN_PROGRESS" : "PLANNED",
          position: index,
        },
      });
      milestoneCount += 1;
    }
  }

  const releaseSets: Record<string, string[]> = {
    "BDR-1001": ["1.0.0-alpha", "1.0.0"],
    "BDR-1002": ["0.9.0"],
    "BDR-1003": ["1.0.0"],
    "BDR-1006": ["کمپین-Q1"],
  };
  let releaseCount = 0;
  for (const [code, versions] of Object.entries(releaseSets)) {
    const projectId = projectMap.get(code)!;
    for (let index = 0; index < versions.length; index += 1) {
      const existing = await db.release.findFirst({ where: { projectId, version: versions[index] } });
      if (existing) continue;
      await db.release.create({
        data: {
          projectId,
          version: versions[index],
          title: `نسخهٔ ${versions[index]}`,
          status: index === 0 ? "PUBLISHED" : "DRAFT",
          publishedAt: index === 0 ? daysFromNow(-20) : null,
          targetDate: index === 0 ? null : daysFromNow(20),
          createdById: userMap.get(code === "BDR-1002" ? "reza" : "mehdi")!,
        },
      });
      releaseCount += 1;
    }
  }

  // گزارش‌های وضعیت
  const reportProjects = ["BDR-1001", "BDR-1002", "BDR-1003", "BDR-1004", "BDR-1005", "BDR-1006"];
  let reportCount = 0;
  for (const code of reportProjects) {
    const projectId = projectMap.get(code)!;
    const existing = await db.projectUpdate.findFirst({ where: { projectId } });
    if (existing) continue;
    await db.projectUpdate.create({
      data: {
        projectId,
        createdById: userMap.get("mehdi")!,
        health: code === "BDR-1003" ? "AT_RISK" : "ON_TRACK",
        summary: `گزارش وضعیت پروژهٔ ${PROJECTS.find((p) => p.code === code)?.name ?? code}`,
        completedItems: "اقدام‌های انجام‌شدهٔ دوره",
        inProgressItems: "اقدام‌های در جریان",
        nextSteps: "اقدام‌های دورهٔ بعد",
        isPublished: code !== "BDR-1002",
        publishedAt: code !== "BDR-1002" ? daysFromNow(-3) : null,
      },
    });
    reportCount += 1;
  }

  console.log("Seed v1.6 completed:", {
    users: userMap.size,
    projects: projectMap.size,
    tasksCreated: taskCount,
    ideasCreated: ideaCount,
    milestonesCreated: milestoneCount,
    releasesCreated: releaseCount,
    reportsCreated: reportCount,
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
