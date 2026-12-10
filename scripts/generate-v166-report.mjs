import fs from "node:fs";
import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  Table,
  TableRow,
  TableCell,
  WidthType,
  BorderStyle,
  ShadingType,
  AlignmentType,
  HeadingLevel,
  Footer,
  Header,
  PageNumber,
  PageOrientation,
  TableLayoutType,
  ImageRun,
  VerticalAlign,
} from "docx";

const FONT = { ascii: "Tahoma", hAnsi: "Tahoma", eastAsia: "Tahoma", cs: "Tahoma" };
const PURPLE = "53046C";
const PURPLE_LIGHT = "F3E8FF";
const PURPLE_MID = "7A4A9E";
const GOLD = "C99A2E";
const TEXT = "1F2937";
const MUTED = "5B6472";
const BORDER = "D8D2E4";
const WHITE = "FFFFFF";

const NB = { style: BorderStyle.NONE, size: 0, color: WHITE };
const noBorders = { top: NB, bottom: NB, left: NB, right: NB };
const allNoBorders = { ...noBorders, insideHorizontal: NB, insideVertical: NB };
const tableBorders = {
  top: { style: BorderStyle.SINGLE, size: 4, color: BORDER },
  bottom: { style: BorderStyle.SINGLE, size: 4, color: BORDER },
  left: { style: BorderStyle.SINGLE, size: 4, color: BORDER },
  right: { style: BorderStyle.SINGLE, size: 4, color: BORDER },
  insideHorizontal: { style: BorderStyle.SINGLE, size: 4, color: BORDER },
  insideVertical: { style: BorderStyle.SINGLE, size: 4, color: BORDER },
};

function run(text, opts = {}) {
  return new TextRun({
    text: String(text ?? ""),
    size: opts.size ?? 24,
    bold: Boolean(opts.bold),
    color: opts.color ?? TEXT,
    font: FONT,
    italics: Boolean(opts.italics),
  });
}

function p(text, opts = {}) {
  return new Paragraph({
    bidirectional: true,
    alignment: opts.align ?? AlignmentType.JUSTIFIED,
    spacing: { line: opts.line ?? 312, before: opts.before ?? 0, after: opts.after ?? 120 },
    indent: opts.indent,
    children: [run(text, opts)],
  });
}

function pr(runs, opts = {}) {
  return new Paragraph({
    bidirectional: true,
    alignment: opts.align ?? AlignmentType.JUSTIFIED,
    spacing: { line: opts.line ?? 312, before: opts.before ?? 0, after: opts.after ?? 120 },
    indent: opts.indent,
    children: runs,
  });
}

function h1(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_1,
    bidirectional: true,
    alignment: AlignmentType.RIGHT,
    spacing: { before: 420, after: 160 },
    children: [run(text, { size: 32, bold: true, color: PURPLE })],
  });
}

function h2(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_2,
    bidirectional: true,
    alignment: AlignmentType.RIGHT,
    spacing: { before: 300, after: 120 },
    children: [run(text, { size: 28, bold: true, color: PURPLE })],
  });
}

function h3(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_3,
    bidirectional: true,
    alignment: AlignmentType.RIGHT,
    spacing: { before: 220, after: 100 },
    children: [run(text, { size: 25, bold: true, color: PURPLE_MID })],
  });
}

function bullet(text, level = 0) {
  return new Paragraph({
    bidirectional: true,
    alignment: AlignmentType.JUSTIFIED,
    spacing: { line: 312, after: 80 },
    indent: { right: 360 + level * 300, left: 0 },
    children: [run("•  ", { size: 24, color: PURPLE, bold: true }), run(text, { size: 24 })],
  });
}

function cell(text, opts = {}) {
  const paragraphs = (Array.isArray(text) ? text : [text]).map((line) =>
    new Paragraph({
      bidirectional: true,
      alignment: opts.align ?? AlignmentType.RIGHT,
      spacing: { line: 312, before: 20, after: 20 },
      children: [run(line, { size: opts.size ?? 20, bold: opts.bold, color: opts.color ?? TEXT })],
    })
  );
  return new TableCell({
    width: opts.width ? { size: opts.width, type: WidthType.DXA } : undefined,
    shading: opts.fill ? { type: ShadingType.CLEAR, fill: opts.fill } : undefined,
    margins: { top: 80, bottom: 80, left: 120, right: 120 },
    verticalAlign: VerticalAlign.CENTER,
    children: paragraphs,
  });
}

function makeTable(headers, rows, widths, bodySize = 20) {
  const headerRow = new TableRow({
    tableHeader: true,
    cantSplit: true,
    children: headers.map((headerText, i) =>
      cell(headerText, {
        width: widths[i],
        fill: PURPLE,
        color: WHITE,
        bold: true,
        align: AlignmentType.CENTER,
        size: 20,
      })
    ),
  });
  const bodyRows = rows.map((row, ri) =>
    new TableRow({
      cantSplit: true,
      children: row.map((value, i) =>
        cell(value, {
          width: widths[i],
          fill: ri % 2 === 1 ? "FAF7FD" : WHITE,
          align: i === 0 ? AlignmentType.CENTER : AlignmentType.RIGHT,
          size: headers[i] === "رمز" ? 16 : bodySize,
        })
      ),
    })
  );
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    columnWidths: widths,
    layout: TableLayoutType.FIXED,
    visuallyRightToLeft: true,
    borders: tableBorders,
    rows: [headerRow, ...bodyRows],
  });
}

function caption(text) {
  return new Paragraph({
    bidirectional: true,
    alignment: AlignmentType.CENTER,
    spacing: { before: 60, after: 220 },
    children: [run(text, { size: 18, color: MUTED, italics: true })],
  });
}

function image(path, widthPx, heightPx, captionText) {
  return [
    new Paragraph({
      bidirectional: true,
      alignment: AlignmentType.CENTER,
      spacing: { before: 160, after: 40 },
      children: [
        new ImageRun({
          type: "png",
          data: fs.readFileSync(path),
          transformation: { width: widthPx, height: heightPx },
        }),
      ],
    }),
    caption(captionText),
  ];
}

function spacer(before = 120) {
  return new Paragraph({ spacing: { before, after: 0 }, children: [] });
}

// ── Cover ──────────────────────────────────────────────────────────────
function cover() {
  const metaLines = [
    "محصول: سامانهٔ مدیریت پروژهٔ بیدار",
    "نسخهٔ بررسی‌شده: ۱.۶.۶",
    "تاریخ گزارش: ۱۴۰۵/۰۹/۱۵",
    "تهیه‌کننده: تیم توسعهٔ بیدار",
  ];
  const children = [];
  children.push(new Paragraph({ spacing: { before: 900 }, children: [] }));
  children.push(
    new Paragraph({
      bidirectional: true,
      alignment: AlignmentType.RIGHT,
      indent: { right: 1100 },
      spacing: { after: 260 },
      children: [run("گزارش فنی", { size: 22, color: GOLD, bold: true })],
    })
  );
  children.push(
    new Paragraph({
      bidirectional: true,
      alignment: AlignmentType.RIGHT,
      indent: { right: 1100 },
      spacing: { after: 120, line: 1050, lineRule: "atLeast" },
      children: [run("گزارش بازبینی و تکمیل", { size: 74, bold: true, color: WHITE })],
    })
  );
  children.push(
    new Paragraph({
      bidirectional: true,
      alignment: AlignmentType.RIGHT,
      indent: { right: 1100 },
      spacing: { after: 300, line: 1050, lineRule: "atLeast" },
      children: [run("نسخهٔ ۱.۶.۶ سامانهٔ بیدار", { size: 74, bold: true, color: WHITE })],
    })
  );
  children.push(
    new Paragraph({
      bidirectional: true,
      alignment: AlignmentType.RIGHT,
      indent: { right: 1100, left: 1100 },
      spacing: { after: 260 },
      border: { bottom: { style: BorderStyle.SINGLE, size: 12, color: GOLD, space: 10 } },
      children: [],
    })
  );
  children.push(
    new Paragraph({
      bidirectional: true,
      alignment: AlignmentType.RIGHT,
      indent: { right: 1100, left: 1100 },
      spacing: { after: 500, line: 420 },
      children: [
        run("ممیزی سند تجربهٔ کاربری و عملکرد، تکمیل موارد ناقص و افزودن دادهٔ نمونهٔ سازمانی", {
          size: 30,
          color: "F3E8FF",
        }),
      ],
    })
  );
  for (const line of metaLines) {
    children.push(
      new Paragraph({
        bidirectional: true,
        alignment: AlignmentType.RIGHT,
        indent: { right: 1250, left: 1100 },
        spacing: { after: 90 },
        border: { right: { style: BorderStyle.SINGLE, size: 8, color: GOLD, space: 12 } },
        children: [run(line, { size: 22, color: "F3E8FF" })],
      })
    );
  }
  children.push(new Paragraph({ spacing: { before: 4000 }, children: [] }));
  children.push(
    new Paragraph({
      bidirectional: true,
      alignment: AlignmentType.RIGHT,
      indent: { right: 1100, left: 1100 },
      spacing: { before: 200 },
      border: { top: { style: BorderStyle.SINGLE, size: 4, color: "C9A9E8", space: 8 } },
      children: [run("بیدار · سامانهٔ مدیریت پروژه · نسخهٔ ۱.۶.۶", { size: 16, color: "E9D8F5" })],
    })
  );

  return [
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      layout: TableLayoutType.FIXED,
      borders: allNoBorders,
      rows: [
        new TableRow({
          height: { value: 16838, rule: "exact" },
          children: [
            new TableCell({
              shading: { type: ShadingType.CLEAR, fill: PURPLE },
              borders: noBorders,
              children,
            }),
          ],
        }),
      ],
    }),
  ];
}

// ── Body ───────────────────────────────────────────────────────────────
const body = [];

body.push(h1("۱. خلاصهٔ مدیریتی"));
body.push(
  p(
    "این گزارش نتیجهٔ بازبینی دقیق پیاده‌سازی نسخهٔ ۱.۶.۶ سامانهٔ مدیریت پروژهٔ بیدار در برابر سند «بازطراحی تجربهٔ کاربری و عملکرد» است. بازبینی نشان داد بخش عمدهٔ الزامات الزامی (P0) از پیش در سورس اجرا شده است؛ اما چند مورد ناقص یا ناقص‌الاجرا باقی مانده بود که در همین بازبینی تکمیل شدند. همچنین پایگاه دادهٔ نمونه با کاربران، پروژه‌ها، وظایف، اسناد، گفت‌وگوها و رویدادهای واقعی پر شد."
  )
);
body.push(
  p(
    "مهم‌ترین اصلاحات اعمال‌شده عبارت‌اند از: تکمیل شاخص «پروژه‌های نیازمند توجه» و ترتیب بخش‌های داشبورد، نمایش وظایف لغوشده در ستون «انجام شده» و افزودن نمای بک‌لاگ مستقل، باز شدن دیالوگ مرکزی وظیفه در صفحهٔ «وظایف من»، اتصال رکوردهای بازبینی ناظر و نسخه‌های اصلاحی به تاریخچهٔ وظیفه، و یکسان‌سازی فازهای پروژه و واژگان «کارها» با سند."
  )
);
body.push(
  p(
    "دادهٔ نمونه شامل ۱۱ کاربر با سمت‌های سازمانی مختلف، ۶ پروژه در وضعیت و فازهای متفاوت، ۴۹ وظیفه، ۲۱ سند با ۲۲ نسخه، ۱۱ نقطه عطف متصل به وظایف، ۷ گفت‌وگوی رسمی، ۵ گفت‌وگوی خصوصی، ۸۸ رویداد فعالیت، ۱۶ منشن و ۲۷ اعلان است. تمام حساب‌های جدید با رمز مشترک [removed-old-password] قابل ورود هستند و حساب‌های اصلی رمز قبلی خود را حفظ کرده‌اند."
  )
);
body.push(
  p(
    "راستی‌آزمایی نتیجهٔ مطلوب داده است: بررسی انواع TypeScript و Build Production بدون خطا انجام شد؛ ۳۹ کنترل ایستای امنیتی نسخهٔ ۱.۶.۵ موفق بود؛ آزمون مرورگر برای داشبورد، برد چهارستونه، بک‌لاگ، دیالوگ وظیفه، بازبینی ناظر، اسناد و تایم‌لاین و همچنین عرض موبایل ۳۹۰ پیکسل بدون سرریز افقی گذشت."
  )
);

body.push(h1("۲. دامنهٔ بازبینی و روش اجرا"));
body.push(
  p(
    "بازبینی بر سه محور انجام شد: مطابقت کد و داده با الزامات سند، بررسی رفتار واقعی رابط کاربری در مرورگر، و بررسی یکپارچگی و امنیت داده. برای هر الزام P0 و P1 سند، شواهد اجرا در سورس، مسیرهای سرور و رابط کاربری بررسی شد. مواردی که از پیش اجرا شده بودند بازنویسی نشدند و فقط موارد ناقص یا ناسازگار اصلاح شدند."
  )
);
body.push(
  p(
    "در ادامه، پایگاه دادهٔ محلی با یک اسکریپت افزایشی و Idempotent پر شد تا داده‌های قبلی حذف یا بازنویسی نشوند. سپس Build Production و سرور Standalone اجرا شد و سناریوهای کلیدی با Playwright آزموده شد. برای اطمینان از عدم بازگشت مسائل امنیتی، مجموعهٔ ۳۹ کنترلی نسخهٔ ۱.۶.۵ نیز مجدداً اجرا شد."
  )
);

body.push(h1("۳. وضعیت اجرای الزامات سند"));
body.push(
  p(
    "جدول زیر وضعیت الزامات الزامی (P0) سند را پس از این بازبینی نشان می‌دهد. عبارت «اجرا شده» یعنی مورد از قبل پیاده‌سازی شده و در این بازبینی تنها راستی‌آزمایی شده است؛ عبارت «تکمیل‌شده» یعنی مورد ناقص بوده و در این دوره اصلاح شده است."
  )
);
body.push(
  makeTable(
    ["ردیف", "الزام سند", "وضعیت", "شواهد و توضیح"],
    [
      ["۱", "نمایش پروژه‌ها بر اساس عضویت فعال، نه تخصیص وظیفه", "اجرا شده", "داشبورد و صفحهٔ پروژه‌ها فقط پروژه‌های عضویت فعال را نمایش می‌دهند؛ کارت پروژه مستقل از تخصیص وظیفه است."],
      ["۲", "حفظ مرز دسترسی پروژه و عدم نشت محتوا به غیرعضو", "اجرا شده", "لایهٔ دسترسی عضویت فعال و نقش معتبر را الزامی می‌کند؛ مدیر سامانهٔ غیرعضو نیز محتوا نمی‌بیند."],
      ["۳", "تغییر واژگان «کارها» به «وظایف» در کل رابط کاربری", "تکمیل‌شده", "عناوین منو، دکمه‌ها، فیلترها، تب‌ها، پیام‌ها و جدول‌ها یکسان‌سازی شدند؛ «کار جدید» به «ثبت وظیفه» تغییر کرد."],
      ["۴", "برد چهارستونه و انتقال برنامه‌ریزی‌نشده به Backlog", "تکمیل‌شده", "برد دقیقاً چهار ستون دارد؛ لغوشده در ستون «انجام شده» با تمایز بصری نمایش داده می‌شود و بک‌لاگ نمای مستقل دارد."],
      ["۵", "ثبت وظیفه بدون انتخاب وضعیت و قرارگیری خودکار در «انجام نشده»", "اجرا شده", "فرم ثبت وظیفه فیلد وضعیت ندارد و Server Action وضعیت پیش‌فرض را اعمال می‌کند."],
      ["۶", "رفع عرض برد و حذف اسکرول افقی در دسکتاپ", "اجرا شده", "چیدمان Grid چهارستونه با min-w-0 و ستون‌های منعطف؛ آزمون عرض ۱۴۴۰ پیکسل بدون سرریز."],
      ["۷", "باز شدن جزئیات وظیفه در Dialog مرکزی", "تکمیل‌شده", "در پروژه و در صفحهٔ «وظایف من» دیالوگ مرکزی باز می‌شود؛ بستن با Escape و بازگشت به فیلتر قبلی."],
      ["۸", "ثبت و نمایش تاریخچهٔ تغییر وضعیت با نام، زمان و نقش پروژه‌ای", "تکمیل‌شده", "Activity Log با snapshot نام، سمت و نقش پروژه‌ای ثبت می‌شود؛ رکوردهای بازبینی و اصلاح نیز به تاریخچه اضافه شدند."],
      ["۹", "نقاط عطف مبتنی بر وظایف و Timeline تک‌نوار", "اجرا شده", "نقطه عطف بدون وظیفه پذیرفته نمی‌شود؛ پیشرفت از وظایف وابسته محاسبه و خط زمانی یکپارچه نمایش داده می‌شود."],
      ["۱۰", "آپلود، دسته‌بندی و نسخه‌بندی اسناد با حفظ نسخه‌های قبلی", "اجرا شده", "سه دستهٔ PRD، فنی و محصول؛ ثبت نسخهٔ جدید، تاریخچه و بازگردانی نسخه بدون حذف نسخهٔ قبلی."],
      ["۱۱", "حذف نوار محیط آزمایشی از هدر و انتقال هشدار به پنل مدیر", "اجرا شده", "هدر عمومی پیام محیط ندارد؛ وضعیت محیط غیرتولیدی فقط در تنظیمات مدیر سامانه نمایش داده می‌شود."],
      ["۱۲", "نمایش نام سامانه و نسخهٔ جاری از منبع واحد", "اجرا شده", "متن «سامانهٔ مدیریت پروژهٔ بیدار · نسخهٔ ۱.۶.۶» از package.json خوانده می‌شود و در پوسته تکرار نمی‌شود."],
    ],
    [600, 2900, 1400, 3800]
  )
);
body.push(caption("جدول ۱ — وضعیت الزامات P0 سند نسخهٔ ۱.۶.۶"));

body.push(h1("۴. اصلاحات و تکمیل‌های اعمال‌شده"));
body.push(h2("۴.۱. داشبورد و شاخص‌های مدیریتی"));
body.push(
  p(
    "شاخص چهارم داشبورد که پیش‌تر «وظایف عقب‌افتاده» بود، به «پروژه‌های نیازمند توجه» تغییر کرد. این شاخص از سلامت واقعی پروژه (وجود وظیفهٔ عقب‌افتادهٔ مهم، مانع باز، تأخیر یا وضعیت توقف) محاسبه می‌شود و با کلیک، فیلتر «نیازمند توجه» را در صفحهٔ پروژه‌ها باز می‌کند. ترتیب بخش‌های داشبورد نیز مطابق سند بازچینی شد: شاخص‌ها، پروژه‌های من، فعالیت‌های اخیر، مرکز اقدام، برنامهٔ هفت روز آینده و وظایف من."
  )
);
body.push(
  p(
    "کارت پروژه به‌روزرسانی شد و اکنون مدیر پروژه، نزدیک‌ترین نقطه عطف، تعداد وظایف در حال انجام، وظایف منتظر بررسی و تعداد وظایف مهم عقب‌افتاده را نشان می‌دهد. بدین ترتیب کاربر بدون ورود به پروژه، تصویر مدیریتی کامل‌تری از وضعیت آن دریافت می‌کند."
  )
);

body.push(h2("۴.۲. برد وظایف، بک‌لاگ و فیلترها"));
body.push(
  p(
    "برد اصلی اکنون در هر دو سطح پروژه و «وظایف من» چهار ستون ثابت دارد: «انجام نشده»، «در حال انجام»، «در حال بررسی» و «انجام شده». ستون آخر وظایف تمام‌شده و لغوشده را با برچسب و رنگ متمایز نمایش می‌دهد و وظایف لغوشده در درصد پیشرفت واقعی لحاظ نمی‌شوند. نمای پیش‌فرض «همه وظایف» است تا ستون «انجام شده» خالی نماند."
  )
);
body.push(
  p(
    "بک‌لاگ به‌صورت نمای مستقل با شمارنده و دکمهٔ «انتقال به برد» در دسترس است. انتقال از بک‌لاگ یک رویداد قابل پیگیری در تاریخچه ایجاد می‌کند. فیلتر وضعیت، مسئول انجام، پروژه، اولویت و موعد به نوار ابزار اضافه شد و انتخاب وضعیت «بک‌لاگ» به‌طور خودکار به نمای بک‌لاگ می‌رود."
  )
);
body.push(
  p(
    "در موبایل، نمای پیش‌فرض از برد چهارستونه به فهرست خواناتر تغییر می‌کند تا کاربر با ستون‌های باریک و اسکرول افقی مواجه نشود. آزمون عرض ۳۹۰ پیکسل برای داشبورد، وظایف و پروژه‌ها بدون سرریز افقی گذشت."
  )
);
body.push(...image("scripts/report-assets/tasks.png", 600, 776, "تصویر ۱ — برد چهارستونه وظایف با نمای تمام‌شده/لغوشده"));

body.push(h2("۴.۳. دیالوگ مرکزی جزئیات وظیفه"));
body.push(
  p(
    "در صفحهٔ «وظایف من» کلیک روی عنوان یا دکمهٔ جزئیات، دیالوگ مرکزی همان وظیفه را باز می‌کند. دادهٔ دیالوگ از یک Server Action با کنترل عضویت پروژه خوانده می‌شود؛ بنابراین غیرعضو حتی با شناسهٔ وظیفه نیز به داده دسترسی پیدا نمی‌کند. دیالوگ شامل توضیحات، چک‌لیست، نظرات، پیوست‌ها، بازبینی ناظر و تاریخچهٔ تغییرات است و بستن آن فیلتر و موقعیت قبلی برد را حفظ می‌کند."
  )
);
body.push(
  p(
    "پیش از این بازبینی، رکوردهای بازبینی ناظر (TaskReview) و نسخه‌های اصلاحی (TaskRevision) به دادهٔ دیالوگ وصل نمی‌شدند؛ در نتیجه پنل بازبینی و بخشی از تاریخچه خالی می‌ماند. این اتصال اصلاح شد و اکنون دور باز، تصمیم ناظر، دلیل رد و اصلاحات انجام‌شده در دیالوگ نمایش داده می‌شود."
  )
);

body.push(h2("۴.۴. فازهای پروژه و واژگان"));
body.push(
  p(
    "فازهای «تحلیل و نیازمندی‌ها» و «بازبینی و تأیید» به کنار فازهای طراحی، توسعه، تست، استقرار و نگهداری اضافه شدند. برچسب وضعیت پروژه نیز با سند یکسان شد: فعال، در حال بهره‌برداری، متوقف، تکمیل‌شده و آرشیوشده. فاز و وضعیت دو مفهوم مستقل هستند و ثبت وظیفهٔ جدید، وضعیت پروژه را تغییر نمی‌دهد."
  )
);
body.push(
  p(
    "واژگان «کارها» در منوها، دکمه‌ها، تب‌ها، فیلترها، جدول‌ها، پیام‌های خالی و اعلان‌ها به «وظایف» تغییر کرد. برچسب وضعیت «شروع‌نشده» نیز مطابق سند به «انجام نشده» و برچسب تکمیل به «تمام‌شده» تغییر یافت. عنوان ستون آخر برد «انجام شده» و ستون اول «انجام نشده» است."
  )
);

body.push(h2("۴.۵. پوسته، محیط و دسترس‌پذیری"));
body.push(
  p(
    "نوار «محیط آزمایشی» از هدر عمومی حذف شده است. هشدار محیط غیرتولیدی فقط در «مدیریت سامانه ← تنظیمات عمومی» و برای مدیر سامانه نمایش داده می‌شود؛ در محیط عملیاتی هیچ پیام بازنشانی داده نمایش داده نمی‌شود. متن پوسته به «سامانهٔ مدیریت پروژهٔ بیدار · نسخهٔ ۱.۶.۶» تغییر کرده و شمارهٔ نسخه از package.json خوانده می‌شود."
  )
);
body.push(
  p(
    "دکمه‌های اصلی هر صفحه با ماهیت آن صفحه هم‌خوان هستند: «ثبت وظیفه» در وظایف، «پروژه جدید» در پروژه‌ها و «ثبت گزارش» در داشبورد. وضعیت‌ها علاوه بر رنگ، متن یا آیکون مشخص دارند و دیالوگ‌ها با صفحه‌کلید قابل استفاده هستند."
  )
);

body.push(h1("۵. دادهٔ نمونهٔ ایجادشده"));
body.push(
  p(
    "پایگاه دادهٔ نمونه با هدف نمایش تمام نقش‌ها و مسیرهای کاری پر شد. کاربران جدید با سمت‌های سازمانی خواسته‌شده ساخته شدند و هر کاربر در چند پروژه با نقش‌های پروژه‌ای متفاوت عضو است. حساب‌های اصلی رمز قبلی خود را حفظ کرده‌اند و حساب‌های جدید با رمز مشترک [removed-old-password] وارد می‌شوند."
  )
);

body.push(h2("۵.۱. کاربران و سمت‌های سازمانی"));
body.push(
  makeTable(
    ["نام و سمت سازمانی", "ایمیل", "نقش در پروژه‌ها", "رمز"],
    [
      ["مهدی کاظمی — مدیر فنی / مدیر سامانه", "dev@example.com", "مدیر پروژه در فروشگاه آنلاین و سایت معرفی شرکت؛ ناظر در پنل گزارش فروش", process.env.QA_DEV_PASSWORD ?? ""],
      ["سارا احمدی — مدیر مارکتینگ", "client@example.com", "مدیر پروژهٔ کمپین مارکتینگ؛ ناظر در فروشگاه و اپلیکیشن موبایل", process.env.QA_CLIENT_PASSWORD ?? ""],
      ["رضا نوری — توسعه‌دهنده", "reza@bidar.local", "مدیر پروژه در اپلیکیشن موبایل، پنل گزارش فروش و پشتیبان‌گیری", process.env.QA_DEMO_PASSWORD ?? ""],
      ["ندا صالحی — طراح گرافیست", "neda@bidar.local", "مجری در فروشگاه، اپلیکیشن، پنل گزارش، سایت و کمپین", process.env.QA_DEMO_PASSWORD ?? ""],
      ["علی رضایی — مدیر محصول", "ali@bidar.local", "مجری در فروشگاه و اپلیکیشن؛ ناظر در پنل گزارش و کمپین", process.env.QA_DEMO_PASSWORD ?? ""],
      ["مریم حسینی — مدیرعامل", "maryam@bidar.local", "ناظر در پنج پروژه", process.env.QA_DEMO_PASSWORD ?? ""],
      ["کاوه فرهادی — کارشناس مارکتینگ", "kaveh@bidar.local", "مجری در پنل گزارش فروش و کمپین مارکتینگ", process.env.QA_DEMO_PASSWORD ?? ""],
      ["الهام رستمی — کارشناس محصول", "elham@bidar.local", "مجری در کمپین مارکتینگ دیجیتال", process.env.QA_DEMO_PASSWORD ?? ""],
      ["پویا مرادی — کارشناس تضمین کیفیت", "pouya@bidar.local", "مجری در فروشگاه، پنل گزارش، سایت و پشتیبان‌گیری", process.env.QA_DEMO_PASSWORD ?? ""],
      ["نگار شریفی — مدیر فناوری اطلاعات", "negar@bidar.local", "عضو هیچ پروژه‌ای نیست؛ سناریوی مدیر سامانهٔ غیرعضو", process.env.QA_DEMO_PASSWORD ?? ""],
      ["امیر داوودی — حساب تعلیق‌شده", "amir@bidar.local", "ورود رد می‌شود", "—"],
    ],
    [2300, 2200, 2588, 1700],
    18
  )
);
body.push(caption("جدول ۲ — کاربران نمونه و سمت‌های سازمانی"));

body.push(h2("۵.۲. پروژه‌ها و وضعیت آن‌ها"));
body.push(
  makeTable(
    ["کد", "پروژه", "وضعیت", "فاز", "مدیر پروژه"],
    [
      ["BDR-1001", "فروشگاه آنلاین", "فعال", "توسعه و پیاده‌سازی", "مهدی کاظمی"],
      ["BDR-1002", "اپلیکیشن موبایل مشتریان", "فعال", "طراحی", "رضا نوری"],
      ["BDR-1003", "پنل گزارش فروش", "در حال بهره‌برداری", "نگهداری و توسعه مستمر", "رضا نوری"],
      ["BDR-1004", "سایت معرفی شرکت (نسخهٔ ۲)", "تکمیل‌شده", "استقرار", "مهدی کاظمی"],
      ["BDR-1005", "پشتیبان‌گیری خودکار", "متوقف", "تست و کنترل کیفیت", "رضا نوری"],
      ["BDR-1006", "کمپین مارکتینگ دیجیتال", "فعال", "تحلیل و نیازمندی‌ها", "سارا احمدی"],
    ],
    [1300, 3000, 1900, 2500, 1800]
  )
);
body.push(caption("جدول ۳ — پروژه‌های نمونه، وضعیت و فاز"));

body.push(h2("۵.۳. حجم داده‌های ایجادشده"));
body.push(
  makeTable(
    ["نوع داده", "تعداد", "توضیح"],
    [
      ["کاربر", "۱۱", "شامل مدیر سامانه، مدیران، کارشناسان و حساب تعلیق‌شده"],
      ["پروژه", "۶", "در وضعیت‌های فعال، بهره‌برداری، متوقف و تکمیل‌شده"],
      ["عضویت پروژه", "۳۱", "نقش‌های مدیر پروژه، مجری و ناظر"],
      ["وظیفه", "۴۹", "در هشت وضعیت از بک‌لاگ تا لغوشده"],
      ["سند", "۲۱", "در سه دستهٔ PRD، فنی و محصول"],
      ["نسخهٔ سند", "۲۲", "شامل نسخهٔ دوم برای PRD فروشگاه"],
      ["نقطه عطف", "۱۱", "متصل به وظایف و با پیشرفت محاسبه‌شده"],
      ["گفت‌وگوی رسمی", "۷", "با ۲۱ پیام"],
      ["گفت‌وگوی خصوصی", "۵", "با ۱۲ پیام"],
      ["رویداد فعالیت", "۸۸", "شامل ایجاد، تغییر وضعیت، تکمیل، نظر و منشن"],
      ["منشن وظیفه", "۱۶", "با اعلان مرتبط"],
      ["اعلان", "۲۷", "منشن، واگذاری و رویدادهای پروژه"],
      ["گزارش روزانه", "۹", "در پنج پروژه"],
      ["رویداد تقویم", "۶", "برای برنامهٔ هفت روز آینده"],
      ["نسخهٔ محصول", "۵", "در سه پروژه"],
      ["گزارش وضعیت", "۶", "برای هر شش پروژه"],
    ],
    [2600, 1200, 4900]
  )
);
body.push(caption("جدول ۴ — حجم داده‌های نمونه پس از پر کردن پایگاه داده"));

body.push(h2("۵.۴. سناریوهای پیشنهادی برای مشاهده"));
body.push(bullet("ورود با سارا احمدی (مدیر مارکتینگ) و مشاهدهٔ داشبورد، مرکز اقدام و پروژهٔ کمپین مارکتینگ."));
body.push(bullet("ورود با رضا نوری (توسعه‌دهنده) و مشاهدهٔ وظایف در چند پروژه با نقش‌های متفاوت."));
body.push(bullet("ورود با الهام رستمی (کارشناس محصول) و مشاهدهٔ پروژهٔ کمپین و وظایف تحلیل محصول."));
body.push(bullet("ورود با نگار شریفی (مدیر سامانهٔ غیرعضو) و آزمودن عدم دسترسی به محتوای پروژه‌ها."));
body.push(bullet("مشاهدهٔ صفحهٔ «وظایف من» و کلیک روی کارت برای باز شدن دیالوگ مرکزی و تاریخچهٔ وظیفه."));

body.push(h1("۶. راستی‌آزمایی و نتایج آزمون"));
body.push(
  p(
    "پس از اعمال اصلاحات و پر کردن داده، بررسی‌های زیر اجرا شد. هیچ خطای نوع یا ساخت در خروجی نبود و همهٔ سناریوهای کلیدی رابط کاربری با موفقیت اجرا شدند."
  )
);
body.push(
  makeTable(
    ["آزمون", "نتیجه", "توضیح"],
    [
      ["بررسی انواع TypeScript", "موفق", "tsc --noEmit بدون خطا"],
      ["Build Production", "موفق", "ساخت Standalone و کپی static/public"],
      ["کنترل‌های امنیتی نسخهٔ ۱.۶.۵", "۳۹ از ۳۹", "بازبینی ایستای کد و بستهٔ انتشار"],
      ["داشبورد", "موفق", "چهار شاخص، پروژه‌های عضو، فعالیت‌های اخیر، مرکز اقدام، برنامهٔ هفت روز و وظایف من"],
      ["برد وظایف", "موفق", "چهار ستون، نمایش لغوشده، بک‌لاگ، فیلتر وضعیت/مسئول/پروژه"],
      ["دیالوگ وظیفه", "موفق", "باز شدن مرکزی، تاریخچه، بازبینی ناظر و بستن با Escape"],
      ["بازبینی ناظر", "موفق", "نمایش دور باز و دکمه‌های تأیید/رد"],
      ["اسناد", "موفق", "سه دسته، بارگذاری، تاریخچهٔ نسخه و ثبت نسخهٔ جدید"],
      ["تایم‌لاین", "موفق", "خط مشترک با دایره‌های شماره‌دار و پیشرفت نقاط عطف"],
      ["موبایل ۳۹۰px", "موفق", "بدون سرریز افقی در داشبورد، وظایف و پروژه‌ها"],
    ],
    [3200, 1400, 4100]
  )
);
body.push(caption("جدول ۵ — خلاصهٔ راستی‌آزمایی"));
body.push(...image("scripts/report-assets/dashboard-top.png", 600, 583, "تصویر ۲ — داشبورد نسخهٔ ۱.۶.۶ با چهار شاخص و کارت پروژه‌های عضو"));
body.push(...image("scripts/report-assets/roadmap.png", 600, 706, "تصویر ۳ — خط زمانی یکپارچه و نقاط عطف متصل به وظایف"));

body.push(h1("۷. استقرار، پشتیبان‌گیری و Rollback"));
body.push(
  p(
    "استقرار با اسکریپت build-zcode-stage و ابزار site-deploy انجام می‌شود. این اسکریپت پایگاه دادهٔ محلی را در مسیر db/custom.db به بستهٔ استقرار اضافه می‌کند و در زمان راه‌اندازی، در صورت متفاوت بودن نسخهٔ بسته، آن را در مسیر دادهٔ نمونه قرار می‌دهد. برای اعمال دادهٔ جدید روی نمونهٔ ابری، شمارهٔ PKG_DB_VERSION باید نسبت به نسخهٔ قبلی تغییر کند؛ در غیر این صورت نمونهٔ موجود دادهٔ بستهٔ جدید را بازنشانی نمی‌کند."
  )
);
body.push(
  p(
    "پیش از هر مهاجرت یا بازنشانی، از پایگاه داده نسخهٔ پشتیبان تهیه شود. در این بازبینی نسخهٔ پشتیبان پیش از پر کردن داده در مسیر db/backups/custom-pre-seed-166.db ذخیره شد. اسکریپت‌های مهاجرت Idempotent هستند و اجرای مجدد آن‌ها ستون‌های موجود را دور می‌زند. برای Rollback می‌توان نسخهٔ قبلی بسته را مستقر کرد یا فایل پشتیبان را در مسیر داده جایگزین نمود."
  )
);
body.push(
  p(
    "نکتهٔ مهم: بازنشانی دادهٔ نمونهٔ ابری، داده‌های موجود همان نمونه را جایگزین می‌کند. اگر روی نمونهٔ ابری دادهٔ واقعی ثبت شده است، پیش از استقرار از آن نسخهٔ پشتیبان تهیه و مسیر بازگردانی مشخص شود."
  )
);

body.push(h1("۸. محدودیت‌ها و موارد باقیمانده"));
body.push(
  p(
    "موارد زیر در این نسخه عمداً یا به‌دلیل محدودیت فنی باز مانده‌اند و باید در برنامه‌ریزی نسخه‌های بعد لحاظ شوند:"
  )
);
body.push(bullet("محدودکنندهٔ نرخ درون‌پردازشی است و بین چند نمونه به اشتراک گذاشته نمی‌شود؛ مهاجرت به ذخیره‌ساز مشترک باز است."));
body.push(bullet("Prisma 6 از چرخهٔ پشتیبانی خارج شده است؛ ارتقای کنترل‌شده به Prisma 7 نیازمند مهاجرت و آزمون جداگانه است."));
body.push(bullet("CSP محیط عملیاتی هنوز unsafe-inline دارد؛ مهاجرت به nonce برای حذف آن در نسخهٔ بعد پیشنهاد می‌شود."));
body.push(bullet("API دانلود بکاپ، فایل SQLite را در حافظه می‌خواند؛ برای پایگاه‌های بزرگ باید به Streaming یا Snapshot تغییر یابد."));
body.push(bullet("گفت‌وگوی گروهی پروژه در نسخهٔ ۱.۵ غیرفعال شده است؛ داده‌های گفت‌وگوی رسمی و پیام خصوصی در این نسخه پر شده‌اند."));
body.push(bullet("دسته‌بندی سفارشی اسناد، مقایسهٔ نسخه‌ها و فیلترهای پیشرفتهٔ تایم‌لاین از موارد P2 سند هستند و در این نسخه اجرا نشده‌اند."));
body.push(bullet("فایل‌های پیوست در نمونهٔ ابری به فضای موقت نمونه وابسته‌اند و پس از بازیابی نمونه ممکن است از بین بروند."));

body.push(h1("۹. نتیجه‌گیری"));
body.push(
  p(
    "نسخهٔ ۱.۶.۶ پس از این بازبینی از نظر الزامات الزامی سند در وضعیت قابل قبولی قرار دارد. موارد ناقص داشبورد، برد، دیالوگ، تاریخچه و فازها تکمیل شدند و پایگاه دادهٔ نمونه با کاربران، پروژه‌ها، وظایف، اسناد و گفت‌وگوهای واقعی پر شد. راستی‌آزمایی‌های نوع، ساخت، امنیت و رابط کاربری موفق بودند."
  )
);
body.push(
  p(
    "پیشنهاد می‌شود در گام بعد، موارد P1 و P2 سند (فیلترهای پیشرفته، دسته‌بندی سفارشی اسناد و مقایسهٔ نسخه‌ها) و همچنین ارتقای Prisma و مهاجرت CSP به nonce در یک برنامهٔ جداگانه پیگیری شوند. برای نگهداری دادهٔ نمونه، پشتیبان‌گیری پیش از هر استقرار الزامی است."
  )
);

// ── Document ───────────────────────────────────────────────────────────
const doc = new Document({
  creator: "تیم توسعهٔ بیدار",
  title: "گزارش بازبینی و تکمیل نسخهٔ ۱.۶.۶",
  description: "ممیزی سند UX/UI و عملکرد نسخهٔ ۱.۶.۶ سامانهٔ مدیریت پروژهٔ بیدار",
  styles: {
    default: {
      document: {
        run: { font: FONT, size: 24, color: TEXT },
        paragraph: { spacing: { line: 312 } },
      },
      heading1: { run: { font: FONT, size: 32, bold: true, color: PURPLE } },
      heading2: { run: { font: FONT, size: 28, bold: true, color: PURPLE } },
      heading3: { run: { font: FONT, size: 25, bold: true, color: PURPLE_MID } },
    },
  },
  sections: [
    {
      properties: {
        page: {
          size: { width: 11906, height: 16838, orientation: PageOrientation.PORTRAIT },
          margin: { top: 0, bottom: 0, left: 0, right: 0 },
        },
      },
      children: cover(),
    },
    {
      properties: {
        page: {
          size: { width: 11906, height: 16838, orientation: PageOrientation.PORTRAIT },
          margin: { top: 1440, bottom: 1440, left: 1417, right: 1701 },
          pageNumbers: { start: 1 },
        },
      },
      headers: {
        default: new Header({
          children: [
            new Paragraph({
              bidirectional: true,
              alignment: AlignmentType.RIGHT,
              spacing: { after: 80 },
              border: { bottom: { style: BorderStyle.SINGLE, size: 4, color: BORDER, space: 6 } },
              children: [
                run("گزارش بازبینی و تکمیل نسخهٔ ۱.۶.۶ — سامانهٔ مدیریت پروژهٔ بیدار", {
                  size: 16,
                  color: MUTED,
                }),
              ],
            }),
          ],
        }),
      },
      footers: {
        default: new Footer({
          children: [
            new Paragraph({
              bidirectional: true,
              alignment: AlignmentType.CENTER,
              children: [
                new TextRun({ children: [PageNumber.CURRENT], size: 16, color: MUTED, font: FONT }),
              ],
            }),
          ],
        }),
      },
      children: body,
    },
  ],
});

Packer.toBuffer(doc).then((buffer) => {
  fs.writeFileSync("/home/z/my-project/download/BEIDAR-v1.6.6-review-report.docx", buffer);
  console.log("written", buffer.length);
});
