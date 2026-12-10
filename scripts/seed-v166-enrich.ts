/**
 * Enrichment seed for v1.6.6 — documents, conversations, direct messages,
 * activity history, mentions, notifications, daily logs and milestone links.
 * Idempotent: existing rows are detected by natural keys and skipped.
 *
 * Run: npx tsx scripts/seed-v166-enrich.ts
 */
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();
const DAY = 24 * 60 * 60 * 1000;
const now = new Date();
const daysFromNow = (n: number) => new Date(now.getTime() + n * DAY);

const STATUS_LABEL: Record<string, string> = {
  BACKLOG: "بک‌لاگ",
  NOT_STARTED: "انجام نشده",
  CHANGES_REQUESTED: "نیازمند اصلاح",
  IN_PROGRESS: "در حال انجام",
  IN_REVIEW: "در حال بررسی ناظر",
  WAITING_FOR_DATA: "منتظر دریافت دیتا",
  AWAITING_SUPERVISOR_APPROVAL: "منتظر تأیید ناظر",
  COMPLETED: "تمام‌شده",
  CANCELLED: "لغوشده",
};

async function main() {
  const users = await db.user.findMany({
    where: { email: { in: [
      "dev@example.com", "client@example.com", "reza@bidar.local", "neda@bidar.local",
      "ali@bidar.local", "maryam@bidar.local", "kaveh@bidar.local", "elham@bidar.local",
      "pouya@bidar.local",
    ] } },
    select: { id: true, email: true, name: true, jobTitle: true },
  });
  const byEmail = new Map(users.map((u) => [u.email, u]));
  const KEY_EMAIL: Record<string, string> = {
    mehdi: "dev@example.com",
    sara: "client@example.com",
    reza: "reza@bidar.local",
    neda: "neda@bidar.local",
    ali: "ali@bidar.local",
    maryam: "maryam@bidar.local",
    kaveh: "kaveh@bidar.local",
    elham: "elham@bidar.local",
    pouya: "pouya@bidar.local",
  };
  const emailOf = (keyOrEmail: string) => byEmail.has(keyOrEmail) ? keyOrEmail : KEY_EMAIL[keyOrEmail] ?? keyOrEmail;
  const uid = (keyOrEmail: string) => byEmail.get(emailOf(keyOrEmail))?.id;
  const uname = (keyOrEmail: string) => byEmail.get(emailOf(keyOrEmail))?.name ?? "عضو پروژه";
  const ujob = (keyOrEmail: string) => byEmail.get(emailOf(keyOrEmail))?.jobTitle ?? "";

  const projects = await db.project.findMany({
    where: { code: { startsWith: "BDR-" } },
    include: {
      members: { where: { isActive: true }, include: { user: { select: { id: true, email: true, name: true, jobTitle: true } } } },
      tasks: { where: { type: { notIn: ["EPIC", "SUBTASK"] }, parentTaskId: null }, orderBy: { createdAt: "asc" } },
      milestones: { orderBy: { position: "asc" } },
    },
  });

  const roleOf = (project: (typeof projects)[number], email: string) =>
    project.members.find((m) => m.user.email === email)?.role ?? "EXECUTOR";

  const pmEmail = (project: (typeof projects)[number]) =>
    project.members.find((m) => m.role === "PROJECT_MANAGER")?.user.email ?? "dev@example.com";

  let documentsCreated = 0;
  let versionsCreated = 0;
  let conversationsCreated = 0;
  let messagesCreated = 0;
  let chatRoomsCreated = 0;
  let chatMessagesCreated = 0;
  let activitiesCreated = 0;
  let mentionsCreated = 0;
  let notificationsCreated = 0;
  let logsCreated = 0;
  let eventsCreated = 0;

  // ── ۱. اسناد و نسخه‌ها ────────────────────────────────────────────────
  for (const project of projects) {
    const pm = pmEmail(project);
    const docs = [
      {
        key: "prd",
        title: `نیازمندی‌های محصول — ${project.name}`,
        type: "PRD",
        category: "PRD",
        description: "هدف، کاربران، قابلیت‌ها و معیارهای پذیرش محصول",
        content: `# نیازمندی‌های محصول — ${project.name}\n\n## هدف\n${project.goal}\n\n## کاربران\n- کاربران سازمانی و مشتریان\n- مدیران محصول و ناظران پروژه\n\n## قابلیت‌های اصلی\n- ثبت و پیگیری وظایف\n- بازبینی و تأیید ناظر\n- گزارش وضعیت و نسخه‌ها\n\n## معیارهای پذیرش\n- تمام مسیرهای اصلی در دسکتاپ و موبایل بدون خطا اجرا شوند.\n- دسترسی‌ها بر اساس عضویت فعال پروژه کنترل شوند.`,
      },
      {
        key: "tech",
        title: `معماری فنی و ساختار داده — ${project.name}`,
        type: "TECHNICAL",
        category: "TECHNICAL",
        description: "معماری، پایگاه داده، API و جزئیات پیاده‌سازی فنی",
        content: `# معماری فنی — ${project.name}\n\n## لایه‌ها\n- رابط کاربری: Next.js App Router و Tailwind\n- منطق و مجوز: Server Actions و لایهٔ دسترسی پروژه\n- داده: Prisma و SQLite\n\n## نکات امنیتی\n- کنترل دسترسی در هر Server Action\n- فایل‌ها خارج از مسیر عمومی و با کلید تصادفی\n- ثبت رویدادهای مهم در Activity Log`,
      },
      {
        key: "product",
        title: `راهنمای محصول و مسیر کاربر — ${project.name}`,
        type: "PRODUCT",
        category: "PRODUCT",
        description: "مسیرهای کاربر، راهنماهای محصول و نقشه‌های کاربردی",
        content: `# راهنمای محصول — ${project.name}\n\n## مسیر اصلی کاربر\n1. ورود به داشبورد و مشاهدهٔ پروژه‌های عضو\n2. باز کردن وظیفه و ثبت پیشرفت\n3. ارسال برای بررسی ناظر و دریافت تصمیم\n\n## نکات استفاده\n- وظیفه جدید به‌طور پیش‌فرض در ستون «انجام نشده» قرار می‌گیرد.\n- تاریخچهٔ تغییر وضعیت در دیالوگ وظیفه قابل مشاهده است.`,
      },
    ];

    for (const doc of docs) {
      const existing = await db.document.findFirst({
        where: { projectId: project.id, title: doc.title },
      });
      if (existing) {
        continue;
      }
      const created = await db.document.create({
        data: {
          projectId: project.id,
          type: doc.type,
          category: doc.category as "PRD" | "TECHNICAL" | "PRODUCT",
          title: doc.title,
          description: doc.description,
          content: doc.content,
          isPublished: true,
          currentVersionNumber: "1.0",
          status: "CURRENT",
          createdById: uid(pm),
          updatedById: uid(pm),
          isUploaded: false,
        },
      });
      await db.documentVersion.create({
        data: {
          documentId: created.id,
          title: created.title,
          content: created.content,
          createdByUserId: uid(pm)!,
          versionNumber: "1.0",
          changeSummary: "نسخهٔ اولیهٔ سند",
          isCurrent: true,
        },
      });
      documentsCreated += 1;
      versionsCreated += 1;

      // یک نسخهٔ دوم برای PRD پروژهٔ فروشگاه
      if (project.code === "BDR-1001" && doc.key === "prd") {
        await db.documentVersion.updateMany({
          where: { documentId: created.id },
          data: { isCurrent: false },
        });
        await db.documentVersion.create({
          data: {
            documentId: created.id,
            title: created.title,
            content: `${created.content}\n\n## بازبینی ۱.۱\n- افزودن معیار پذیرش برای حالت خطای درگاه پرداخت\n- شفاف‌سازی نقش ناظر در تأیید نهایی`,
            createdByUserId: uid(pm)!,
            versionNumber: "1.1",
            changeSummary: "افزودن معیارهای حالت خطا و نقش ناظر",
            isCurrent: true,
          },
        });
        await db.document.update({
          where: { id: created.id },
          data: { currentVersionNumber: "1.1" },
        });
        versionsCreated += 1;
      }
    }
  }

  // ── ۲. گفت‌وگوهای رسمی پروژه ───────────────────────────────────────────
  const conversationSpecs = [
    {
      code: "BDR-1001",
      title: "تأیید متن دکمهٔ خرید",
      body: "متن دکمهٔ خرید در صفحهٔ محصول باید کوتاه و روشن باشد؛ پیشنهاد: «افزودن به سبد خرید».",
      type: "QUESTION",
      status: "ANSWERED",
      creator: "sara",
      taskTitle: "افزودن دکمهٔ خرید به کارت کالا",
      messages: [
        { author: "sara", body: "لطفاً متن نهایی دکمه را تأیید کنید تا طراحی نهایی شود." },
        { author: "ali", body: "«افزودن به سبد خرید» گزینهٔ بهتری است؛ برای حالت موبایل کوتاه‌تر هم می‌شود." },
        { author: "neda", body: "در نسخهٔ موبایل از «خرید» استفاده می‌کنم تا فضای کافی داشته باشیم." },
      ],
    },
    {
      code: "BDR-1002",
      title: "نیازمندی‌های ورود با کد یک‌بارمصرف",
      body: "ورود با شماره موبایل و کد تأیید برای نسخهٔ اول الزامی است یا می‌توان به نسخهٔ بعد موکول کرد؟",
      type: "NEED_OPINION",
      status: "OPEN",
      creator: "ali",
      messages: [
        { author: "ali", body: "از نظر محصول، ورود با کد یک‌بارمصرف برای کاهش اصطکاک ضروری است." },
        { author: "reza", body: "از نظر فنی امکان‌پذیر است اما به سرویس پیامک نیاز دارد؛ برآورد اولیه سه روز کاری." },
        { author: "maryam", body: "اگر هزینهٔ پیامک تأیید شود، در نسخهٔ اول بگنجانید." },
      ],
    },
    {
      code: "BDR-1003",
      title: "دسترسی به دادهٔ فروش",
      body: "برای اتصال داشبورد به منبع دادهٔ فروش، دسترسی فقط‌خواندنی مورد نیاز است.",
      type: "NEED_APPROVAL",
      status: "WAITING_CLIENT",
      creator: "reza",
      messages: [
        { author: "reza", body: "درخواست دسترسی فقط‌خواندنی به دادهٔ فروش ثبت شد؛ بررسی کنید." },
        { author: "ali", body: "از نظر محصول مشکلی نیست؛ فقط محدودهٔ داده باید مشخص باشد." },
        { author: "sara", body: "لطفاً گزارش‌ها به تفکیک منطقه در دسترس باشد." },
      ],
    },
    {
      code: "BDR-1004",
      title: "بازنویسی صفحهٔ دربارهٔ ما",
      body: "متن صفحهٔ دربارهٔ ما باید با پیام برند جدید هماهنگ شود.",
      type: "QUESTION",
      status: "CLOSED",
      creator: "maryam",
      messages: [
        { author: "maryam", body: "متن پیشنهادی را بررسی کردم؛ لحن رسمی‌تر باشد." },
        { author: "neda", body: "نسخهٔ نهایی با لحن رسمی آماده شد." },
      ],
    },
    {
      code: "BDR-1005",
      title: "زمان‌بندی پشتیبان‌گیری شبانه",
      body: "پشتیبان‌گیری شبانه ساعت ۲ بامداد انجام شود یا پس از پایان پنجرهٔ گزارش‌گیری؟",
      type: "QUESTION",
      status: "OPEN",
      creator: "pouya",
      messages: [
        { author: "pouya", body: "ساعت ۲ بامداد پیشنهاد ماست؛ تداخلی با گزارش‌های شبانه ندارد." },
        { author: "reza", body: "اگر پنجرهٔ گزارش تا ۳ بامداد است، ساعت ۳:۳۰ امن‌تر است." },
      ],
    },
    {
      code: "BDR-1006",
      title: "هماهنگی پیام کمپین",
      body: "پیام کلیدی کمپین باید با استراتژی محصول هماهنگ باشد؛ لطفاً نسخهٔ نهایی را تأیید کنید.",
      type: "NEED_OPINION",
      status: "OPEN",
      creator: "sara",
      messages: [
        { author: "sara", body: "پیشنهاد: «محصولی که کار روزانهٔ تیم را ساده می‌کند»." },
        { author: "elham", body: "از دید محصول، تأکید بر «کاهش بازهٔ تصمیم‌گیری» مؤثرتر است." },
        { author: "kaveh", body: "برای لندینگ، همین پیام را با یک شاخص کمّی همراه می‌کنم." },
      ],
    },
  ];

  for (const spec of conversationSpecs) {
    const project = projects.find((p) => p.code === spec.code);
    if (!project) continue;
    const existing = await db.conversation.findFirst({
      where: { projectId: project.id, title: spec.title },
    });
    if (existing) continue;
    const task = spec.taskTitle
      ? await db.task.findFirst({ where: { projectId: project.id, title: spec.taskTitle } })
      : null;
    const conversation = await db.conversation.create({
      data: {
        projectId: project.id,
        title: spec.title,
        body: spec.body,
        type: spec.type,
        status: spec.status,
        createdById: uid(spec.creator)!,
        taskId: task?.id ?? null,
        updatedAt: daysFromNow(-1),
      },
    });
    for (let i = 0; i < spec.messages.length; i += 1) {
      const msg = spec.messages[i];
      await db.message.create({
        data: {
          conversationId: conversation.id,
          authorId: uid(msg.author)!,
          body: msg.body,
          createdAt: daysFromNow(-2 + i * 0.2),
        },
      });
      messagesCreated += 1;
    }
    conversationsCreated += 1;
  }

  // ── ۳. پیام‌های خصوصی (DM) ─────────────────────────────────────────────
  const dmSpecs = [
    { a: "sara", b: "dev@example.com", messages: [
      { author: "sara", body: "سلام مهدی؛ وضعیت اتصال درگاه پرداخت را می‌خواهم برای گزارش هفتگی بدانم." },
      { author: "dev@example.com", body: "سلام؛ اتصال آزمایشی برقرار است و مانع اصلی صدور دسترسی تولید است." },
      { author: "sara", body: "ممنون. لطفاً در گزارش هفتگی هم همین را بنویس." },
    ] },
    { a: "ali", b: "reza", messages: [
      { author: "ali", body: "رضا، برای ورود با کد یک‌بارمصرف برآورد دقیق‌تری داری؟" },
      { author: "reza", body: "با سرویس پیامک حدود سه روز کاری؛ بدون سرویس، پنج روز." },
      { author: "ali", body: "پس برای نسخهٔ اول با سرویس پیش می‌رویم." },
    ] },
    { a: "neda", b: "kaveh", messages: [
      { author: "neda", body: "بنر کمپین آماده است؛ لطفاً متن نهایی را برای کنترست بررسی کن." },
      { author: "kaveh", body: "متن کوتاه‌تر شد. اندازهٔ بنر برای شبکهٔ اجتماعی هم حفظ کن." },
    ] },
    { a: "elham", b: "sara", messages: [
      { author: "elham", body: "پرسونای مخاطب کمپین را به‌روزرسانی کردم؛ سه بخش اصلی دارد." },
      { author: "sara", body: "عالی است. لطفاً در گفت‌وگوی پروژه هم ثبت کن تا تیم ببیند." },
    ] },
    { a: "pouya", b: "reza", messages: [
      { author: "pouya", body: "تست بازیابی روی سرور آزمایشی هنوز انجام نشده؛ چه زمانی انجام شود؟" },
      { author: "reza", body: "پنجشنبه صبح؛ پس از پایان پنجرهٔ پشتیبان‌گیری." },
    ] },
  ];

  for (const dm of dmSpecs) {
    const userA = uid(dm.a);
    const userB = uid(dm.b);
    if (!userA || !userB) continue;
    const key = [userA, userB].sort().join(":");
    const existing = await db.chatRoom.findUnique({ where: { directPairKey: key } });
    if (existing) continue;
    const room = await db.chatRoom.create({
      data: {
        type: "DIRECT",
        directPairKey: key,
        createdById: userA,
        lastActivityAt: daysFromNow(-0.5),
      },
    });
    await db.chatParticipant.createMany({
      data: [
        { chatRoomId: room.id, userId: userA },
        { chatRoomId: room.id, userId: userB },
      ],
    });
    for (let i = 0; i < dm.messages.length; i += 1) {
      const msg = dm.messages[i];
      const created = await db.chatMessage.create({
        data: {
          chatRoomId: room.id,
          senderId: uid(msg.author)!,
          body: msg.body,
          createdAt: daysFromNow(-1 + i * 0.1),
        },
      });
      chatMessagesCreated += 1;
      if (i === 0) {
        await db.messageMention.create({
          data: {
            chatMessageId: created.id,
            mentionedUserId: msg.author === dm.a ? userB : userA,
          },
        });
      }
    }
    chatRoomsCreated += 1;
  }

  // ── ۴. فعالیت‌ها، منشن‌ها و اعلان‌ها ───────────────────────────────────
  for (const project of projects) {
    const pm = pmEmail(project);
    for (let index = 0; index < project.tasks.length; index += 1) {
      const task = project.tasks[index];
      const actorEmail = task.assigneeId
        ? project.members.find((m) => m.user.id === task.assigneeId)?.user.email ?? pm
        : pm;
      const actorRole = roleOf(project, actorEmail);
      const actorName = uname(actorEmail);
      const actorJob = ujob(actorEmail);
      const createdDaysAgo = Math.max(1, 20 - index * 2);
      const statusLabel = STATUS_LABEL[task.status] ?? task.status;

      const hasCreated = await db.activityLog.findFirst({
        where: { projectId: project.id, entityId: task.id, type: "TASK_CREATED" },
      });
      if (!hasCreated) {
        await db.activityLog.create({
          data: {
            projectId: project.id,
            type: "TASK_CREATED",
            title: `وظیفه «${task.title}» ثبت شد`,
            actorId: uid(actorEmail),
            actorName,
            actorJobTitle: actorJob,
            actorProjectRole: actorRole,
            entityType: "TASK",
            entityId: task.id,
            detail: task.description || "ثبت وظیفهٔ جدید در پروژه",
            createdAt: daysFromNow(-createdDaysAgo),
          },
        });
        activitiesCreated += 1;
      }

      if (task.status !== "NOT_STARTED" && task.status !== "BACKLOG") {
        const hasStatus = await db.activityLog.findFirst({
          where: { projectId: project.id, entityId: task.id, type: "TASK_STATUS_CHANGED" },
        });
        if (!hasStatus) {
          await db.activityLog.create({
            data: {
              projectId: project.id,
              type: "TASK_STATUS_CHANGED",
              title: `وضعیت وظیفه «${task.title}» به «${statusLabel}» تغییر کرد`,
              actorId: uid(actorEmail),
              actorName,
              actorJobTitle: actorJob,
              actorProjectRole: actorRole,
              entityType: "TASK",
              entityId: task.id,
              beforeJson: JSON.stringify({ status: "NOT_STARTED" }),
              afterJson: JSON.stringify({ status: task.status }),
              createdAt: daysFromNow(-Math.max(0, createdDaysAgo - 2)),
            },
          });
          activitiesCreated += 1;
        }
      }

      if (task.status === "COMPLETED") {
        const hasDone = await db.activityLog.findFirst({
          where: { projectId: project.id, entityId: task.id, type: "TASK_COMPLETED" },
        });
        if (!hasDone) {
          await db.activityLog.create({
            data: {
              projectId: project.id,
              type: "TASK_COMPLETED",
              title: `وظیفه «${task.title}» انجام شد`,
              actorId: uid(actorEmail),
              actorName,
              actorJobTitle: actorJob,
              actorProjectRole: actorRole,
              entityType: "TASK",
              entityId: task.id,
              createdAt: daysFromNow(-Math.max(0, createdDaysAgo - 1)),
            },
          });
          activitiesCreated += 1;
        }
      }

      // یک منشن و اعلان برای برخی وظایف
      if (index % 3 === 0 && project.members.length > 1) {
        const mentioned = project.members.find((m) => m.user.email !== actorEmail);
        if (mentioned) {
          const hasMention = await db.taskMention.findFirst({
            where: { taskId: task.id, mentionedUserId: mentioned.userId },
          });
          if (!hasMention) {
            await db.taskMention.create({
              data: {
                taskId: task.id,
                mentionedUserId: mentioned.userId,
                context: "TASK",
                createdById: uid(actorEmail),
              },
            });
            mentionsCreated += 1;
            await db.notification.create({
              data: {
                userId: mentioned.userId,
                projectId: project.id,
                type: "TASK_MENTION",
                title: `در وظیفه «${task.title}» منشن شدید`,
                body: `${actorName} در پروژهٔ ${project.name} به شما اشاره کرد.`,
                link: `/projects/${project.id}?tab=tasks&task=${task.id}`,
                isRead: false,
                createdAt: daysFromNow(-Math.max(0, createdDaysAgo - 1)),
              },
            });
            notificationsCreated += 1;
          }
        }
      }
    }
  }

  // ── ۵. گزارش‌های روزانه و رویدادهای پروژه ──────────────────────────────
  for (const project of projects) {
    const pm = pmEmail(project);
    const existingLog = await db.dailyLog.findFirst({ where: { projectId: project.id } });
    if (!existingLog) {
      await db.dailyLog.create({
        data: {
          projectId: project.id,
          doneText: "پیشرفت وظایف اصلی پروژه و رفع بازخوردهای دورهٔ قبل",
          nextText: "ادامهٔ اجرای وظایف باز و آماده‌سازی بررسی ناظر",
          blockerText: project.status === "PAUSED" ? "پروژه تا تعیین تکلیف زیرساخت متوقف است." : "",
          isPublished: true,
          createdById: uid(pm)!,
          logDate: daysFromNow(-1),
        },
      });
      logsCreated += 1;
    }

    const existingEvent = await db.projectEvent.findFirst({ where: { projectId: project.id } });
    if (!existingEvent) {
      await db.projectEvent.create({
        data: {
          projectId: project.id,
          title: `جمع‌بندی هفتگی ${project.name}`,
          eventDate: daysFromNow(3),
        },
      });
      eventsCreated += 1;
    }
  }

  // ── ۶. اتصال وظایف به نقاط عطف و تکمیل وضعیت آن‌ها ─────────────────────
  for (const project of projects) {
    const pm = pmEmail(project);
    const milestones = project.milestones;
    if (milestones.length === 0) continue;
    const linked = project.tasks.filter((t) => t.type !== "EPIC" && t.type !== "SUBTASK");
    for (let mi = 0; mi < milestones.length; mi += 1) {
      const milestone = milestones[mi];
      const chunk = Math.ceil(linked.length / milestones.length);
      const start = mi * chunk;
      const assigned = linked.slice(start, start + chunk);
      for (const task of assigned) {
        await db.task.update({
          where: { id: task.id },
          data: { milestoneId: milestone.id },
        });
      }
      const statuses = assigned.map((t) => t.status);
      const allDone = assigned.length > 0 && statuses.every((s) => s === "COMPLETED");
      const anyProgress = statuses.some((s) => s === "IN_PROGRESS" || s === "IN_REVIEW");
      await db.milestone.update({
        where: { id: milestone.id },
        data: {
          ownerId: uid(pm),
          requiresApproval: mi === 0,
          status: allDone ? "COMPLETED" : anyProgress ? "IN_PROGRESS" : "PLANNED",
          approvedAt: allDone ? daysFromNow(-1) : null,
          approvedById: allDone ? uid("maryam@bidar.local") : null,
        },
      });
    }
  }

  console.log("Enrichment v1.6.6 completed:", {
    documentsCreated,
    versionsCreated,
    conversationsCreated,
    messagesCreated,
    chatRoomsCreated,
    chatMessagesCreated,
    activitiesCreated,
    mentionsCreated,
    notificationsCreated,
    logsCreated,
    eventsCreated,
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
