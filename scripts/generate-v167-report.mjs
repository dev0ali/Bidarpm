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
    children: [run(text, opts)],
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

function bullet(text) {
  return new Paragraph({
    bidirectional: true,
    alignment: AlignmentType.JUSTIFIED,
    spacing: { line: 312, after: 80 },
    indent: { right: 360 },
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
      cell(headerText, { width: widths[i], fill: PURPLE, color: WHITE, bold: true, align: AlignmentType.CENTER, size: 20 })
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
          size: bodySize,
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
      children: [new ImageRun({ type: "png", data: fs.readFileSync(path), transformation: { width: widthPx, height: heightPx } })],
    }),
    caption(captionText),
  ];
}

function cover() {
  const metaLines = [
    "محصول: سامانهٔ مدیریت پروژهٔ بیدار",
    "نسخهٔ پیاده‌سازی‌شده: ۱.۶.۷",
    "تاریخ گزارش: ۱۴۰۵/۰۹/۱۶",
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
      children: [run("گزارش پیاده‌سازی", { size: 22, color: GOLD, bold: true })],
    })
  );
  children.push(
    new Paragraph({
      bidirectional: true,
      alignment: AlignmentType.RIGHT,
      indent: { right: 1100 },
      spacing: { after: 120, line: 1050, lineRule: "atLeast" },
      children: [run("نسخهٔ ۱.۶.۷ — مدیریت", { size: 74, bold: true, color: WHITE })],
    })
  );
  children.push(
    new Paragraph({
      bidirectional: true,
      alignment: AlignmentType.RIGHT,
      indent: { right: 1100 },
      spacing: { after: 300, line: 1050, lineRule: "atLeast" },
      children: [run("تیم‌محور پروژه", { size: 74, bold: true, color: WHITE })],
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
        run("تیم در سطح پروژه، محرمانگی بین‌تیمی، گردش درخواست و وظیفه و بازطراحی داشبورد و افراد", {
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
      children: [run("بیدار · سامانهٔ مدیریت پروژه · نسخهٔ ۱.۶.۷", { size: 16, color: "E9D8F5" })],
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
            new TableCell({ shading: { type: ShadingType.CLEAR, fill: PURPLE }, borders: noBorders, children }),
          ],
        }),
      ],
    }),
  ];
}

const body = [];

body.push(h1("۱. خلاصهٔ مدیریتی"));
body.push(
  p(
    "نسخهٔ ۱.۶.۷ مطابق سند «مدیریت تیم‌محور پروژه و بازطراحی تجربهٔ کاربری» پیاده‌سازی شد. تغییر بنیادی این نسخه آن است که تیم، موجودیتی وابسته به پروژه است و نه ویژگی ثابت کاربر؛ هر کاربر می‌تواند در هر پروژه تیم متفاوتی داشته باشد و عضویت در پروژه به‌تنهایی مجوز مشاهدهٔ تمام وظایف آن پروژه نیست."
  )
);
body.push(
  p(
    "در این نسخه مدل دادهٔ تیمی (ProjectTeam و TeamVisibilityGrant)، اتصال عضویت پروژه به تیم، محدودسازی همهٔ نقاط مشاهدهٔ داده به محدودهٔ تیمی، دسترسی بین‌تیمی با پیش‌فرض بسته، گردش درخواست تا وظیفه با تبدیل انحصاری مدیر پروژه، سیاست ویرایش پنج‌دقیقه‌ای، حذف دعوت ایمیلی، بازطراحی داشبورد («وظایف پیش‌رو» و «وظایف من») و بخش «افراد و تیم‌ها» با گزارش عملکرد فرد پیاده‌سازی شد. الزامات نسخهٔ ۱.۶.۶ که تغییر نکرده بودند (برد چهارستونه، بک‌لاگ، دیالوگ مرکزی، نقاط عطف، تایم‌لاین تک‌نوار، اسناد نسخه‌دار) حفظ شدند."
  )
);
body.push(
  p(
    "راستی‌آزمایی شامل بررسی انواع TypeScript و Build Production، تکرار ۳۹ کنترل امنیتی نسخهٔ ۱.۶.۵، ۱۴ سناریوی مرورگر محلی و ۶ سناریو روی محیط منتشرشده بود؛ همه موفق گزارش شده‌اند. نسخهٔ ۱.۶.۷ با پایگاه دادهٔ به‌روزشده روی نمونهٔ عمومی مستقر شد."
  )
);

body.push(h1("۲. مدل تیمی و دسترسی"));
body.push(h2("۲.۱. تیم در سطح پروژه و عضویت"));
body.push(
  p(
    "مدل ProjectTeam با نام، توضیح، وضعیت فعال/آرشیو و ترتیب به پروژه متصل است. عضویت پروژه (ProjectMember) به تیم اصلی همان پروژه متصل می‌شود؛ افزودن عضو با انتخاب هم‌زمان نقش و تیم انجام می‌گیرد و تغییر تیم عضو با ثبت رویداد در تاریخچه همراه است. پروژه‌های جدید در ویزارد ساخت با «نام تیم پیش‌فرض» (پیش‌فرض: تیم توسعه) ساخته می‌شوند و همهٔ اعضای اولیه به همان تیم متصل می‌شوند. مهاجرت ارتقا برای پروژه‌های موجود تیم پیش‌فرض ساخت، اعضا و وظایف را به آن متصل کرد و هیچ داده‌ای حذف نشد."
  )
);
body.push(
  p(
    "وظیفه در زمان ثبت به «تیم مالک» متصل می‌شود و این اتصال از تیم فعلی سازنده یا مسئول استنتاج نمی‌شود. عضو عادی همیشه وظیفه را در تیم خود ثبت می‌کند؛ فقط مدیر پروژه می‌تواند تیم مالک را انتخاب یا بعداً تغییر دهد. وظایف بدون مسئول به تیم مالک فعلی خود باقی می‌مانند و انتقال عضو به تیم دیگر، وظایف گذشته را بازنویسی نمی‌کند."
  )
);
body.push(h2("۲.۲. محدودهٔ دید بر اساس نقش"));
body.push(
  makeTable(
    ["نقش", "دید پیش‌فرض", "توضیح"],
    [
      ["مدیر پروژه", "همهٔ تیم‌های همان پروژه", "مدیریت تیم‌ها، اعضا، تخصیص تیم مالک و گزارش همهٔ تیم‌ها"],
      ["ناظر پروژه", "بدون دید خودکار", "فقط با مجوز صریح مدیر پروژه در «دسترسی بین تیم‌ها»"],
      ["عضو اجرایی", "تیم خود + مجوزهای صریح", "وظایف مسئولیت مستقیم او حتی از تیم دیگر در «وظایف من» دیده می‌شود"],
      ["مدیر سامانهٔ غیرعضو", "هیچ محتوایی", "مطابق سیاست نسخهٔ ۱.۶.۵ حفظ شد"],
    ],
    [1800, 2800, 4100]
  )
);
body.push(caption("جدول ۱ — محدودهٔ دید پیش‌فرض نقش‌های پروژه‌ای"));

body.push(h2("۲.۳. دسترسی بین‌تیمی با پیش‌فرض بسته"));
body.push(
  p(
    "مدل TeamVisibilityGrant مجوز مشاهدهٔ داده‌های یک تیم مبدأ را برای یک تیم مقصد کامل یا اشخاص مشخص، به تفکیک نوع داده (وظایف، گزارش‌ها، فعالیت‌ها یا همه) ثبت می‌کند. مشاهده فقط‌خواندنی است و با مجوز اقدام (ویرایش، تبدیل، مدیریت اعضا) یکسان نیست. لغو مجوز بلافاصله در درخواست‌های بعدی اعمال می‌شود و ایجاد/لغو مجوز در تاریخچهٔ مدیریتی ثبت می‌گردد. در تنظیمات هر پروژه بخش «دسترسی بین تیم‌ها» فهرست مجوزهای فعال، فرم صدور مجوز و دکمهٔ لغو را در اختیار مدیر پروژه می‌گذارد."
  )
);
body.push(
  p(
    "لایهٔ مرکزی team-scope.ts این سیاست را ارزیابی می‌کند و در برد وظایف، صفحهٔ وظایف من، داشبورد، تقویم، جست‌وجوی سراسری، دیالوگ وظیفه، شمارنده‌ها، فعالیت‌ها و گزارش‌ها اعمال شده است؛ فیلتر رابط کاربری جایگزین کنترل سمت سرور نیست. آزمون عدم نشت اطلاعات با ورود عضو تیم طراحی به پروژهٔ فروشگاه انجام شد: وظایف تیم توسعه در برد، فهرست و payload صفحه حضور ندارند."
  )
);

body.push(h1("۳. داشبورد، برد وظایف و درخواست‌ها"));
body.push(h2("۳.۱. وظایف پیش‌رو و وظایف من"));
body.push(
  p(
    "باکس «برنامهٔ ۷ روز آینده» به «وظایف پیش‌رو» تغییر کرد. فهرست فقط از وظایف تیم‌های مجاز کاربر ساخته می‌شود، با بازهٔ پویا (۷ → ۱۴ → ۳۰ → ۶۰ روز) تا تعداد هدف (۶ مورد) تأمین شود و اگر داده کافی نبود، تعداد واقعی نمایش داده می‌شود. ترتیب: ابتدا وظایف عقب‌افتاده با برچسب مشخص بر اساس اولویت، سپس نزدیک‌ترین موعد و اولویت. وظایف تمام‌شده و لغوشده نمایش داده نمی‌شوند و هر آیتم نام پروژه، تیم، مسئول و موعد را نشان می‌دهد."
  )
);
body.push(
  p(
    "«وظایف من» بر اساس مسئولیت مستقیم و منشن‌های ساختاریافتهٔ اقدام‌محور (TaskMention) ساخته می‌شود و با «وظایف پیش‌رو» و فهرست تیمی خلط نمی‌شود؛ آیتمی که هم مسئولیت و هم منشن دارد یک‌بار نمایش داده می‌شود. فعالیت‌های اخیر داشبورد نیز به محدودهٔ تیمی کاربر محدود شد و رویدادها با تیمِ لحظهٔ رویداد ثبت می‌گردند."
  )
);
body.push(h2("۳.۲. برد وظایف و کارت‌ها"));
body.push(
  p(
    "ساختار برد چهارستونه و بک‌لاگ نسخهٔ ۱.۶.۶ حفظ شد و به‌صورت پیش‌فرض فقط وظایف تیم‌های مجاز را نشان می‌دهد. کارت وظیفه و ردیف جدول، نشان تیم مالک را دارند و مدیر پروژه می‌تواند تیم مالک را از دیالوگ جزئیات تغییر دهد. فیلتر وضعیت پس از Drag & Drop موفق، در صورت خروج نتیجه از فیلتر جاری به‌طور خودکار به «همه» بازمی‌گردد و پیام راهنما نمایش داده می‌شود؛ سایر فیلترها حفظ می‌شوند. دکمهٔ «ذخیره نما» و نماهای ذخیره‌شدهٔ قدیمی از برد حذف شدند تا فقط یک نوار فیلتر اصلی باقی بماند."
  )
);
body.push(...image("scripts/report-assets/v167-board.png", 600, 417, "تصویر ۱ — برد وظایف با محدودهٔ تیمی و نشان تیم مالک"));
body.push(h2("۳.۳. درخواست‌ها و تبدیل به وظیفه"));
body.push(
  p(
    "درخواست‌ها از وظایف داخلی تیم‌ها جدا هستند؛ ثبت درخواست وظیفه‌ای در تیم مقصد نمی‌سازد و دسترسی به وظایف آن تیم نمی‌دهد. تبدیل درخواست به وظیفه فقط برای مدیر پروژه باز است، انتخاب تیم مقصد اجباری است و ساخت وظیفه، اتصال به درخواست و تغییر وضعیت درخواست در یک تراکنش انجام می‌شود تا تبدیل تکراری رخ ندهد. رویداد تبدیل شامل درخواست، مدیر پروژه، تیم مقصد و وظیفهٔ ساخته‌شده است."
  )
);
body.push(
  p(
    "سیاست ویرایش هر دو موجودیت اصلاح شد: سازنده تا ۵ دقیقه پس از ثبت و مدیر پروژه همیشه اجازهٔ ویرایش دارد؛ مهلت با ساعت سرور و زمان ثبت معتبر محاسبه می‌شود و Server Action نیز همان کنترل را انجام می‌دهد. پیام‌های خطا دقیق‌اند (مثلاً «مهلت ۵ دقیقه‌ای ویرایش وظیفه پایان یافته است؛ ویرایش مشخصات فقط توسط مدیر پروژه امکان‌پذیر است») و تاریخچهٔ ویرایش با مقادیر قبل/بعد ثبت می‌شود. در دیالوگ وظیفه، برای کاربر بدون مجوز ویرایش، بنر راهنما نمایش داده می‌شود و فیلدهای اصلی قفل می‌شوند؛ تغییر وضعیت و ثبت یادداشت برای او باز است."
  )
);

body.push(h1("۴. اعضا، افراد و عملکرد فرد"));
body.push(h2("۴.۱. حذف دعوت ایمیلی و مدیریت اعضا"));
body.push(
  p(
    "از فرم افزودن عضو پروژه، جریان دعوت ایمیلی حذف شد؛ انتخاب فقط از کاربران ثبت‌نام‌شدهٔ سامانه انجام می‌شود و در صورت نبود حساب، پیام راهنما ایجاد حساب را از مسیر مدیریت کاربران لازم می‌داند. برای هر عضو، نقش پروژه‌ای و تیم در همان پروژه اجباری است و تغییر نقش یا تیم در تاریخچه ثبت می‌شود. حذف عضویت به‌صورت غیرفعال‌سازی حفظ تاریخچه انجام می‌گیرد."
  )
);
body.push(h2("۴.۲. صفحهٔ افراد و تیم‌ها و گزارش عملکرد"));
body.push(
  p(
    "در صفحهٔ «افراد و تیم‌ها» برای هر شخص دکمهٔ «مشاهدهٔ پروژه‌ها و تیم‌ها» جدولی از پروژه‌های مشترک با نقش پروژه‌ای، تیم و وضعیت عضویت نشان می‌دهد؛ این فهرست فقط در محدودهٔ پروژه‌هایی است که بیننده عضو آن‌هاست. مدیر پروژه همچنین دکمهٔ مستقل «عملکرد فرد» را دارد که دیالوگ تحلیلی با فیلتر پروژه و بازهٔ زمانی باز می‌کند: وظایف تمام‌شده، باز، برگشتی، منتظر بررسی و لغوشده (جدا از موفق)، آخرین وظایف تمام‌شده، آخرین گزارش‌های روزانه و فعالیت‌های اخیر. تغییر تیم فعلی، فعالیت‌های تاریخی را به تیم جدید نسبت نمی‌دهد."
  )
);
body.push(...image("scripts/report-assets/v167-performance.png", 600, 417, "تصویر ۲ — دیالوگ عملکرد فرد برای مدیر پروژه"));

body.push(h1("۵. تنظیمات پروژه و مهاجرت داده"));
body.push(
  p(
    "تنظیمات پروژه شامل بخش «تیم‌های پروژه» (ایجاد، ویرایش، آرشیو با انتقال وظایف و شمارش اعضا/وظایف باز) و «دسترسی بین تیم‌ها» است. مهاجرت v1_6_7_project_teams افزایشی و بدون حذف داده اجرا شد: ساخت تیم پیش‌فرض برای هر پروژه، اتصال اعضا و وظایف، افزودن فیلد تیم به رویدادهای فعالیت و پیوند درخواست به تیم مبدأ/مقصد. دادهٔ نمونه پس از مهاجرت بازآرایی شد تا سناریوهای واقعی تیمی پوشش داده شود:"
  )
);
body.push(
  makeTable(
    ["پروژه", "تیم‌ها", "توضیح"],
    [
      ["فروشگاه آنلاین", "تیم توسعه + طراحی محصول", "رضا/پویا/علی در توسعه و ندا در طراحی؛ ناظران بدون تیم با مجوز مشاهدهٔ طراحی"],
      ["اپلیکیشن موبایل", "تیم اپلیکیشن", "رضا، علی و ندا"],
      ["پنل گزارش فروش", "تیم گزارش‌گیری", "ندا، پویا و کاوه"],
      ["کمپین مارکتینگ", "تیم محتوا + تیم طراحی کمپین", "سارا/کاوه/الهام در محتوا و ندا در طراحی؛ مجوز گزارش برای علی"],
      ["سایت معرفی شرکت", "تیم توسعه", "ندا و پویا"],
      ["پشتیبان‌گیری خودکار", "تیم توسعه", "پویا"],
    ],
    [2400, 3000, 3400]
  )
);
body.push(caption("جدول ۲ — چیدمان تیم‌های نمونه پس از مهاجرت"));
body.push(...image("scripts/report-assets/v167-settings-top.png", 600, 1000, "تصویر ۳ — تنظیمات پروژه: تیم‌ها و دسترسی بین تیم‌ها"));

body.push(h1("۶. راستی‌آزمایی و استقرار"));
body.push(
  makeTable(
    ["آزمون", "نتیجه", "توضیح"],
    [
      ["بررسی انواع TypeScript", "موفق", "بدون خطا پس از تمام تغییرات"],
      ["Build Production", "موفق", "ساخت Standalone برای استقرار"],
      ["کنترل‌های امنیتی نسخهٔ ۱.۶.۵", "۳۹ از ۳۹", "بدون بازگشت مسائل امنیتی"],
      ["ممیزی تیمی (۱۴ سناریو)", "۱۴ از ۱۴", "محدودسازی برد، نشان تیم، تنظیمات تیم‌ها، مجوز بین‌تیمی، افراد و عملکرد فرد"],
      ["آزمون محیط منتشرشده", "۶ از ۶", "ورود عضو تیم، نسخهٔ ۱.۶.۷، وظایف پیش‌رو و محدودهٔ تیمی روی نمونهٔ عمومی"],
      ["موبایل ۳۹۰px", "موفق", "بدون سرریز افقی در داشبورد، وظایف و پروژه‌ها"],
    ],
    [3200, 1400, 4100]
  )
);
body.push(caption("جدول ۳ — خلاصهٔ راستی‌آزمایی نسخهٔ ۱.۶.۷"));
body.push(...image("scripts/report-assets/v167-live-dashboard.png", 600, 417, "تصویر ۴ — داشبورد نسخهٔ ۱.۶.۷ روی محیط منتشرشده"));
body.push(
  p(
    "استقرار با همان خط لولهٔ قبلی انجام شد: ساخت بستهٔ Standalone، افزودن Migration تیمی به بسته، ارتقای شمارهٔ نسخهٔ پایگاه دادهٔ بسته (PKG_DB_VERSION) برای بازنشانی کنترل‌شدهٔ دادهٔ نمونه و انتشار روی نمونهٔ عمومی. پیش از مهاجرت، نسخهٔ پشتیبان پایگاه داده در مسیر db/backups نگهداری می‌شود و برای Rollback می‌توان نسخهٔ قبلی بسته یا فایل پشتیبان را جایگزین کرد. بستهٔ سورس عمومی (bidar-v1.6.7-source.zip) بدون پایگاه داده و فایل‌های محیطی، مطابق سیاست امنیتی نسخهٔ ۱.۶.۵، به‌روزرسانی شد."
  )
);

body.push(h1("۷. محدودیت‌ها و گام‌های بعدی"));
body.push(bullet("مجوزهای زمان‌دار بین‌تیمی، گردش تأیید چندمرحله‌ای درخواست‌ها و گزارش مقایسه‌ای تیم‌ها از موارد P2 سند هستند و در این نسخه اجرا نشده‌اند."));
body.push(bullet("دید گزارش‌ها و فایل‌های بین‌تیمی در سطح لایهٔ داده به مجوز RESOURCE گره خورده است؛ جداسازی کامل سطح فایل برای اسناد تیمی محدود به نسخه‌های بعد است."));
body.push(bullet("شمارنده‌های کارت پروژه برای ناظرِ دارای مجوز، روی تیم‌های مجاز محاسبه می‌شوند؛ نمای تفکیکی «هر تیم» برای مدیر پروژه در نسخهٔ بعد قابل توسعه است."));
body.push(bullet("محدودکنندهٔ نرخ درون‌پردازشی و ارتقای Prisma همچنان از بدهی‌های فنی نسخه‌های قبل هستند."));
body.push(
  p(
    "جمع‌بندی: نسخهٔ ۱.۶.۷ اصول «تیم وابسته به پروژه»، «محرمانگی پیش‌فرض بین تیم‌ها»، «دید کامل فقط برای مدیر پروژه» و «کنترل سمت سرور در همهٔ نقاط ورود» را در کل سامانه برقرار کرد و گردش درخواست تا وظیفه و ویرایش‌ها را قابل اتکا ساخت. برای نگهداری، تهیهٔ پشتیبان پیش از هر استقرار و مرور مجوزهای بین‌تیمی در بازه‌های مشخص توصیه می‌شود."
  )
);

const doc = new Document({
  creator: "تیم توسعهٔ بیدار",
  title: "گزارش پیاده‌سازی نسخهٔ ۱.۶.۷ — مدیریت تیم‌محور پروژه",
  styles: {
    default: {
      document: { run: { font: FONT, size: 24, color: TEXT }, paragraph: { spacing: { line: 312 } } },
      heading1: { run: { font: FONT, size: 32, bold: true, color: PURPLE } },
      heading2: { run: { font: FONT, size: 28, bold: true, color: PURPLE } },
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
              children: [run("گزارش پیاده‌سازی نسخهٔ ۱.۶.۷ — سامانهٔ مدیریت پروژهٔ بیدار", { size: 16, color: MUTED })],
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
              children: [new TextRun({ children: [PageNumber.CURRENT], size: 16, color: MUTED, font: FONT })],
            }),
          ],
        }),
      },
      children: body,
    },
  ],
});

Packer.toBuffer(doc).then((buffer) => {
  fs.writeFileSync("/home/z/my-project/download/BEIDAR-v1.6.7-implementation-report.docx", buffer);
  console.log("written", buffer.length);
});
