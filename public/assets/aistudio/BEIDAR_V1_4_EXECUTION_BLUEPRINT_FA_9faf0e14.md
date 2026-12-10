# سند اجرایی، معماری فنی و ممیزی UI/UX نسخه ۱.۴.۰
# سامانه مدیریت پروژه بیدار (Beidar Project Desk)

**نسخه سند:** `1.4.0-EXECUTION-BLUEPRINT`  
**مبنای کدبیس فعلی:** نسخه `1.3.1` (Storage Stability Patch — Next.js 16.5 App Router + Prisma 6 + SQLite + Tailwind CSS 4 + shadcn/ui)  
**سند مرجع محصول:** `BEIDAR_PROJECT_MANAGEMENT_V1_4_SPEC_FA.md`  
**مخاطب:** مالک محصول (Vibe Coder) و AI Coding Agent  
**هدف این سند:** تبدیل مشخصات محصول ۱.۴ و ایرادات واقعی UI/UX نسخه ۱.۳.۱ به یک دستورالعمل فنی، دقیق، فایل‌به‌فایل و فازبندی‌شده که ایجنت کدنویسی بتواند بدون حدس زدن، بدون بازنویسی مخرب و بدون از دست رفتن داده‌ها اجرا کند.

---

## بخش اول: دستور مستقیم و قواعد غیرقابل مذاکره برای ایجنت کدنویسی

> **خطاب به ایجنت کدنویسی:**  
> قبل از نوشتن حتی یک خط کد، این بخش را کامل بخوان. تخطی از هر یک از قواعد زیر به معنی شکست تسک است.

### ۱. وضعیت محیط و زیرساخت فعلی (دست نزن!)
1. **دیتابیس فعال:** پروژه روی SQLite در مسیر `db/custom.db` (تنظیم‌شده در `.env.local` با `DATABASE_URL`) اجرا می‌شود. **هرگز** مسیر دیتابیس، فایل `.env.local`، فایل `src/lib/db-writable.ts`، `src/instrumentation.ts` یا `.gitignore` را تغییر نده.
2. **قانون `proxy.ts` در Next.js 16.5:** در این پروژه فایل `src/proxy.ts` جایگزین `src/middleware.ts` شده است. **هرگز** فایل `src/middleware.ts` نساز؛ وجود هم‌زمان هر دو فایل در Next 16.5 باعث قفل شدن تمام درخواست‌های HTTP می‌شود.
3. **حفظ مطلق داده‌ها:** دیتابیس فعلی حاوی حساب‌های کاربری و داده‌های آزمایشی است. اجرای `prisma migrate reset`، `prisma db push --force-reset`، حذف جدول، حذف ستون یا Seed مخرب **مطلقاً ممنوع** است.
4. **قاعده ارتقا به‌جای موازی‌سازی:** قبل از ساخت هر جدول یا کامپوننت جدید، جدول تناظر بخش دوم این سند را بررسی کن. مدل‌های `Task`، `Idea`، `Release`، `Conversation`، `DailyLog`، `ProjectEvent` و `Notification` همین الان وجود دارند و باید **گسترش افزایشی (Additive)** پیدا کنند، نه اینکه جدول موازی برایشان ساخته شود.

### ۲. اصول اجرایی کار در هر فاز
- **اجرای فازبه‌فاز:** هیچ‌گاه دو فاز را در یک مرحله با هم مخلوط نکن. در پایان هر فاز:
  1. `bun x prisma generate` (در صورت تغییر اسکیما)
  2. `bun run lint` (`tsc --noEmit`)
  3. تست دستی سناریوی همان فاز در هر دو نقش **توسعه‌دهنده** (`dev@example.com`) و **کارفرما** (`client@example.com`)
  4. ارائه گزارش خلاصه به مالک محصول و توقف تا دریافت تأیید فاز بعد.
- **صداقت وضعیت ذخیره‌سازی:** هر اکشن سرور (`src/lib/actions/*.ts`) باید در `try/catch` اجرا شود، خروجی استاندارد `{ ok: boolean, error?: string, success?: string }` برگرداند، و در صورت خطا هرگز پیام موفقیت نشان ندهد یا متن فرم کاربر را پاک نکند.
- **مرز امنیتی دو نقش:** هر کوئری یا Server Action جدید موظف است در خط اول `requireProjectAccess` یا `requireProjectOwner` را از `src/lib/access.ts` صدا بزند. کارفرما (`CLIENT`) تحت هیچ شرایطی نباید کارهای خصوصی (`isPrivate: true`)، یادداشت‌های داخلی، پیش‌نویس‌های منتشرنشده (`isPublished: false`)، زمان‌های ثبت‌شده منتشرنشده یا اطلاعات فنی خام GitHub را ببیند.

---

## بخش دوم: گزارش فاز صفر — تحلیل شکاف (Gap Analysis) روی کد واقعی نسخه ۱.۳.۱

این جدول وضعیت دقیق کدبیس فعلی را در برابر نیازمندی‌های نسخه ۱.۴ نشان می‌دهد تا ایجنت بداند چه چیزی آماده است و کجا باید کدنویسی کند:

| محور در سند ۱.۴ | وضعیت در v1.3.1 | فایل‌ها / مدل‌های فعلی | اقدام دقیق در v1.4 |
|---|---|---|---|
| **مفهوم واحد کار و انواع آن** (`TASK`, `BUG`, `FEATURE`, `SUBTASK`, `EPIC`) | **ناقص** (فقط `Task` ساده وجود دارد) | `prisma/schema.prisma` (`Task`), `src/lib/constants.ts` | افزودن فیلدهای `type`, `parentTaskId`, `epicId` به مدل `Task` + نشانگرهای بصری نوع کار در UI |
| **وضعیت‌های کار (۷ وضعیت + پرچم مسدود)** | **ناقص** (۵ وضعیت: `TODO`, `IN_PROGRESS`, `WAITING_CLIENT`, `DONE`, `CANCELED`) | `src/lib/constants.ts` (`TASK_STATUS`), `src/lib/actions/tasks.ts` | افزودن وضعیت‌های `BACKLOG` (برنامه‌ریزی‌نشده) و `REVIEW` (در حال بررسی) + فیلدهای `isBlocked` و `blockedReason` روی `Task` |
| **اولویت کارها و برچسب‌ها** | **ناقص** (فقط `NORMAL` و `IMPORTANT`؛ بدون برچسب) | `TASK_PRIORITY` در `constants.ts` | افزودن سطح سوم `URGENT` (فوری) و بازنام‌گذاری `IMPORTANT` به «بالا» + افزودن `labelsJson` و `projectLabelsJson` |
| **برد کانبان (Kanban Board)** | **جدید** (وجود ندارد؛ فقط لیست ساده داریم) | `src/components/app/project/tasks-tab.tsx`, `task-list.tsx` | ساخت `task-kanban-board.tsx` با Drag & Drop، منوی تغییر وضعیت جایگزین، Optimistic UI و بازگشت در صورت خطا |
| **نمای فهرستی استاندارد و Backlog** | **ناقص** (فقط کارت‌های خطی داریم؛ جدول، Backlog و ترتیب دستی نداریم) | `src/components/app/project/task-list.tsx` | افزودن فیلد `position` به `Task` + ساخت سوییچر ۳حالته در تب کارها: **برد کانبان / فهرست جدولی / Backlog** |
| **پنل جزئیات کار (Side Panel)** | **ناقص** (الان یک `Dialog` کوچک و فقط‌خواندنی است) | `task-list.tsx` خطوط ۲۶۲-۴۰۸ | تبدیل به `Sheet` عریض از سمت چپ (در RTL) با امکان ویرایش درجا، مدیریت زیرکارها، چک‌لیست پذیرش، وابستگی‌ها و کامیت‌ها |
| **شرایط انجام (Acceptance Criteria)** | **جدید** | — | افزودن `checklistJson` به `Task` + کامپوننت چک‌لیست قابل تیک زدن در جزئیات کار + دکمه پیشنهاد با Gemini |
| **محاسبه پیشرفت بدون دوباره‌شماری** | **ناقص** (همه تسک‌های غیرلغوشده را می‌شمارد) | `src/lib/access.ts` (`getTaskProgress`), `dashboard-helpers.ts` | اصلاح فرمول: حذف `type === "EPIC"` و `type === "SUBTASK"` (یا `parentTaskId !== null`) از صورت و مخرج کسر پیشرفت پروژه |
| **مرکز درخواست‌های کارفرما (Request Center)** | **ناقص** (مدل `Idea` فقط عنوان، متن، `isChangeRequest` و ۵ وضعیت دارد) | `prisma/schema.prisma` (`Idea`), `ideas-tab.tsx`, `idea-row.tsx` | گسترش همان مدل `Idea` با فیلدهای `requestType`, `detailsJson`, `developerNote`, `convertedTaskId` و ۷ وضعیت استاندارد؛ **جدول موازی نساز!** |
| **نقاط عطف (Milestones) و نقشه راه (Timeline)** | **ناقص** (فقط `ProjectEvent` ساده و تقویم ماهانه شمسی داریم) | `ProjectEvent`, `calendar-tab.tsx`, `project-timeline-card.tsx` | ساخت مدل `Milestone` + اتصال `milestoneId` و `startDate` در `Task` + ساخت تب/نمای **نقشه راه (Roadmap)** با نمای هفتگی/ماهانه و لیست موبایل |
| **وابستگی کارها (Dependencies)** | **جدید** | — | ساخت مدل `TaskLink` (`BLOCKS` / `RELATES_TO`) + تشخیص چرخه (Cycle Detection) + نشان «منتظر پیش‌نیاز» روی کارت کار |
| **برنامه‌ریزی Release و اتصال کارها به نسخه** | **ناقص** (`Release` فقط `DRAFT`/`PUBLISHED` دارد و به `Task` وصل نیست) | `prisma/schema.prisma` (`Release`), `release-list.tsx` | افزودن `targetDate` به `Release`، وضعیت `READY` (آماده انتشار) و اتصال `targetReleaseId` در `Task` + نمایش درصد تکمیل نسخه |
| **سلامت پروژه و گزارش هفتگی ساختاریافته** | **ناقص** (سلامت فقط خودکار محاسبه می‌شود؛ گزارش فقط `DailyLog` سه فیلدی است) | `dashboard-helpers.ts` (`computeProjectHealth`), `logs-tab.tsx` | ساخت مدل `ProjectUpdate` (با سلامت انتخابی توسعه‌دهنده + ۷ بخش استاندارد + تاریخچه نسخه‌ها + پیش‌نویس هوشمند با Gemini) |
| **جست‌وجوی سراسری (Global Search)** | **جدید** (پکیج `cmdk` نصب است اما استفاده نشده!) | `src/components/ui/command.tsx` | ساخت `global-search-command.tsx` در هدر/سایدبار (`Ctrl+K` / `Cmd+K`) برای جست‌وجو در پروژه‌ها، کارها، درخواست‌ها، اسناد، نسخه‌ها و گفتگوها |
| **فیلترهای آماده و نماهای ذخیره‌شده (Saved Views)** | **ناقص** (فیلترها در `useState` محلی هستند و ذخیره نمی‌شوند) | `task-list.tsx`, `my-tasks-board.tsx` | همگام‌سازی فیلترها با URL + ساخت مدل `SavedView` برای ذخیره و بارگذاری فیلترهای شخصی کاربر |
| **اتوماسیون‌های آماده (۸ قانون استاندارد)** | **ناقص** (اعلان برخی رویدادها در اکشن‌ها هاردکد شده؛ قانون قابل مدیریت و یادآور زمانی نداریم) | `src/lib/notify.ts`, اکشن‌ها | ساخت مدل `AutomationRule` (روشن/خاموش، آخرین اجرا، جلوگیری از اعلان تکراری) + موتور ارزیابی سبک هنگام بارگذاری داشبورد/اکشن‌ها |
| **قالب‌های پروژه و قالب‌های کار** | **ناقص** (۴ قالب ساده پروژه در `workflow-helpers.ts` هست؛ قالب کار نداریم) | `PROJECT_STARTER_TEMPLATES` در `workflow-helpers.ts` | تکمیل قالب‌های ۵گانه پروژه (شامل فروشگاه اینترنتی + Epicها و Milestoneهای نمونه) + افزودن ۵ قالب آماده در فرم ساخت کار |
| **ثبت زمان سبک و اختیاری (Time Log)** | **جدید** (اولویت P2) | — | فیلد/مدل سبک ثبت زمان دستی روی کار با سوییچ «نمایش به کارفرما» (پیش‌فرض مخفی) |

---

## بخش سوم: ممیزی جامع UI/UX و ایرادات طراحی رابط کاربری نسخه ۱.۳.۱ (الزامی برای اصلاح در ۱.۴)

بررسی خط‌به‌خط کدهای رابط کاربری نسخه ۱.۳.۱ نشان می‌دهد که علاوه بر قابلیت‌های جدید، **۱۸ ایراد مشخص طراحی، تجربه کاربری و RTL** در کد فعلی وجود دارد که کیفیت روزمره محصول را پایین آورده است. ایجنت باید این موارد را طبق دستور زیر برطرف کند:

### گروه A — ایرادات بنیادین RTL و کامپوننت‌های پایه (`src/components/ui`)

#### ایراد UX-01: افتادن دکمه بستن (`X`) روی متن فارسی در تمام Dialogها و Sheetها
- **محل ایراد:**
  - `src/components/ui/dialog.tsx` خط ۷۲: کلاس `absolute top-4 right-4`
  - `src/components/ui/sheet.tsx` خط ۷۵: کلاس `absolute top-4 right-4`
  - `src/components/ui/dialog.tsx` خط ۸۷: کلاس `text-center sm:text-left` در `DialogHeader`
  - `src/components/ui/dialog.tsx` خط ۹۸: کلاس `sm:justify-end` در `DialogFooter`
- **چرا مشکل است؟** در چیدمان راست‌به‌چپ (RTL)، عنوان دیالوگ از سمت راست شروع می‌شود. قرار گرفتن دکمه `X` در `right-4` باعث می‌شود دکمه بستن دقیقاً روی عنوان فارسی بیفتد (در برخی فایل‌ها با وصله‌کاری `pl-6` سعی شده جبران شود که آن هم در جهت اشتباه است!). همچنین `sm:text-left` عنوان‌ها را در دسکتاپ چپ‌چین می‌کند.
- **دستور اصلاح دقیق:**
  1. در `dialog.tsx` و `sheet.tsx`، جای دکمه `Close` را از `right-4` به **`left-4`** تغییر بده و `sr-only` را به `"بستن"` ترجمه کن.
  2. در `DialogHeader` و `AlertDialogHeader`، کلاس `sm:text-left` را به **`sm:text-right`** تغییر بده.
  3. در تمام دیالوگ‌هایی که برای فرار از دکمه بستن کلاس `pl-6` دارند (مثل `new-task-dialog.tsx` خط ۱۳۴ و `task-list.tsx` خط ۲۶۷ و ۶۴۳)، آن را با `pl-8` استاندارد هماهنگ کن تا نشانگر وضعیت فرم (`FORM_SAVE_STATUS`) با دکمه `X` در سمت چپ تداخل نکند.

#### ایراد UX-02: ورودی‌های تاریخ میلادی خام (`<input type="date" dir="ltr">`) در محصول شمسی
- **محل ایراد:** `new-task-dialog.tsx` خط ۲۶۵، `task-list.tsx` خط ۷۱۰، `dashboard-quick-actions.tsx` خطوط ۲۰۳ و ۲۶۳، `edit-project-form.tsx`، `new-project-form.tsx`، `add-event-dialog.tsx`.
- **چرا مشکل است؟** کل سامانه تاریخ‌ها را به **شمسی** نمایش می‌دهد (`۱۴۰۵/۰۹/۱۲`) و تقویم پروژه هم شمسی است (`jalaali-js`)، اما موقع وارد کردن موعد کار یا ددلاین پروژه، کاربر با `<input type="date">` میلادی (`2026-12-03`) مواجه می‌شود! این بزرگ‌ترین ناهماهنگی تجربه کاربری فارسی در نسخه فعلی است.
- **دستور اصلاح دقیق:**
  - یک کامپوننت مشترک و سبک **`JalaliDatePicker`** در `src/components/app/jalali-date-picker.tsx` بساز (بر پایه همان توابع آماده `src/lib/jalali.ts` و `Popover` موجود در `src/components/ui/popover.tsx`).
  - این کامپوننت باید:
    1. تاریخ انتخاب‌شده را به شمسی زیبا نشان دهد (مثلاً `۱۵ آذر ۱۴۰۵`) + دکمه پاک کردن تاریخ.
    2. در داخل یک `input[type="hidden"]` مقدار استاندارد ISO (`YYYY-MM-DD`) را قرار دهد تا **هیچ‌کدام از Server Actionهای فعلی نشکنند** و با همان `isoToDate` قبلی کار کنند.
    3. دارای میان‌برهای یک‌کلیکی «امروز»، «فردا»، «آخر این هفته» و «هفته بعد» باشد.

### گروه B — ایرادات معماری اطلاعات، ناوبری و ساختار صفحات

#### ایراد UX-03: ناهماهنگی منوی اصلی با ساختار نسخه ۱.۴ و نبود نوار پایین موبایل (Bottom Nav)
- **محل ایراد:** `src/components/app/app-shell.tsx` خطوط ۱۳-۲۵ و ۶۳-۹۲.
- **چرا مشکل است؟**
  1. منوی توسعه‌دهنده فقط ۵ آیتم دارد و بخش‌های مهم «درخواست‌های کارفرما»، «تقویم» و «گزارش‌ها» از منوی اصلی غایب‌اند و کاربر برای دیدن درخواست‌های جدید مجبور است تک‌تک پروژه‌ها را باز کند.
  2. در موبایل، ناوبری فقط از طریق دکمه همبرگری (`MobileNavDrawer`) انجام می‌شود؛ در حالی که طبق بخش ۷ سند ۱.۴، موبایل باید نوار ناوبری پایین صفحه (حداکثر ۵ آیتم اصلی شامل گزینه «بیشتر») داشته باشد تا دسترسی با انگشت شست سریع باشد.
- **دستور اصلاح دقیق:**
  1. منوی دسکتاپ توسعه‌دهنده در `app-shell.tsx` را به این ساختار ارتقا بده (با نشانگر تعداد موارد باز روی «درخواست‌های کارفرما» و «اعلان‌ها»):
     - **نمای کلی** (`/dashboard`)
     - **پروژه‌ها** (`/projects`)
     - **کارهای من** (`/tasks`)
     - **درخواست‌های کارفرما** (`/requests` — صفحه تجمیعی درخواست‌ها و گفتگوهای منتظر پاسخ در همه پروژه‌ها)
     - **تقویم** (`/calendar` — نمای تجمیعی موعدها و نقاط عطف همه پروژه‌ها)
     - **گزارش‌ها** (`/reports` — گزارش‌های داخلی و خلاصه وضعیت پروژه‌ها)
     - **اعلان‌ها** (`/notifications`)
     - **تنظیمات** (`/settings`)
  2. در موبایل (`lg:hidden`) یک نوار ثابت پایین صفحه (`MobileBottomNav`) با ۵ آیتم قرار بده: **نمای کلی**، **پروژه‌ها**، **کارهای من**، **درخواست‌ها** و دکمه **بیشتر** (که همان Drawer کامل را باز می‌کند). به `main` در موبایل `pb-20` اضافه کن تا نوار پایین روی محتوا نیفتد.

#### ایراد UX-04: نبود جست‌وجوی سراسری با وجود نصب بودن `cmdk`
- **محل ایراد:** `src/components/ui/command.tsx` وجود دارد اما هیچ استفاده‌ای در `app-shell.tsx` نشده است.
- **دستور اصلاح دقیق:**
  - کامپوننت `GlobalSearchCommand` را در `src/components/app/global-search-command.tsx` بساز و دکمه آن را در بالای سایدبار دسکتاپ و هدر موبایل قرار بده (`جست‌وجوی سریع... Ctrl+K`).
  - با فشردن `Ctrl+K` (یا `Cmd+K`) مودال جست‌وجو باز شود و در پروژه‌ها، کارها، درخواست‌های کارفرما، اسناد، Releaseها و گفتگوهای مجاز کاربر جست‌وجو کند.

#### ایراد UX-05: شلوغی بصری و تعدد دکمه‌ها در هدر پروژه (`ProjectHeader`)
- **محل ایراد:** `src/components/app/project/project-header.tsx` خطوط ۸۰-۱۱۲.
- **چرا مشکل است؟** ۶ دکمه مختلف («افزودن کار»، «ثبت گزارش»، «گفت‌وگو»، «انتشار نسخه»، «دعوت کارفرما»، «کپی لینک پروژه») کنار هم ردیف شده‌اند که ۴ تای آن‌ها عملاً کار همان تب‌های پایین‌تر را تکرار می‌کنند و در لپ‌تاپ/تبلت به دو خط می‌شکنند.
- **دستور اصلاح دقیق:**
  - در هدر پروژه فقط **۲ دکمه اصلی** نگه دار:
    1. دکمه Primary: **«+ ثبت کار»**
    2. دکمه Secondary: **«ثبت گزارش هفتگی / روزانه»**
  - بقیه اقدامات («دعوت کارفرما»، «ثبت نسخه جدید»، «کپی لینک پروژه»، «تنظیمات پروژه») را داخل یک `DropdownMenu` تمیز با عنوان **«اقدامات بیشتر»** (آیکون `MoreHorizontal`) جمع کن.
  - نشانگر **«سلامت پروژه»** (`طبق برنامه` / `نیازمند توجه` / `در خطر تأخیر`) را مستقیماً کنار وضعیت پروژه در هدر نمایش بده.

#### ایراد UX-06: ساختار تب‌های داخل پروژه با نقشه نسخه ۱.۴ همخوان نیست
- **محل ایراد:** `src/components/app/project/project-tabs.tsx` خطوط ۳۳-۴۰.
- **وضعیت فعلی:** `خلاصه` | `کارها` | `گزارش پیشرفت` | `اسناد` | `گفت‌وگو و پیشنهادها` | `تقویم` + `ابزارهای توسعه‌دهنده`.
- **دستور اصلاح دقیق (طبق بخش ۹ سند ۱.۴):**
  تب‌های اصلی پروژه به این ۶ بخش استاندارد و واضح تبدیل شوند (با حفظ سازگاری کامل با لینک‌های قبلی `?tab=...`):
  1. **خلاصه** (`overview`) — سلامت پروژه، پیشرفت، موعد بعدی، کارهای مهم، آخرین گزارش.
  2. **کارها** (`tasks`) — شامل ۳ زیرنمای یکپارچه: **برد کانبان**، **فهرست** و **Backlog**.
  3. **نقشه راه و تقویم** (`roadmap` / سازگار با `calendar`) — نقاط عطف (Milestones)، Timeline هفتگی/ماهانه، وابستگی‌ها، Releaseها و تقویم شمسی.
  4. **درخواست‌ها و گفتگو** (`conversations` / سازگار با `ideas`) — مرکز درخواست‌های ساختاریافته کارفرما + موضوع‌های گفتگو و تأیید.
  5. **اسناد** (`documents`) — PRD، نقشه محصول، ساختار فنی و تاریخچه نسخه‌ها.
  6. **فعالیت و گزارش** (`logs`) — گزارش هفتگی سلامت، گزارش روزانه و Timeline رویدادها.
  - دکمه متمایز **«تنظیمات و GitHub»** (`settings` / `github`) همانند الان فقط برای توسعه‌دهنده در انتهای نوار تب‌ها باقی بماند.

### گروه C — ایرادات تجربه کاربری در مدیریت کارها (Tasks UX)

#### ایراد UX-07: باز شدن جزئیات کار در یک مدال کوچک و فقط‌خواندنی به‌جای پنل کناری (Side Panel)
- **محل ایراد:** `src/components/app/project/task-list.tsx` خطوط ۲۶۲-۴۰۸ و ۶۴۰-۷۷۰.
- **چرا مشکل است؟**
  1. کاربر برای دیدن یک کار روی عنوان کلیک می‌کند و یک `Dialog` فقط‌خواندنی باز می‌شود؛ اما برای ویرایش باید آن را ببندد و روی آیکون مداد کلیک کند تا یک `Dialog` دوم باز شود!
  2. در نسخه ۱.۴ که کار دارای زیرکار، چک‌لیست پذیرش، وابستگی، برچسب، نسخه هدف و کامیت است، مدال وسط صفحه جا ندارد و ارتباط چشمی کاربر با برد کانبان/لیست را قطع می‌کند.
- **دستور اصلاح دقیق:**
  - هر دو مدال «جزئیات» و «ویرایش» را در یک کامپوننت واحد **`TaskDetailSheet`** (`src/components/app/project/task-detail-sheet.tsx`) ادغام کن.
  - در دسکتاپ از `SheetContent` با `side="left"` و عرض `sm:max-w-2xl` (باز شدن از سمت چپ صفحه در چیدمان RTL) و در موبایل به‌صورت تمام‌صفحه/Bottom Sheet باز شود.
  - وضعیت، اولویت، نوع کار، موعد، نسخه هدف، بخش بزرگ (Epic) و پرچم «مسدود» مستقیماً از داخل همین پنل (برای توسعه‌دهنده) قابل تغییر باشند و برای کارفرما در حالت `readOnly` تمیز نمایش داده شوند.

#### ایراد UX-08: پریدن فیلترها، جست‌وجو و حالت نمایش با Refresh صفحه
- **محل ایراد:** `src/components/app/project/task-list.tsx` خطوط ۱۰۸-۱۱۲.
- **چرا مشکل است؟** وقتی توسعه‌دهنده فیلتر را روی «منتظر کارفرما» می‌گذارد و وضعیت یک کار را عوض می‌کند، `router.refresh()` اجرا می‌شود و یا اگر لینک صفحه را کپی کند، فیلترها در URL نیستند.
- **دستور اصلاح دقیق:**
  - حالت نمایش (`view=board|list|backlog`) و فیلترهای اصلی (`status`, `type`, `priority`, `q`, `filter`) را با `useSearchParams` و `router.replace(..., { scroll: false })` همگام کن و آخرین حالت نمایش (`board` یا `list`) را در `localStorage` هم نگه دار.

#### ایراد UX-09: تأخیر محسوس در تغییر وضعیت کار (نبود Optimistic UI)
- **محل ایراد:** `task-list.tsx` خط ۴۳۹ (`handleStatus`) و `my-tasks-board.tsx` خط ۱۲۵.
- **چرا مشکل است؟** پس از تغییر وضعیت، رابط کاربری منتظر رفت‌وبرگشت کامل Server Action و `router.refresh()` می‌ماند و هیچ بازخورد فوری روی کارت دیده نمی‌شود.
- **دستور اصلاح دقیق:**
  - در برد کانبان و لیست کارها از `useOptimistic` (یا state خوش‌بینانه محلی همراه با `useTransition`) استفاده کن تا کارت بلافاصله به ستون/وضعیت جدید منتقل شود، یک Toast کوتاه نمایش داده شود، و اگر سرور خطا برگرداند، کارت با انیمیشن به ستون قبلی برگردد و پیام خطای روشن نشان داده شود.

#### ایراد UX-10: لینک ناقص در صفحه «کارهای من» (`/tasks`)
- **محل ایراد:** `src/components/app/my-tasks-board.tsx` خطوط ۲۹۸ و ۳۴۸.
- **چرا مشکل است؟** دکمه «جزئیات» و لینک عنوان کار در صفحه `/tasks` به `/projects/${task.projectId}?tab=tasks` می‌روند، بدون اینکه پارامتر `&task=${task.id}` را بفرستند! در نتیجه کاربر وارد پروژه می‌شود اما آن کار مشخص باز یا هایلایت نمی‌شود.
- **دستور اصلاح دقیق:** لینک‌ها را به `/projects/${task.projectId}?tab=tasks&task=${task.id}` اصلاح کن تا به محض ورود، پنل جزئیات همان کار باز شود.

#### ایراد UX-11: نبود گزینه «لغوشده» در تغییر وضعیت صفحه «کارهای من»
- **محل ایراد:** `src/components/app/my-tasks-board.tsx` خط ۳۳۹.
- **چرا مشکل است؟** آرایه وضعیت‌ها به `["TODO", "IN_PROGRESS", "WAITING_CLIENT", "DONE"]` محدود شده و با وضعیت‌های داخل پروژه ناسازگار است.
- **دستور اصلاح دقیق:** از همان فهرست وضعیت‌های واحد در `src/lib/constants.ts` استفاده کن.

### گروه D — ایرادات تجربه کارفرما، درخواست‌ها و گزارش‌ها

#### ایراد UX-12: سردرگمی کارفرما بین «گفت‌وگو» و «پیشنهادها»
- **محل ایراد:** `src/app/(client)/client/projects/[id]/page.tsx` خطوط ۵۵۷-۶۱۳ و `ideas-tab.tsx`.
- **چرا مشکل است؟** کارفرما وقتی می‌خواهد یک باگ گزارش کند یا تغییر بخواهد، با دو بخش مبهم «گفت‌وگو و درخواست‌های تأیید» و «پیشنهادها» روبه‌رو می‌شود و در بخش پیشنهادها فقط یک فرم ۲فیلدی («عنوان» و «توضیح» + چک‌باکس فنی «خارج از توافق اولیه») می‌بیند. کارفرما اصلاً نمی‌داند چه چیزی داخل توافق اولیه بوده که خودش تیک «درخواست تغییر» را بزند!
- **دستور اصلاح دقیق:**
  1. در فرم ثبت درخواست کارفرما، چک‌باکس فنی «این مورد خارج از توافق اولیه است» را **از فرم کارفرما حذف کن**؛ تشخیص اینکه یک درخواست خارج از محدوده (Change Request) است یا خیر، وظیفه توسعه‌دهنده هنگام بررسی است، نه کارفرما.
  2. فرم کارفرما را به **«مرکز درخواست‌ها»** با ۵ انتخاب ساده و تصویری تبدیل کن:
     - 🐛 **گزارش مشکل (باگ)**
     - ✨ **قابلیت جدید**
     - 🔄 **تغییر در بخش فعلی**
     - ❓ **سؤال یا راهنمایی**
     - 📌 **مورد دیگر**
  3. بر اساس نوع انتخاب‌شده، فیلدهای راهنما تغییر کنند (طبق بخش ۲۰ سند ۱.۴).

#### ایراد UX-13: نبود دلیل رد/تعویق و نبود لینک به کارِ ساخته‌شده در کارت درخواست
- **محل ایراد:** `src/components/app/project/idea-row.tsx` و `src/lib/actions/ideas.ts`.
- **چرا مشکل است؟**
  1. وقتی توسعه‌دهنده یک پیشنهاد را «ردشده» می‌کند، هیچ فیلدی برای نوشتن دلیل وجود ندارد و کارفرما فقط برچسب قرمز «ردشده» می‌بیند.
  2. وقتی پیشنهاد به کار تبدیل می‌شود (`convertIdeaToTask`)، هیچ ارتباطی (`convertedTaskId`) بین درخواست و کار ایجادشده ذخیره نمی‌شود و کارفرما نمی‌تواند ببیند آن درخواست الان در چه وضعیتی است.
- **دستور اصلاح دقیق:**
  - فیلدهای `developerNote` و `convertedTaskId` را به مدل `Idea` اضافه کن.
  - هنگام تغییر وضعیت به «ردشده»، «برای آینده نگهداری شد» یا «نیازمند اطلاعات بیشتر»، نوشتن توضیح کوتاه برای کارفرما را نمایش بده.
  - پس از تبدیل به کار، لینک مستقیم کار و وضعیت فعلی آن را روی کارت درخواست نمایش بده.

#### ایراد UX-14: محاسبه نادرست سلامت پروژه (فقط خودکار و غیرقابل تنظیم توسط توسعه‌دهنده)
- **محل ایراد:** `src/lib/dashboard-helpers.ts` خطوط ۵۰-۱۲۸ (`computeProjectHealth`).
- **چرا مشکل است؟** اگر حتی ۱ کار کوچک ۱ روز از موعدش بگذرد، کل پروژه برچسب قرمز «عقب‌افتاده» می‌خورد، حتی اگر پروژه کلی طبق برنامه باشد. برعکس، گاهی هیچ کاری عقب نیفتاده اما پروژه به دلیل وابستگی خارجی در خطر است.
- **دستور اصلاح دقیق (طبق بخش ۲۶ سند ۱.۴):**
  - سلامت پروژه باید توسط توسعه‌دهنده قابل انتخاب باشد (`ON_TRACK`: طبق برنامه، `AT_RISK`: نیازمند توجه، `OFF_TRACK`: در خطر تأخیر) همراه با توضیح کوتاه وضعیت.
  - تابع `computeProjectHealth` فعلی را به‌عنوان **«پیشنهاد/هشدار هوشمند سیستم»** به توسعه‌دهنده نشان بده (مثلاً: *«هشدار سیستم: ۲ کار عقب‌افتاده وجود دارد؛ آیا وضعیت سلامت را به نیازمند توجه تغییر می‌دهید؟»*)، نه اینکه بدون اراده توسعه‌دهنده وضعیت رسمی پروژه را عوض کند.

#### ایراد UX-15: شلوغی صفحه اعلان‌ها و نبود فیلتر بر اساس پروژه و نوع رویداد
- **محل ایراد:** `src/app/(app)\notifications\page.tsx`.
- **چرا مشکل است؟** تمام اعلان‌ها در یک لیست ساده تا ۱۰۰ مورد بدون تفکیک پروژه، بدون فیلتر نوع رویداد و بدون گروه‌بندی روزانه («امروز»، «دیروز»، «این هفته») ردیف می‌شوند.
- **دستور اصلاح دقیق:**
  - فیلتر پروژه و فیلتر نوع اعلان (پیام و تأیید، درخواست کارفرما، تغییر وضعیت کار، گزارش و نسخه، یادآور موعد) را بالای صفحه اعلان‌ها اضافه کن.
  - اعلان‌ها را بر اساس روز دسته‌بندی کن و اعلان‌های تکراری روی یک آیتم واحد را گروه‌بندی نما.

---

## بخش چهارم: طراحی دقیق مدل داده و Migration افزایشی (Prisma Schema v1.4)

> **قاعده طلایی دیتابیس:** تمام تغییرات زیر **۱۰۰٪ افزایشی (Additive)** هستند. هیچ ستون یا جدولی حذف نمی‌شود و تمام ستون‌های جدید روی جداول موجود دارای `@default` یا `Nullable (?)` هستند تا رکوردهای فعلی در `db/custom.db` بدون کوچک‌ترین خطا حفظ شوند.

### ۱. تغییرات افزایشی روی مدل‌های موجود در `prisma/schema.prisma`

#### الف) مدل `User` — افزودن ترجیحات اعلان
```prisma
  // فیلد جدید در User (افزایشی):
  notificationPrefsJson String @default("{}")
```

#### ب) مدل `Project` — افزودن سلامت پروژه و برچسب‌های سطح پروژه
```prisma
  // فیلدهای جدید در Project (افزایشی):
  healthStatus      String    @default("ON_TRACK") // ON_TRACK | AT_RISK | OFF_TRACK | NO_UPDATE
  healthNote        String    @default("")
  healthUpdatedAt   DateTime?
  labelsJson        String    @default("[\"Frontend\",\"Backend\",\"UI\",\"Bug\",\"Urgent\"]")

  // روابط جدید در Project:
  milestones        Milestone[]
  projectUpdates    ProjectUpdate[]
  savedViews        SavedView[]
  automationRules   AutomationRule[]
```

#### ج) مدل `Task` — ارتقا به Work Item کامل (با حفظ تمام فیلدهای قبلی)
```prisma
  // فیلدهای جدید در Task (همگی با پیش‌فرض ایمن):
  type              String    @default("TASK")     // TASK | BUG | FEATURE | SUBTASK | EPIC
  position          Int       @default(0)          // ترتیب در ستون کانبان یا Backlog
  startDate         DateTime?                      // تاریخ شروع برای Timeline
  estimateSize      String    @default("")         // "" | "SMALL" | "MEDIUM" | "LARGE"
  labelsJson        String    @default("[]")       // آرایه JSON از برچسب‌ها
  checklistJson     String    @default("[]")       // [{ id, text, done }] شرایط انجام (Acceptance Criteria)
  isBlocked         Boolean   @default(false)      // پرچم مسدود بودن (جدا از status)
  blockedReason     String    @default("")         // علت مسدود بودن
  timeSpentMinutes  Int       @default(0)          // مجموع زمان ثبت‌شده (دقیقه)
  timeLogJson       String    @default("[]")       // [{ id, minutes, note, date, createdAt }]
  timeVisibleClient Boolean   @default(false)      // نمایش زمان صرف‌شده به کارفرما

  // کلیدهای خارجی اختیاری جدید در Task:
  parentTaskId      String?                        // برای SUBTASK (اشاره به کار والد)
  epicId            String?                        // اشاره به Task از نوع EPIC
  targetReleaseId   String?                        // نسخه هدف (Release)
  milestoneId       String?                        // نقطه عطف (Milestone)

  // روابط جدید در Task:
  parentTask        Task?       @relation("TaskSubtasks", fields: [parentTaskId], references: [id], onDelete: SetNull)
  subtasks          Task[]      @relation("TaskSubtasks")
  epic              Task?       @relation("EpicTasks", fields: [epicId], references: [id], onDelete: SetNull)
  epicChildren      Task[]      @relation("EpicTasks")
  targetRelease     Release?    @relation("ReleaseTasks", fields: [targetReleaseId], references: [id], onDelete: SetNull)
  milestone         Milestone?  @relation("MilestoneTasks", fields: [milestoneId], references: [id], onDelete: SetNull)
  outgoingLinks     TaskLink[]  @relation("TaskLinkSource")
  incomingLinks     TaskLink[]  @relation("TaskLinkTarget")
  sourceIdeas       Idea[]      @relation("IdeaConvertedTask")

  @@index([projectId, status, position])
  @@index([parentTaskId])
  @@index([epicId])
  @@index([targetReleaseId])
  @@index([milestoneId])
```

> **نکته مهم درباره فیلدهای موجود `Task`:**  
> - فیلد موجود `isPrivate` همان مفهوم `!clientVisible` است (`isPrivate: false` یعنی نمایش برای کارفرما روشن است). **فیلد تکراری `clientVisible` نساز**؛ در UI همان `isPrivate` را به شکل یک `Switch` واضح با عنوان «نمایش برای کارفرما» نمایش بده (وقتی روشن است `isPrivate = false`).
> - مقادیر مجاز `status` در کد به این ۷ مقدار گسترش می‌یابد:
>   - `BACKLOG` («برنامه‌ریزی‌نشده») — جدید
>   - `TODO` («آماده شروع» — قبلاً «انجام‌نشده» بود؛ تمام رکوردهای `TODO` فعلی بدون نیاز به تغییر داده با برچسب جدید «آماده شروع» نمایش داده می‌شوند)
>   - `IN_PROGRESS` («در حال انجام»)
>   - `WAITING_CLIENT` («منتظر کارفرما»)
>   - `REVIEW` («در حال بررسی») — جدید
>   - `DONE` («انجام‌شده»)
>   - `CANCELED` («لغوشده»)
> - مقادیر مجاز `priority` در کد به ۳ سطح گسترش می‌یابد:
>   - `NORMAL` («عادی»)
>   - `IMPORTANT` («بالا» — حفظ کلید `IMPORTANT` برای سازگاری کامل با داده‌های قبلی)
>   - `URGENT` («فوری») — جدید

#### د) مدل `Idea` — ارتقا به مرکز درخواست‌های کارفرما (Request Center)
```prisma
  // فیلدهای جدید در Idea (افزایشی):
  requestType       String    @default("FEATURE")  // BUG | FEATURE | CHANGE | QUESTION | OTHER
  detailsJson       String    @default("{}")       // فیلدهای ساختاریافته فرم (expected, steps, urgency, neededByDate, ...)
  developerNote     String    @default("")         // پاسخ/توضیح تصمیم توسعه‌دهنده (دلیل رد، سؤال تکمیلی، توضیح تعویق)
  clientReply       String    @default("")         // پاسخ تکمیلی کارفرما در وضعیت NEEDS_INFO
  convertedTaskId   String?                        // پیوند به کار ایجادشده پس از تبدیل

  convertedTask     Task?     @relation("IdeaConvertedTask", fields: [convertedTaskId], references: [id], onDelete: SetNull)
```
- وضعیت‌های مجاز `Idea.status` در `src/lib/constants.ts`:
  - `NEW` («جدید»)
  - `REVIEWING` («در حال بررسی»)
  - `NEEDS_INFO` («نیازمند اطلاعات بیشتر») — جدید
  - `ACCEPTED` («پذیرفته‌شده»)
  - `DEFERRED` («برای آینده نگهداری شد») — جدید
  - `REJECTED` («ردشده»)
  - `CONVERTED` («تبدیل‌شده به کار»)

#### هـ) مدل `Release` — تکمیل برنامه‌ریزی نسخه
```prisma
  // فیلدهای جدید در Release (افزایشی):
  targetDate        DateTime?                      // تاریخ هدف انتشار
  clientSummary     String    @default("")         // متن خلاصه و غیرفنی برای کارفرما

  // رابطه جدید در Release:
  tasks             Task[]    @relation("ReleaseTasks")
```
- وضعیت‌های مجاز `Release.status`:
  - `DRAFT` («برنامه‌ریزی‌شده / پیش‌نویس»)
  - `READY` («آماده انتشار») — جدید
  - `PUBLISHED` («منتشرشده»)

---

### ۲. مدل‌های جدید در `prisma/schema.prisma`

```prisma
model TaskLink {
  id           String   @id @default(cuid())
  projectId    String
  sourceTaskId String
  targetTaskId String
  type         String   @default("BLOCKS") // BLOCKS (source پیش‌نیاز target است) | RELATES_TO
  createdAt    DateTime @default(now())

  sourceTask   Task     @relation("TaskLinkSource", fields: [sourceTaskId], references: [id], onDelete: Cascade)
  targetTask   Task     @relation("TaskLinkTarget", fields: [targetTaskId], references: [id], onDelete: Cascade)

  @@unique([sourceTaskId, targetTaskId])
  @@index([projectId])
  @@index([targetTaskId])
}

model Milestone {
  id          String    @id @default(cuid())
  projectId   String
  title       String
  description String    @default("")
  dueDate     DateTime?
  status      String    @default("PLANNED") // PLANNED | IN_PROGRESS | COMPLETED
  isPrivate   Boolean   @default(false)     // false = قابل مشاهده برای کارفرما
  position    Int       @default(0)
  createdAt   DateTime  @default(now())
  updatedAt   DateTime  @updatedAt

  project     Project   @relation(fields: [projectId], references: [id], onDelete: Cascade)
  tasks       Task[]    @relation("MilestoneTasks")

  @@index([projectId])
}

model ProjectUpdate {
  id              String    @id @default(cuid())
  projectId       String
  createdById     String
  health          String    @default("ON_TRACK") // ON_TRACK | AT_RISK | OFF_TRACK
  title           String    @default("")
  summary         String
  completedItems  String    @default("")
  inProgressItems String    @default("")
  nextSteps       String    @default("")
  blockers        String    @default("")
  clientNeeds     String    @default("")
  deadlineNote    String    @default("")
  isPublished     Boolean   @default(false)
  publishedAt     DateTime?
  editHistoryJson String    @default("[]") // نگهداری نسخه‌های قبلی پس از ویرایش گزارش منتشرشده
  createdAt       DateTime  @default(now())
  updatedAt       DateTime  @updatedAt

  project         Project   @relation(fields: [projectId], references: [id], onDelete: Cascade)

  @@index([projectId, isPublished])
}

model SavedView {
  id          String   @id @default(cuid())
  userId      String
  projectId   String?
  title       String
  viewType    String   @default("BOARD") // BOARD | LIST | BACKLOG | MY_TASKS
  filtersJson String   @default("{}")
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  project     Project? @relation(fields: [projectId], references: [id], onDelete: Cascade)

  @@index([userId, projectId])
}

model AutomationRule {
  id            String    @id @default(cuid())
  projectId     String
  ruleKey       String    // DUE_SOON_24H | TASK_OVERDUE | NEW_CLIENT_REQUEST | CLIENT_REPLIED | TASK_WAITING_CLIENT | TASK_COMPLETED | MILESTONE_NEAR | WEEKLY_UPDATE_REMINDER
  enabled       Boolean   @default(true)
  lastRunAt     DateTime?
  lastResult    String    @default("")
  lastDedupeKey String    @default("")
  createdAt     DateTime  @default(now())
  updatedAt     DateTime  @updatedAt

  project       Project   @relation(fields: [projectId], references: [id], onDelete: Cascade)

  @@unique([projectId, ruleKey])
  @@index([projectId])
}
```

### ۳. تشریفات اجباری اجرای Migration در فاز یک
1. ابتدا با اسکریپت موجود پروژه از دیتابیس فعال بکاپ بگیر:
   `python3 scripts/backup-db.py` (یا کپی مستقیم `db/custom.db` به `prisma/backups/pre-v1.4.db`).
2. شمارش رکوردهای فعلی (`User`, `Project`, `Task`, `Idea`, `Conversation`, `DailyLog`, `Document`) را ثبت کن.
3. یک فایل Migration افزایشی جدید در `prisma/migrations/20261204000000_v1_4_work_management/migration.sql` بساز که فقط شامل دستورات `ALTER TABLE ... ADD COLUMN` و `CREATE TABLE` و `CREATE INDEX` باشد (بدون هیچ `DROP TABLE` یا `RedefineTables` مخرب).
4. با `bun x prisma migrate deploy` و `bun x prisma generate` اعمال کن و دوباره شمارش رکوردها را تطبیق بده تا ۱۰۰٪ برابر قبل باشد.

---

## بخش پنجم: قوانین حیاتی منطق دامنه (Business Logic Rules)

ایجنت باید این ۴ قانون محاسباتی را در `src/lib/access.ts`، `src/lib/dashboard-helpers.ts` و `src/lib/workflow-helpers.ts` پیاده و با تست واحد (`*.test.ts`) قفل کند:

### قانون ۱: فرمول دقیق محاسبه درصد پیشرفت پروژه (جلوگیری از دوباره‌شماری)
یک کار (`Task`) فقط و فقط زمانی در محاسبه درصد پیشرفت کل پروژه شمرده می‌شود که **هر ۴ شرط زیر** برقرار باشد:
1. `task.status !== "CANCELED"` (لغوشده نباشد)
2. `task.type !== "EPIC"` (بخش بزرگ خودش کار اجرایی نیست؛ فرزندانش شمرده می‌شوند)
3. `task.type !== "SUBTASK" && task.parentTaskId === null` (زیرکارها جداگانه دوباره شمرده نشوند)
4. در نمای کارفرما: `task.isPrivate === false` (کارهای خصوصی وارد درصد کارفرما نشوند)

- **فرمول درصد پروژه:**  
  `doneCount = countableTasks.filter(t => t.status === "DONE").length`  
  `totalCount = countableTasks.length`  
  اگر `totalCount === 0`، خروجی `null` است و متن **«هنوز کاری برای محاسبه ثبت نشده»** نمایش داده می‌شود (نه `۰٪`).
- **توضیح شفاف کنار درصد:** همیشه عبارت `«X کار تکمیل‌شده از Y کار اصلی (بدون احتساب زیرکارها و کارهای لغوشده)»` نمایش داده شود.
- **فرمول درصد تکمیل یک Epic:** فقط کارهای مستقیم متصل به همان Epic (`epicId === epic.id` و `status !== "CANCELED"` و `parentTaskId === null`) شمرده شوند.

### قانون ۲: جلوگیری از چرخه وابستگی (Cycle Detection در `TaskLink`)
در `createTaskLink(projectId, sourceTaskId, targetTaskId, type)`:
1. اگر `sourceTaskId === targetTaskId` → خطا: *«یک کار نمی‌تواند پیش‌نیاز خودش باشد.»*
2. اگر `type === "BLOCKS"` (یعنی `source` باید قبل از `target` انجام شود)، قبل از درج در دیتابیس، گراف یال‌های `BLOCKS` پروژه را از `targetTaskId` با BFS/DFS پیمایش کن؛ اگر به `sourceTaskId` رسیدی → خطا: *«این ارتباط باعث ایجاد چرخه وابستگی می‌شود (کار مقصد خودش مستقیم یا غیرمستقیم پیش‌نیاز این کار است).»*
3. یک کار دارای پیش‌نیازِ انجام‌نشده (`sourceTask.status !== "DONE" && sourceTask.status !== "CANCELED"`) به‌طور خودکار در UI نشان **«منتظر پیش‌نیاز»** می‌گیرد.

### قانون ۳: قانون تکمیل کارِ دارای زیرکار فعال
وقتی توسعه‌دهنده وضعیت یک کار اصلی را به `DONE` تغییر می‌دهد، اگر آن کار زیرکار فعالی دارد که هنوز `DONE` یا `CANCELED` نشده است:
- اگر از UI تغییر می‌دهد: یک هشدار واضح نشان بده (*«این کار هنوز X زیرکار ناتمام دارد. آیا می‌خواهید کار اصلی و زیرکارهایش را انجام‌شده علامت بزنید یا فقط کار اصلی تکمیل شود؟»*).

### قانون ۴: جلوگیری از تبدیل تکراری درخواست کارفرما به کار
در `convertIdeaToTask`:
- اگر `idea.status === "CONVERTED"` یا `idea.convertedTaskId !== null` بود، عملیات را متوقف کن و پیام بده: *«این درخواست قبلاً به کار تبدیل شده است.»*
- در هنگام تبدیل، توسعه‌دهنده بتواند **نوع کار مقصد** (`FEATURE`، `BUG` یا `TASK`) و **مقصد قرارگیری** (`BACKLOG` یا `TODO`) را انتخاب کند و شناسه کار جدید در `idea.convertedTaskId` ذخیره شود.

---

## بخش ششم: استاندارد طراحی رابط کاربری و سیستم بصری نسخه ۱.۴

### ۱. پالت رنگی و توکن‌های معنایی (Semantic Tokens)
رنگ‌های برند در `src/app/globals.css` (`#53046c` بنفش بیدار و `#d3a558` طلایی بیدار) حفظ می‌شوند. برای انواع کار و وضعیت‌ها از این نشانه‌های ثابت (آیکون + رنگ + متن فارسی) استفاده شود تا هیچ وضعیتی فقط وابسته به رنگ نباشد:

| مفهوم | کلید | برچسب فارسی | آیکون Lucide | استایل Badge پیشنهادی |
|---|---|---|---|---|
| نوع: کار | `TASK` | کار | `CheckSquare` | `bg-slate-100 text-slate-700 border-slate-200` |
| نوع: باگ | `BUG` | باگ | `Bug` | `bg-rose-50 text-rose-700 border-rose-200` |
| نوع: قابلیت جدید | `FEATURE` | قابلیت جدید | `Sparkles` | `bg-brand-soft text-brand-primary border-brand-primary/20` |
| نوع: زیرکار | `SUBTASK` | زیرکار | `CornerDownLeft` | `bg-slate-50 text-slate-600 border-slate-200` |
| نوع: بخش بزرگ | `EPIC` | بخش بزرگ | `Layers` | `bg-amber-50 text-amber-800 border-amber-300` |
| وضعیت: برنامه‌ریزی‌نشده | `BACKLOG` | برنامه‌ریزی‌نشده | `Inbox` | `bg-slate-100 text-slate-600 border-slate-200 border-dashed` |
| وضعیت: آماده شروع | `TODO` | آماده شروع | `Circle` | `bg-slate-100 text-slate-700 border-slate-200` |
| وضعیت: در حال انجام | `IN_PROGRESS` | در حال انجام | `Timer` | `bg-brand-soft text-brand-primary border-brand-primary/20` |
| وضعیت: منتظر کارفرما | `WAITING_CLIENT` | منتظر کارفرما | `UserClock` / `Hourglass` | `bg-amber-50 text-amber-800 border-amber-200` |
| وضعیت: در حال بررسی | `REVIEW` | در حال بررسی | `Eye` | `bg-sky-50 text-sky-700 border-sky-200` |
| وضعیت: انجام‌شده | `DONE` | انجام‌شده | `CheckCircle2` | `bg-emerald-50 text-emerald-700 border-emerald-200` |
| وضعیت: لغوشده | `CANCELED` | لغوشده | `XCircle` | `bg-rose-50 text-rose-600 border-rose-200` |
| پرچم: مسدودشده | `isBlocked` | مسدود | `OctagonAlert` | `bg-rose-600 text-white` (نشان برجسته روی کارت) |
| اولویت: عادی | `NORMAL` | عادی | `Minus` | `text-slate-600` |
| اولویت: بالا | `IMPORTANT` | بالا | `ArrowUp` | `text-amber-700 font-medium` |
| اولویت: فوری | `URGENT` | فوری | `Flame` | `bg-rose-50 text-rose-700 border-rose-200 font-semibold` |

### ۲. مشخصات دقیق برد کانبان (`task-kanban-board.tsx`)
- **ستون‌های پیش‌فرض برد اجرایی:**
  1. ` آماده شروع` (`TODO`)
  2. `در حال انجام` (`IN_PROGRESS`)
  3. `منتظر کارفرما` (`WAITING_CLIENT`)
  4. `در حال بررسی` (`REVIEW`)
  5. `انجام‌شده` (`DONE`)
  *(کارهای `BACKLOG` در زیرتب «Backlog» هستند و با یک دکمه «انتقال به آماده شروع» وارد برد می‌شوند؛ گزینه «نمایش ستون برنامه‌ریزی‌نشده در برد» نیز به‌صورت Toggle بالای برد وجود داشته باشد).*
- **پیاده‌سازی Drag & Drop بدون پیچیدگی اضافی:**
  - استفاده از HTML5 Drag & Drop استاندارد همراه با استایل واضح Drop Zone (`ring-2 ring-primary/40 bg-brand-soft/30`) **و حتماً** یک منوی سریع تغییر وضعیت (`Select` یا `DropdownMenu`) روی هر کارت تا در موبایل، صفحه‌کلید و دستگاه‌های لمسی بدون نیاز به Drag کار کند.
- **محتوای روی هر کارت کانبان (حداکثر ۴ خط، بدون شلوغی):**
  - سطر اول: نشان نوع کار (`باگ` / `قابلیت` / `کار`) + نشان اولویت (اگر `بالا` یا `فوری` است) + منوی تغییر سریع وضعیت.
  - سطر دوم: عنوان کار (کلیک = باز شدن `TaskDetailSheet`).
  - سطر سوم (در صورت وجود): برچسب بخش بزرگ (`Epic`) + برچسب‌های کار (حداکثر ۲ تگ + `+N`) + پیشرفت زیرکارها/چک‌لیست (`۲/۴`).
  - سطر چهارم: موعد شمسی (قرمز در صورت عقب‌افتادگی) + آیکون نمایش برای کارفرما (`Eye` / `Lock`) + نشان قرمز **«مسدود»** یا نارنجی **«منتظر پیش‌نیاز»** در صورت وجود.
- **دکمه افزودن سریع پایین هر ستون:** دکمه `+ افزودن کار در این ستون` که دیالوگ ساخت کار را با وضعیت پیش‌فرض همان ستون باز می‌کند.

---

## بخش هفتم: برنامه اجرایی فازبه‌فاز (Implementation Roadmap برای ایجنت)

> **دستور به ایجنت:** فازها را دقیقاً به ترتیب زیر اجرا کن. در پایان هر فاز گزارش بده و منتظر تأیید مالک محصول بمان.

---

### فاز ۱ (P0): زیرساخت دیتابیس v1.4، رفع ایرادات پایه RTL/UI و مدیریت کارها (Kanban + List + Side Panel)

**هدف فاز ۱:** اصلاح ایرادات پایه رابط کاربری (RTL دیالوگ‌ها، انتخاب‌گر تاریخ شمسی)، اجرای Migration افزایشی دیتابیس، و تحویل تجربه کامل مدیریت کارها (برد کانبان، نمای فهرستی، فیلترهای سریع URL-synced و پنل جزئیات کناری).

#### گام‌های اجرایی فاز ۱:
1. **بکاپ و Migration افزایشی:**
   - تهیه بکاپ از `db/custom.db`.
   - اعمال تغییرات افزایشی `prisma/schema.prisma` (طبق بخش چهارم این سند) و اجرای `prisma migrate deploy` + `prisma generate`.
   - اطمینان از صفر بودن تغییر در تعداد رکوردهای موجود.
2. **اصلاح کامپوننت‌های پایه UI و RTL (ایرادات UX-01 و UX-02):**
   - اصلاح `src/components/ui/dialog.tsx` و `src/components/ui/sheet.tsx` (انتقال دکمه بستن به `left-4`، راست‌چین کردن هدر دیالوگ در دسکتاپ).
   - ساخت `src/components/app/jalali-date-picker.tsx` و جایگزینی `<Input type="date">` در فرم‌های ساخت/ویرایش کار و پروژه.
3. **به‌روزرسانی ثابت‌ها و اکشن‌های کار (`src/lib/constants.ts` و `src/lib/actions/tasks.ts`):**
   - افزودن `TASK_TYPE` (`TASK`, `BUG`, `FEATURE`, `SUBTASK`, `EPIC`)، تکمیل `TASK_STATUS` (افزودن `BACKLOG`, `REVIEW`) و `TASK_PRIORITY` (افزودن `URGENT`) و `TASK_ESTIMATE_SIZE` (`SMALL`, `MEDIUM`, `LARGE`).
   - به‌روزرسانی `createTask`, `updateTask`, `updateTaskStatus` و افزودن اکشن‌های `reorderTasks` (برای حفظ ترتیب کارت‌ها پس از Refresh)، `toggleTaskBlocked` و `updateTaskChecklist`.
4. **ساخت کامپوننت‌های جدید مدیریت کار در `src/components/app/project/`:**
   - `task-kanban-board.tsx`: برد کانبان با ستون‌های وضعیت، شمارنده هر ستون، Drag & Drop، منوی تغییر وضعیت روی کارت، Optimistic UI و بازگشت خودکار در صورت خطای سرور.
   - `task-table-view.tsx`: نمای جدولی دسکتاپ با ستون‌های قابل مرتب‌سازی (عنوان، نوع، وضعیت، اولویت، موعد، بخش بزرگ، نسخه هدف) و انتخاب چند کار برای تغییر گروهی وضعیت یا برچسب (بدون حذف گروهی!) + تبدیل خودکار به کارت فشرده در موبایل.
   - `task-detail-sheet.tsx`: پنل جزئیات کشویی از سمت چپ (`Sheet`) شامل ویرایش درجا، شرایط انجام (Acceptance Criteria قابل تیک زدن)، علت مسدود بودن، کامیت‌های مرتبط و گفتگوهای مرتبط.
   - بازطراحی `tasks-tab.tsx`: نوار ابزار یکپارچه شامل سوییچر نما (`برد کانبان` | `فهرست` | `Backlog`)، جست‌وجو، فیلترهای سریع یک‌کلیکی (`همه کارها`، `عقب‌افتاده`، `منتظر کارفرما`، `مسدودشده`، `باگ‌ها`، `انجام‌شده`) همگام با URL.
   - اصلاح لینک‌های صفحه `/tasks` (`my-tasks-board.tsx` — ایرادات UX-10 و UX-11).

**معیار پذیرش (DoD) فاز ۱:**
- ساخت کار معمولی، باگ و قابلیت جدید با تاریخ شمسی کار کند.
- جابه‌جایی کارت در برد کانبان با Drag & Drop و با منوی کارت کار کند و پس از Refresh صفحه، وضعیت و ترتیب حفظ شود.
- در صورت خطای سرور، کارت به ستون قبلی برگردد و Toast خطا نمایش داده شود.
- کلیک روی هر کار، پنل جزئیات کناری (`Sheet`) را بدون پرش صفحه باز کند.
- دکمه بستن (`X`) در هیچ دیالوگ یا شیتی روی عنوان فارسی نیفتد.

---

### فاز ۲ (P0): Backlog، بخش بزرگ (Epic)، زیرکار (Subtask)، برچسب‌ها، اتصال Release و فرمول دقیق پیشرفت

**هدف فاز ۲:** سازمان‌دهی کارهای بزرگ و برنامه‌ریزی‌نشده، اتصال کارها به نسخه هدف (Release) و اصلاح فرمول محاسبه پیشرفت پروژه برای جلوگیری از دوباره‌شماری.

#### گام‌های اجرایی فاز ۲:
1. **نمای Backlog (`src/components/app/project/task-backlog-view.tsx`):**
   - نمایش همه کارهای با وضعیت `BACKLOG` (برنامه‌ریزی‌نشده).
   - مرتب‌سازی دستی با Drag & Drop و دکمه‌های بالا/پایین.
   - دکمه یک‌کلیکی **«انتقال به آماده شروع»** (`TODO`) برای وارد کردن کار به برد اجرایی.
   - امکان اتصال سریع کار در Backlog به یک «بخش بزرگ (Epic)» یا «نسخه هدف (Release)».
2. **بخش بزرگ (`Epic / Group`) و زیرکار (`Subtask`):**
   - در تب کارها، افزودن نوار/بخش **«بخش‌های بزرگ پروژه (Epics)»** با کارت‌های خلاصه هر Epic (عنوان، موعد هدف، تعداد کارهای زیرمجموعه، نوار پیشرفت اختصاصی Epic و فیلتر کردن برد بر اساس آن Epic).
   - در `task-detail-sheet.tsx`، افزودن بخش **«زیرکارها»** برای کارهای غیرزیرکار (`parentTaskId === null`)؛ امکان افزودن سریع زیرکار فقط با عنوان و تغییر وضعیت مستقل آن.
   - اعمال قانون محدودیت یک سطح زیرکار (زیرکار خودش نتواند زیرکار داشته باشد) و هشدار هنگام تکمیل کار اصلی دارای زیرکار باز.
3. **برچسب‌های پروژه و اتصال به Release:**
   - مدیریت برچسب‌های پروژه (`Project.labelsJson`) و انتخاب چند برچسب روی هر کار.
   - ارتقای دیالوگ و لیست Releaseها (`release-create-dialog.tsx` و `release-list.tsx`): افزودن `targetDate`، وضعیت `READY` (آماده انتشار)، نمایش فهرست کارهای متصل به آن Release به تفکیک `قابلیت جدید` / `اصلاح باگ` / `کار` و درصد تکمیل کارهای آن نسخه.
4. **اصلاح فرمول پیشرفت و افزودن تست واحد:**
   - به‌روزرسانی `getTaskProgress` در `src/lib/access.ts` و `getClientProgressDisplay` در `src/lib/dashboard-helpers.ts` و محاسبات `dashboard/page.tsx` تا `EPIC` و `SUBTASK` دوباره‌شماری نشوند.
   - افزودن تست در `src/lib/dashboard-helpers.test.ts` برای اثبات عدم دوباره‌شماری Epic و Subtask.

**معیار پذیرش (DoD) فاز ۲:**
- ساخت یک Epic با ۳ کار فرزند و ۲ زیرکار: درصد پروژه فقط بر اساس ۳ کار اصلی محاسبه شود، نه ۶ مورد.
- درصد تکمیل هر Epic و هر Release به‌درستی از روی کارهای متصل محاسبه و نمایش داده شود.
- کارها در Backlog قابل مرتب‌سازی دستی و انتقال یک‌کلیکی به برد باشند.

---

### فاز ۳ (P0): مرکز درخواست‌های کارفرما (Request Center) و گردش کار مدیریت تغییرات

**هدف فاز ۳:** تبدیل بخش ساده «پیشنهادها» به یک مرکز درخواست ساختاریافته و شفاف برای کارفرما و توسعه‌دهنده (گسترش مدل `Idea` بدون ساخت جدول موازی).

#### گام‌های اجرایی فاز ۳:
1. **بازطراحی فرم ثبت درخواست (`src/components/app/project/idea-row.tsx` / `request-create-dialog.tsx`):**
   - انتخاب نوع درخواست در ۵ دسته: **گزارش مشکل (`BUG`)**، **قابلیت جدید (`FEATURE`)**، **تغییر در قابلیت فعلی (`CHANGE`)**، **سؤال (`QUESTION`)**، **مورد دیگر (`OTHER`)**.
   - نمایش فیلدهای پویا بر اساس نوع (برای باگ: *اتفاقی که افتاده، انتظار کارفرما، مراحل بازتولید، میزان اهمیت*؛ برای قابلیت/تغییر: *نیازی که برطرف می‌کند، نتیجه مطلوب، تاریخ موردنیاز* — ذخیره در `detailsJson`).
   - حذف چک‌باکس فنی «درخواست تغییر» از فرم کارفرما (نگهداری آن فقط در پنل مدیریت توسعه‌دهنده).
2. **گردش کار ۷وضعیتی درخواست در `src/lib/actions/ideas.ts` و `idea-row.tsx`:**
   - پشتیبانی از وضعیت‌های: `جدید` (`NEW`)، `در حال بررسی` (`REVIEWING`)، `نیازمند اطلاعات بیشتر` (`NEEDS_INFO`)، `پذیرفته‌شده` (`ACCEPTED`)، `برای آینده نگهداری شد` (`DEFERRED`)، `ردشده` (`REJECTED`)، `تبدیل‌شده به کار` (`CONVERTED`).
   - وقتی توسعه‌دهنده وضعیت را به `NEEDS_INFO`، `DEFERRED` یا `REJECTED` تغییر می‌دهد، کادر ثبت **«توضیح یا پرسش توسعه‌دهنده»** (`developerNote`) نمایش داده شود و برای کارفرما اعلان برود.
   - وقتی درخواست در وضعیت `NEEDS_INFO` است، کارفرما دکمه و کادر واضح **«ارسال توضیحات تکمیلی»** (`clientReply`) روی همان کارت داشته باشد که با ثبت آن، وضعیت به `REVIEWING` برمی‌گردد و به توسعه‌دهنده اعلان می‌دهد.
3. **تبدیل کنترل‌شده به کار با حفظ پیوند دوطرفه:**
   - در دیالوگ «تبدیل به کار»، توسعه‌دهنده نوع کار (`BUG` / `FEATURE` / `TASK`)، اولویت و مقصد (`BACKLOG` یا `TODO`) را انتخاب کند (با امکان کمک گرفتن از Gemini برای تبدیل درخواست مبهم به شرح کار و چک‌لیست پذیرش).
   - ذخیره `convertedTaskId` روی درخواست و نمایش وضعیت زنده کارِ مرتبط به کارفرما (مثلاً: *«تبدیل‌شده به کار: اصلاح فرم پرداخت — وضعیت فعلی: در حال انجام»*).
4. **صفحه تجمیعی «درخواست‌های کارفرما» در منوی اصلی توسعه‌دهنده (`/requests`):**
   - ساخت صفحه `src/app/(app)/requests/page.tsx` که تمام درخواست‌های باز و گفتگوهای منتظر پاسخ کارفرما را از همه پروژه‌ها یکجا به توسعه‌دهنده نشان می‌دهد.

**معیار پذیرش (DoD) فاز ۳:**
- کارفرما بتواند با فرم ساختاریافته هم باگ و هم قابلیت جدید ثبت کند.
- چرخه «درخواست اطلاعات بیشتر توسط توسعه‌دهنده ← پاسخ کارفرما ← قبول و تبدیل به کار» کامل کار کند و پیوند به کار حفظ شود.
- تبدیل تکراری یک درخواست به چند کار مسدود باشد.

---

### فاز ۴ (P1): نقشه راه (Roadmap / Timeline)، نقاط عطف (Milestones) و وابستگی کارها (Dependencies)

**هدف فاز ۴:** نمایش مسیر زمانی پروژه، نقاط عطف تحویل و زنجیره پیش‌نیازها برای تشخیص موانع.

#### گام‌های اجرایی فاز ۴:
1. **مدیریت نقاط عطف (`src/lib/actions/milestones.ts` و `src/components/app/project/milestone-manager.tsx`):**
   - ساخت، ویرایش و تغییر وضعیت Milestone (`برنامه‌ریزی‌شده`، `در حال انجام`، `تکمیل‌شده` + تشخیص خودکار `عقب‌افتاده` اگر از `dueDate` گذشته و تکمیل نشده).
   - سوییچ «نمایش برای کارفرما» (`!isPrivate`) و محاسبه درصد کارهای متصل به هر Milestone.
2. **مدیریت وابستگی کارها (`src/lib/actions/task-links.ts`):**
   - افزودن و حذف رابطه `BLOCKS` («پیش‌نیاز این کار است») و `RELATES_TO` («مرتبط با») در پنل جزئیات کار (`task-detail-sheet.tsx`).
   - پیاده‌سازی الگوریتم تشخیص چرخه (Cycle Detection) سمت سرور و هشدار ناسازگاری تاریخ (وقتی موعد کار پیش‌نیاز دیرتر از موعد کار وابسته است).
   - نمایش نشان نارنجی **«منتظر پیش‌نیاز: [عنوان کار A]»** روی کارت کار B تا زمانی که کار A انجام نشده است.
3. **نمای نقشه راه و تقویم (`src/components/app/project/roadmap-tab.tsx`):**
   - ادغام هوشمند با تب تقویم فعلی: بالای تب دو حالت **«نقشه راه (Timeline)»** و **«تقویم ماهانه شمسی»** قرار گیرد.
   - در حالت **نقشه راه دسکتاپ**: محور زمان شمسی (قابل سوییچ بین نمای هفتگی و ماهانه) که روی آن بخش‌های بزرگ (Epics)، نقاط عطف (Milestones)، نسخه‌ها (Releases) و کارهای زمان‌دار همراه با نشان وابستگی و تأخیر نمایش داده می‌شوند.
   - در **موبایل**: به‌طور خودکار نمای فهرستی زمان‌بندی‌شده (گروه‌بندی بر اساس نقطه عطف و ماه شمسی) بدون اسکرول افقی سنگین نمایش داده شود.
   - صفحه تجمیعی `/calendar` در منوی اصلی برای دیدن موعدها و نقاط عطف تمام پروژه‌ها.

**معیار پذیرش (DoD) فاز ۴:**
- ساخت Milestone و اتصال چند کار به آن و مشاهده در Timeline.
- ثبت رابطه «کار A پیش‌نیاز کار B است»، نمایش نشان «منتظر پیش‌نیاز» روی B، و مسدود شدن ثبت رابطه معکوس «B پیش‌نیاز A است» با پیام خطای فارسی واضح.

---

### فاز ۵ (P1): نشانگر سلامت پروژه، گزارش هفتگی ساختاریافته (Project Updates) و دستیار Gemini

**هدف فاز ۵:** شفافیت کامل وضعیت پروژه برای کارفرما با الگوبرداری از Linear Project Updates و ارتقای دستیار هوشمند Gemini.

#### گام‌های اجرایی فاز ۵:
1. **نشانگر سلامت پروژه (`Project Health`):**
   - امکان تنظیم مستقیم وضعیت سلامت پروژه توسط توسعه‌دهنده: **«طبق برنامه» (`ON_TRACK`)**، **«نیازمند توجه» (`AT_RISK`)**، **«در خطر تأخیر» (`OFF_TRACK`)** یا **«بدون گزارش جدید» (`NO_UPDATE`)** همراه با توضیح دلیل.
   - نمایش هشدار پیشنهادی سیستم در کنار انتخابگر (بر اساس کارهای عقب‌افتاده و ددلاین) بدون تغییر خودسرانه وضعیت.
   - تمیزسازی هدر پروژه (`project-header.tsx` — ایراد UX-05) و نمایش نشان سلامت در هدر پروژه و کارت پروژه.
2. **گزارش هفتگی پروژه (`src/lib/actions/project-updates.ts` و `src/components/app/project/weekly-update-form.tsx`):**
   - در تب «فعالیت و گزارش» (`logs-tab.tsx`)، افزودن بخش **«گزارش هفتگی وضعیت پروژه»** در کنار گزارش روزانه و Timeline.
   - قالب ۷بخشی استاندارد: ۱) وضعیت سلامت و خلاصه، ۲) کارهای تکمیل‌شده در این بازه، ۳) کارهای در حال انجام، ۴) برنامه بازه بعد، ۵) موانع و ریسک‌ها، ۶) تصمیم یا اطلاعات موردنیاز از کارفرما، ۷) تغییر در موعد تحویل.
   - ثبت تاریخچه ویرایش (`editHistoryJson`) در صورت اصلاح گزارش منتشرشده.
3. **تکمیل قابلیت‌های Gemini (`src/lib/gemini.ts` و `src/lib/actions/ai.ts`):**
   - افزودن ۴ اکشن جدید هوش مصنوعی (همگی فقط پیش‌نویس قابل ویرایش با دکمه‌های «جایگزینی»، «افزودن» و «لغو»، مقید به داده‌های واقعی دیتابیس و بدون جعل عدد یا درصد):
     1. `generateWeeklyUpdateDraft(projectId)`: پیش‌نویس گزارش هفتگی از روی کارهای انجام‌شده، گزارش‌های روزانه و گفتگوهای باز ۷ روز اخیر.
     2. `suggestTaskChecklist(projectId, title, description)`: پیشنهاد ۳ تا ۶ مورد شرایط انجام (Acceptance Criteria) برای کار.
     3. `suggestSubtasksForFeature(projectId, taskId)`: پیشنهاد تقسیم یک Feature بزرگ به زیرکارهای کوچک قابل انتخاب.
     4. `summarizeConversationThread(projectId, conversationId)`: خلاصه گفتگوهای طولانی.
4. **بازآرایی داشبورد توسعه‌دهنده و داشبورد کارفرما (بخش‌های ۳۹ و ۴۰ سند ۱.۴):**
   - در داشبورد کارفرما (`/client` و تب `overview` پروژه کارفرما): نمایش کارت شفاف پاسخ به ۵ پرسش اصلی («چه چیزی آماده شده؟»، «اکنون روی چه چیزی کار می‌شود؟»، «مرحله بعد چیست؟»، «از شما چه چیزی لازم داریم؟»، «موعد مهم بعدی چیست؟»).

**معیار پذیرش (DoD) فاز ۵:**
- ساخت گزارش هفتگی (دستی و با پیش‌نویس Gemini)، انتشار آن، و مشاهده در پنل کارفرما.
- ویرایش یک گزارش هفتگی منتشرشده و اطمینان از حفظ نسخه قبلی در تاریخچه گزارش.

---

### فاز ۶ (P1): جست‌وجوی سراسری (`Cmd+K`)، نماهای ذخیره‌شده (Saved Views) و اتوماسیون‌های آماده

**هدف فاز ۶:** افزایش سرعت روزانه توسعه‌دهنده در پیدا کردن کارها و حذف پیگیری‌های تکراری.

#### گام‌های اجرایی فاز ۶:
1. **جست‌وجوی سراسری (`src/components/app/global-search-command.tsx` — رفع ایراد UX-04):**
   - Server Action یا Route امن جست‌وجو (`src/lib/actions/search.ts`) که بر اساس نقش کاربر (`DEVELOPER` یا `CLIENT`) در پروژه‌ها، کارها، درخواست‌ها، اسناد، Releaseها و گفتگوهای مجاز جست‌وجو می‌کند.
   - نمایش نوع محتوا، نام پروژه و تاریخ آخرین تغییر در هر نتیجه + باز شدن با میان‌بر `Ctrl+K` / `Cmd+K` و دکمه جست‌وجو در هدر/سایدبار.
2. **نماهای ذخیره‌شده شخصی (`src/lib/actions/saved-views.ts`):**
   - در صفحه کارهای پروژه و صفحه `/tasks`، دکمه **«ذخیره این نما»** که ترکیب فیلتر فعلی را با اعتبارسنجی Zod در `SavedView.filtersJson` ذخیره می‌کند.
   - نوار چیپ‌های نماهای ذخیره‌شده بالای لیست کارها با امکان اعمال سریع و حذف نمای شخصی.
3. **اتوماسیون‌های آماده (`src/lib/automation-engine.ts` و `src/components/app/project/automations-card.tsx`):**
   - پیاده‌سازی ۸ قانون آماده سند ۱.۴ (بدون Rule Builder پیچیده):
     1. `DUE_SOON_24H`: یادآوری ۲۴ ساعت مانده به سررسید کار
     2. `TASK_OVERDUE`: علامت و اعلان عقب‌افتادگی کار
     3. `NEW_CLIENT_REQUEST`: اعلان درخواست جدید کارفرما
     4. `CLIENT_REPLIED`: اعلان پاسخ کارفرما
     5. `TASK_WAITING_CLIENT`: اعلان به کارفرما هنگام رفتن کار به وضعیت «منتظر کارفرما»
     6. `TASK_COMPLETED`: ثبت رویداد و به‌روزرسانی پیشرفت هنگام تکمیل کار
     7. `MILESTONE_NEAR`: یادآوری نزدیک شدن به نقطه عطف (۳ روز مانده)
     8. `WEEKLY_UPDATE_REMINDER`: یادآوری ثبت گزارش هفتگی (اگر بیش از ۷ روز از آخرین گزارش گذشته باشد)
   - صفحه/کارت تنظیمات اتوماسیون در تنظیمات پروژه با کلید روشن/خاموش برای هر قانون، توضیح فارسی روشن، زمان آخرین اجرا و مکانیسم `lastDedupeKey` برای جلوگیری ۱۰۰٪ از ارسال اعلان تکراری.
4. **ارتقای مرکز اعلان‌ها (`notifications/page.tsx` — رفع ایراد UX-15) و ترجیحات اعلان در `/settings`:**
   - افزودن فیلتر پروژه و نوع رویداد در صفحه اعلان‌ها + گروه‌بندی زمانی.
   - افزودن کارت «تنظیمات اعلان‌های داخل برنامه» در `/settings` برای روشن/خاموش کردن دسته‌های اصلی اعلان توسط کاربر.

**معیار پذیرش (DoD) فاز ۶:**
- فشردن `Ctrl+K` و پیدا کردن یک کار، سند یا درخواست بدون افشای داده‌های خصوصی برای کارفرما.
- ذخیره یک فیلتر شخصی، Refresh صفحه و بازیابی همان فیلتر با یک کلیک.
- روشن/خاموش کردن یک قانون اتوماسیون و عدم تولید اعلان تکراری در اجراهای متوالی.

---

### فاز ۷ (P2): قالب‌های شروع سریع (پروژه و کار)، گزارش‌های داخلی و ثبت زمان سبک

**هدف فاز ۷:** شروع سریع پروژه‌ها و کارهای تکراری، صفحه گزارش‌های داخلی توسعه‌دهنده (`/reports`) و ثبت زمان اختیاری.

#### گام‌های اجرایی فاز ۷:
1. **ارتقای قالب‌های پروژه (`PROJECT_STARTER_TEMPLATES` در `src/lib/workflow-helpers.ts` و `new-project-form.tsx`):**
   - تکمیل ۵ قالب استاندارد: ۱) وب‌سایت شرکتی، ۲) **فروشگاه اینترنتی** (جدید)، ۳) داشبورد یا پنل مدیریت، ۴) اپلیکیشن تحت وب (MVP)، ۵) پروژه خالی.
   - هر قالب علاوه بر کارهای اولیه (در وضعیت `TODO` یا `BACKLOG`، هرگز `DONE` نباشد!)، شامل ۲ تا ۳ **Epic پیشنهادی**، ۲ تا ۳ **نقطه عطف (Milestone) نمونه** و اسکلت اولیه اسناد باشد.
2. **قالب‌های کار (`TASK_TEMPLATES` در `new-task-dialog.tsx`):**
   - ۵ دکمه انتخاب سریع قالب بالای فرم ساخت کار: **«اصلاح باگ»**، **«توسعه قابلیت جدید»**، **«بازبینی رابط کاربری»**، **«آماده‌سازی Release»** و **«تست و تحویل»** که نوع کار، ساختار توضیحات و چک‌لیست شرایط انجام (Acceptance Criteria) پیشنهادی را در فرم پر می‌کنند تا کاربر ویرایش کند.
3. **صفحه گزارش‌های داخلی توسعه‌دهنده (`src/app/(app)/reports/page.tsx`):**
   - گزارش تحلیلی ساده شامل: کارهای تکمیل‌شده در بازه (۷ روز / ۳۰ روز)، کارهای عقب‌افتاده، کارهای منتظر کارفرما، کارهای مسدودشده، پیشرفت Release بعدی، تعداد درخواست‌های باز کارفرما و تغییرات مهم از گزارش قبلی + دکمه چاپ/خروجی PDF تمیز با استایل `@media print`.
4. **ثبت زمان دستی و سبک در پنل جزئیات کار (`task-detail-sheet.tsx`):**
   - امکان ثبت دستی مدت زمان صرف‌شده (ساعت/دقیقه) + توضیح کوتاه + تاریخ شمسی.
   - نمایش مجموع زمان صرف‌شده روی کار (به‌صورت پیش‌فرض فقط برای توسعه‌دهنده؛ با سوییچ اختیاری «نمایش زمان این کار به کارفرما»).

**معیار پذیرش (DoD) فاز ۷:**
- ساخت پروژه جدید با قالب «فروشگاه اینترنتی» و ایجاد صحیح Epicها، کارها (با درصد پیشرفت ۰٪ در شروع) و Milestoneهای اولیه.
- انتخاب قالب «اصلاح باگ» در فرم ثبت کار و پر شدن خودکار چک‌لیست قابل ویرایش.

---

### فاز ۸: پرداخت نهایی UI/UX، ناوبری موبایل، منشن `@` و تست سرتاسری (End-to-End Polish)

**هدف فاز ۸:** یکپارچه‌سازی نهایی تجربه کاربری در دسکتاپ و موبایل، تکمیل ناوبری پایین موبایل و تست کامل دو نقش.

#### گام‌های اجرایی فاز ۸:
1. **نوار ناوبری پایین موبایل (`src/components/app/mobile-bottom-nav.tsx` — رفع ایراد UX-03):**
   - نمایش ۵ آیتم اصلی در پایین صفحه موبایل (`lg:hidden`) برای هر دو نقش توسعه‌دهنده و کارفرما همراه با Badge اعلان/درخواست و دکمه «بیشتر».
2. **منشن ساده `@` در گفتگوها (`conversation-reply.tsx`):**
   - دکمه سریع `@ اشاره به کارفرما / توسعه‌دهنده` در کادر پاسخ گفتگو که نام طرف مقابل را درج می‌کند و نوبت پاسخ گفتگو را صریحاً روی او تنظیم می‌نماید.
3. **بازبینی واکنش‌گرایی (Responsive Audit) در ۵ عرض استاندارد:**
   - تست `360px`، `390px`، `768px`، `1280px` و `1440px`؛ اطمینان از نبود اسکرول افقی ناخواسته در برد کانبان، لیست کارها، نقشه راه و فرم‌ها.
4. **به‌روزرسانی نسخه و مستندات:**
   - ارتقای `APP_VERSION` در `src/lib/constants.ts` و `package.json` به `"1.4.0"` (`نسخهٔ ۱.۴.۰`).
   - ثبت تمام تغییرات در `CHANGELOG.md` و به‌روزرسانی `README.md`.
   - اجرای کامل `bun run lint` و `bun x tsx --test src/lib/*.test.ts`.

---

## بخش هشتم: پرامپت‌های آماده کپی برای مالک محصول (ارسال مرحله‌به‌مرحله به ایجنت)

به‌جای ارسال یک دستور طولانی، در هر مرحله یکی از پرامپت‌های زیر را کپی کن و به ایجنت بده:

### پرامپت شروع (فاز ۱ — دیتابیس، اصلاح پایه RTL/شمسی و برد کانبان)
```text
فایل‌های `BEIDAR_PROJECT_MANAGEMENT_V1_4_SPEC_FA.md` و `BEIDAR_V1_4_EXECUTION_BLUEPRINT_FA.md` را کامل بخوان.
قواعد بخش اول سند اجرایی (حفظ کامل دیتابیس فعلی db/custom.db، عدم ساخت src/middleware.ts در کنار src/proxy.ts، و Migration صددرصد افزایشی پس از Backup) غیرقابل مذاکره هستند.

الان فقط و فقط «فاز ۱» از بخش هفتم سند `BEIDAR_V1_4_EXECUTION_BLUEPRINT_FA.md` را اجرا کن:
۱. از دیتابیس فعلی بکاپ بگیر، شمارش رکوردها را ثبت کن و Migration افزایشی نسخه ۱.۴ را اعمال و prisma generate را اجرا کن.
۲. ایرادات پایه RTL در dialog.tsx و sheet.tsx (انتقال دکمه X به left-4 و راست‌چین کردن هدرها) و کامپوننت JalaliDatePicker را پیاده کن.
۳. ثابت‌ها و اکشن‌های کار را برای انواع کار (TASK, BUG, FEATURE, SUBTASK, EPIC)، وضعیت‌های ۷گانه، اولویت ۳سطحی و پرچم مسدود بودن ارتقا بده.
۴. برد کانبان (با Drag & Drop + منوی تغییر وضعیت جایگزین + Optimistic UI و بازگشت در صورت خطا)، نمای جدولی، فیلترهای سریع همگام با URL و پنل جزئیات کناری (TaskDetailSheet از سمت چپ) را بساز و ایرادات صفحه /tasks را هم برطرف کن.

در پایان فاز ۱، tsc --noEmit و تست‌ها را اجرا کن، گزارش کامل تغییرات و شمارش رکوردهای دیتابیس را بده و تا تأیید من وارد فاز ۲ نشو.
```

### پرامپت مرحله دوم (فاز ۲ — Backlog، Epic، زیرکار، Release و فرمول پیشرفت)
```text
فاز ۱ تأیید شد. حالا طبق سند `BEIDAR_V1_4_EXECUTION_BLUEPRINT_FA.md` فقط «فاز ۲» را اجرا کن:
۱. نمای Backlog با مرتب‌سازی دستی، انتقال یک‌کلیکی به «آماده شروع» و اتصال سریع به Epic و Release.
۲. مدیریت بخش‌های بزرگ (Epics) با نوار پیشرفت اختصاصی و بخش زیرکارهای یک‌سطحی (Subtasks) داخل TaskDetailSheet همراه با هشدار تکمیل کار دارای زیرکار باز.
۳. برچسب‌های سطح پروژه و تکمیل اتصال کارها به Release هدف (نمایش کارهای هر نسخه و درصد تکمیل Release).
۴. اصلاح فرمول محاسبه پیشرفت پروژه در access.ts و dashboard-helpers.ts (حذف EPIC و SUBTASK از صورت و مخرج کسر برای جلوگیری از دوباره‌شماری) + نوشتن تست واحد برای آن.

در پایان فاز ۲، نتیجه تست‌ها و بررسی دو نقش توسعه‌دهنده و کارفرما را گزارش بده و منتظر تأیید فاز ۳ بمان.
```

### پرامپت مرحله سوم (فاز ۳ — مرکز درخواست‌های کارفرما / Request Center)
```text
فاز ۲ تأیید شد. حالا طبق سند `BEIDAR_V1_4_EXECUTION_BLUEPRINT_FA.md` فقط «فاز ۳» را اجرا کن:
۱. مدل موجود Idea را (بدون ساخت جدول موازی) به مرکز درخواست‌های ساختاریافته کارفرما با ۵ نوع درخواست (باگ، قابلیت جدید، تغییر، سؤال، مورد دیگر) و فیلدهای پویا ارتقا بده و چک‌باکس فنی «درخواست تغییر» را از فرم کارفرما حذف کن.
۲. گردش کار ۷وضعیتی درخواست، ثبت توضیح/پرسش توسعه‌دهنده (developerNote)، پاسخ تکمیلی کارفرما در وضعیت «نیازمند اطلاعات بیشتر» و تبدیل کنترل‌شده به کار با ذخیره convertedTaskId و جلوگیری از تبدیل تکراری را پیاده کن.
۳. صفحه تجمیعی `/requests` را در منوی توسعه‌دهنده بساز تا همه درخواست‌های باز و گفتگوهای منتظر پاسخ یکجا دیده شوند.

در پایان فاز ۳، سناریوی کامل ثبت درخواست توسط کارفرما تا تبدیل به کار توسط توسعه‌دهنده را تست و گزارش کن.
```

### پرامپت مرحله چهارم (فاز ۴ — نقشه راه، نقاط عطف و وابستگی کارها)
```text
فاز ۳ تأیید شد. حالا طبق سند `BEIDAR_V1_4_EXECUTION_BLUEPRINT_FA.md` فقط «فاز ۴» را اجرا کن:
۱. مدیریت نقاط عطف (Milestones) با تاریخ هدف شمسی، وضعیت، نمایش برای کارفرما و اتصال کارها.
۲. سیستم وابستگی کارها (TaskLink: پیش‌نیاز BLOCKS و مرتبط RELATES_TO) در TaskDetailSheet همراه با الگوریتم تشخیص چرخه (Cycle Detection)، هشدار ناسازگاری تاریخ و نشان «منتظر پیش‌نیاز» روی کارت کارها.
۳. تب یکپارچه «نقشه راه و تقویم» با نمای Timeline هفتگی/ماهانه در دسکتاپ و نمای فهرستی زمان‌بندی‌شده در موبایل + صفحه تجمیعی `/calendar`.

در پایان فاز ۴، تست تشخیص چرخه وابستگی و نمایش Timeline در دسکتاپ و موبایل را گزارش بده.
```

### پرامپت مرحله پنجم (فاز ۵ — سلامت پروژه، گزارش هفتگی و دستیار Gemini)
```text
فاز ۴ تأیید شد. حالا طبق سند `BEIDAR_V1_4_EXECUTION_BLUEPRINT_FA.md` فقط «فاز ۵» را اجرا کن:
۱. نشانگر سلامت پروژه (طبق برنامه / نیازمند توجه / در خطر تأخیر) قابل تنظیم توسط توسعه‌دهنده همراه با هشدار پیشنهادی سیستم + خلوت‌سازی دکمه‌های هدر پروژه (ProjectHeader).
۲. گزارش هفتگی ساختاریافته ۷بخشی (ProjectUpdate) با قابلیت پیش‌نویس، انتشار برای کارفرما و حفظ تاریخچه ویرایش نسخه‌های منتشرشده.
۳. افزودن ۴ قابلیت جدید Gemini (پیش‌نویس گزارش هفتگی، پیشنهاد چک‌لیست پذیرش کار، پیشنهاد تقسیم Feature به زیرکار، خلاصه گفتگو) با رعایت کامل قاعده «فقط پیش‌نویس قابل ویرایش و بدون جعل داده».
۴. به‌روزرسانی خلاصه وضعیت در داشبورد کارفرما بر اساس ۵ پرسش غیرفنی سند.

در پایان فاز ۵، نتیجه تست و بررسی هر دو پنل را گزارش بده.
```

### پرامپت مرحله ششم (فاز ۶ — جست‌وجوی سراسری، نماهای ذخیره‌شده و اتوماسیون‌ها)
```text
فاز ۵ تأیید شد. حالا طبق سند `BEIDAR_V1_4_EXECUTION_BLUEPRINT_FA.md` فقط «فاز ۶» را اجرا کن:
۱. جست‌وجوی سراسری (Cmd/Ctrl+K با کامپوننت command.tsx) در پروژه‌ها، کارها، درخواست‌ها، اسناد، نسخه‌ها و گفتگوها با رعایت کامل دسترسی نقش کاربر.
۲. نماهای ذخیره‌شده شخصی (SavedView) برای ذخیره و بارگذاری سریع ترکیب فیلترها در صفحه کارها.
۳. پیاده‌سازی ۸ قانون اتوماسیون آماده با کلید روشن/خاموش، ثبت آخرین اجرا و جلوگیری از اعلان تکراری (lastDedupeKey).
۴. ارتقای صفحه اعلان‌ها (فیلتر پروژه و نوع رویداد + گروه‌بندی روزانه) و افزودن تنظیمات ترجیحات اعلان در `/settings`.

در پایان فاز ۶، تست‌ها را اجرا و گزارش کن.
```

### پرامپت مرحله هفتم (فاز ۷ و ۸ — قالب‌ها، گزارش‌های داخلی، ثبت زمان و پرداخت نهایی UI/UX)
```text
فاز ۶ تأیید شد. حالا طبق سند `BEIDAR_V1_4_EXECUTION_BLUEPRINT_FA.md` فازهای ۷ و ۸ را اجرا و نسخه ۱.۴.۰ را نهایی کن:
۱. تکمیل ۵ قالب پروژه (شامل فروشگاه اینترنتی با Epicها و Milestoneهای نمونه) و ۵ قالب آماده در فرم ساخت کار.
۲. ساخت صفحه گزارش‌های داخلی توسعه‌دهنده (`/reports`) با استایل چاپ/PDF تمیز و افزودن ثبت زمان دستی و سبک در پنل جزئیات کار.
۳. افزودن نوار ناوبری پایین موبایل (MobileBottomNav ۵تایی)، دکمه منشن `@` در گفتگوها، و بازبینی واکنش‌گرایی در عرض‌های 360px تا 1440px.
۴. ارتقای نسخه به 1.4.0 در constants.ts و package.json، به‌روزرسانی CHANGELOG.md و README.md و اجرای کامل تست‌ها و lint.
```
