import fs from "node:fs";
import {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, WidthType,
  BorderStyle, ShadingType, AlignmentType, Footer, Header, PageNumber,
  PageOrientation, TableLayoutType, ImageRun, VerticalAlign, PageBreak,
} from "docx";
import {
  FONT, PURPLE, PURPLE_DARK, GOLD, TEXT, MUTED, BORDER, WHITE, SOFT,
  run, HEADINGS,
} from "./helpers.mjs";
import { buildPart1 } from "./content1.mjs";
import { buildPart2 } from "./content2.mjs";
import { buildPart3 } from "./content3.mjs";
import { buildPart4 } from "./content4.mjs";
import { buildPart5 } from "./content5.mjs";

const OUT = process.argv[2] || "/home/z/my-project/download/BEIDAR-v1.6.8-source-architecture-fa.docx";
const PAGE_MAP_PATH = "/tmp/source-report-pages.json";
const pageMap = fs.existsSync(PAGE_MAP_PATH)
  ? JSON.parse(fs.readFileSync(PAGE_MAP_PATH, "utf8"))
  : {};

const NB = { style: BorderStyle.NONE, size: 0, color: WHITE };
const noBorders = { top: NB, bottom: NB, left: NB, right: NB };
const allNoBorders = { ...noBorders, insideHorizontal: NB, insideVertical: NB };

function faNum(n) {
  const map = ["۰", "۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹"];
  return String(n).replace(/\d/g, (d) => map[Number(d)] ?? d);
}

// ---------- body first (collect headings) ----------
HEADINGS.length = 0;
const body = [...buildPart1(), ...buildPart2(), ...buildPart3(), ...buildPart4(), ...buildPart5()];

const TOC_ROWS_PER_PAGE = 22;
const tocPages = Math.max(1, Math.ceil(HEADINGS.length / TOC_ROWS_PER_PAGE));

// ---------- cover ----------
function cover() {
  const kids = [];
  kids.push(new Paragraph({ spacing: { before: 1000 }, children: [] }));
  kids.push(new Paragraph({
    bidirectional: true, alignment: AlignmentType.RIGHT, indent: { right: 1100 },
    spacing: { after: 260 },
    children: [run("بیدار  ·  مستند فنی کد سورس", { size: 22, color: GOLD, bold: true })],
  }));
  kids.push(new Paragraph({
    bidirectional: true, alignment: AlignmentType.RIGHT, indent: { right: 1100 },
    spacing: { after: 90, line: 1150, lineRule: "atLeast" },
    children: [run("ساختار فنی و عملکرد", { size: 72, bold: true, color: WHITE })],
  }));
  kids.push(new Paragraph({
    bidirectional: true, alignment: AlignmentType.RIGHT, indent: { right: 1100 },
    spacing: { after: 90, line: 1150, lineRule: "atLeast" },
    children: [run("کد سورس بیدار", { size: 72, bold: true, color: WHITE })],
  }));
  kids.push(new Paragraph({
    bidirectional: true, alignment: AlignmentType.RIGHT, indent: { right: 1100 },
    spacing: { after: 220, line: 1000, lineRule: "atLeast" },
    children: [run("به زبان ساده برای علاقه‌مندان به یادگیری برنامه‌نویسی", { size: 40, bold: true, color: "F3E8FF" })],
  }));
  kids.push(new Paragraph({
    bidirectional: true, alignment: AlignmentType.RIGHT,
    indent: { right: 1100, left: 1100 },
    spacing: { after: 360 },
    border: { bottom: { style: BorderStyle.SINGLE, size: 14, color: GOLD, space: 12 } },
    children: [],
  }));
  kids.push(new Paragraph({
    bidirectional: true, alignment: AlignmentType.RIGHT,
    indent: { right: 1100, left: 1100 }, spacing: { after: 260, line: 420 },
    children: [run("فایل‌ها، لایه‌ها، توابع، کامپوننت‌ها، چرخهٔ اجرا و تمامی جدول‌های پایگاه داده — نسخهٔ ۱.۶.۸", { size: 27, color: "F3E8FF" })],
  }));
  const meta = [
    "نسخهٔ مستند: ۱.۶.۸",
    "پایگاه: مطالعهٔ مستقیم کدبیس نسخهٔ ۱.۶.۸ (۲۹۰ پرونده، ۵۵٬۲۶۲ خط)",
    "مخاطب: علاقه‌مندان به یادگیری برنامه‌نویسی",
    "تاریخ تهیه: ۱۷ آذر ۱۴۰۵",
  ];
  for (const line of meta) {
    kids.push(new Paragraph({
      bidirectional: true, alignment: AlignmentType.RIGHT,
      indent: { right: 1250, left: 1100 }, spacing: { after: 100 },
      border: { right: { style: BorderStyle.SINGLE, size: 10, color: GOLD, space: 12 } },
      children: [run(line, { size: 22, color: "F3E8FF" })],
    }));
  }
  kids.push(new Paragraph({ spacing: { before: 2900 }, children: [] }));
  kids.push(new Paragraph({
    bidirectional: true, alignment: AlignmentType.RIGHT,
    indent: { right: 1100, left: 1100 },
    spacing: { before: 160 },
    border: { top: { style: BorderStyle.SINGLE, size: 4, color: "C9A9E8", space: 8 } },
    children: [run("۱۴ فصل  ·  ۴ دیاگرام آموزشی  ·  ۱۲۵+ جدول  ·  فهرست مطالب کامل", { size: 18, color: "E9D8F5" })],
  }));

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
              shading: { type: ShadingType.CLEAR, fill: PURPLE_DARK },
              borders: noBorders,
              children: kids,
            }),
          ],
        }),
      ],
    }),
  ];
}

// ---------- TOC ----------
function tocCell(text, opts = {}) {
  return new TableCell({
    width: { size: opts.width, type: WidthType.DXA },
    shading: opts.fill ? { type: ShadingType.CLEAR, fill: opts.fill } : undefined,
    margins: { top: 40, bottom: 40, left: 100, right: 100 },
    verticalAlign: VerticalAlign.CENTER,
    borders: {
      top: NB, left: NB, right: NB,
      bottom: { style: BorderStyle.DOTTED, size: 4, color: "E4DCEF" },
    },
    children: [
      new Paragraph({
        bidirectional: true,
        alignment: opts.align ?? AlignmentType.RIGHT,
        indent: opts.indent ? { right: opts.indent } : undefined,
        spacing: { line: 240, before: 10, after: 10 },
        children: [run(text, { size: opts.size ?? 18, bold: Boolean(opts.bold), color: opts.color ?? TEXT })],
      }),
    ],
  });
}

function buildToc() {
  const out = [];
  out.push(new Paragraph({
    bidirectional: true, alignment: AlignmentType.RIGHT,
    spacing: { before: 200, after: 80 },
    children: [run("فهرست مطالب", { size: 34, bold: true, color: PURPLE })],
  }));
  out.push(new Paragraph({
    bidirectional: true, alignment: AlignmentType.RIGHT,
    spacing: { after: 260 },
    border: { bottom: { style: BorderStyle.SINGLE, size: 8, color: GOLD, space: 6 } },
    children: [run("برای مطالعهٔ دقیق، هر فصل و بخش با شمارهٔ صفحهٔ مربوط فهرست شده است.", { size: 18, color: MUTED })],
  }));

  for (let pg = 0; pg < tocPages; pg++) {
    const rows = [];
    const startIdx = pg * TOC_ROWS_PER_PAGE;
    const count = Math.min(TOC_ROWS_PER_PAGE, HEADINGS.length - startIdx);
    for (let i = 0; i < count; i++) {
      const idx = startIdx + i;
      const entry = HEADINGS[idx];
      if (!entry) continue;
      const rawPage = pageMap[entry.text] ?? "۰۰۰";
      const page = typeof rawPage === "number" ? faNum(rawPage) : rawPage;
      rows.push(new TableRow({
        height: { value: 460, rule: "atLeast" },
        children: [
          tocCell(entry.text, {
            width: 7600,
            bold: entry.level === 1,
            size: entry.level === 1 ? 19 : 17,
            color: entry.level === 1 ? PURPLE : TEXT,
            fill: entry.level === 1 ? SOFT : undefined,
            indent: entry.level === 2 ? 300 : 0,
          }),
          tocCell(String(page), {
            width: 1400,
            align: AlignmentType.CENTER,
            bold: entry.level === 1,
            size: entry.level === 1 ? 19 : 17,
            color: entry.level === 1 ? PURPLE : MUTED,
            fill: entry.level === 1 ? SOFT : undefined,
          }),
        ],
      }));
    }
    out.push(new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      columnWidths: [7600, 1400],
      layout: TableLayoutType.FIXED,
      visuallyRightToLeft: true,
      borders: allNoBorders,
      rows,
    }));
    if (pg < tocPages - 1) {
      out.push(new Paragraph({ children: [new PageBreak()] }));
    }
  }
  return out;
}

// ---------- sections ----------
const tocSectionChildren = buildToc();

const doc = new Document({
  creator: "تیم توسعهٔ بیدار",
  title: "ساختار فنی و عملکرد کد سورس سامانهٔ مدیریت پروژهٔ بیدار — نسخهٔ ۱.۶.۸",
  description: "راهنمای آموزشی کدبیس برای علاقه‌مندان به یادگیری برنامه‌نویسی",
  styles: {
    default: {
      document: { run: { font: FONT, size: 22, color: TEXT }, paragraph: { spacing: { line: 300 } } },
      heading1: { run: { font: FONT, size: 30, bold: true, color: PURPLE } },
      heading2: { run: { font: FONT, size: 25, bold: true, color: PURPLE } },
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
          margin: { top: 1300, bottom: 1200, left: 1300, right: 1500 },
        },
      },
      children: tocSectionChildren,
    },
    {
      properties: {
        page: {
          size: { width: 11906, height: 16838, orientation: PageOrientation.PORTRAIT },
          margin: { top: 1350, bottom: 1300, left: 1350, right: 1550 },
          pageNumbers: { start: 1 },
        },
      },
      headers: {
        default: new Header({
          children: [
            new Paragraph({
              bidirectional: true, alignment: AlignmentType.RIGHT,
              spacing: { after: 60 },
              border: { bottom: { style: BorderStyle.SINGLE, size: 4, color: BORDER, space: 6 } },
              children: [run("ساختار فنی کد سورس سامانهٔ بیدار — نسخهٔ ۱.۶.۸", { size: 15, color: MUTED })],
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
              border: { top: { style: BorderStyle.SINGLE, size: 4, color: BORDER, space: 6 } },
              children: [
                new TextRun({ children: [PageNumber.CURRENT], size: 16, color: MUTED, font: FONT }),
                run("   ·   بیدار  ·  مستند فنی کد سورس", { size: 15, color: MUTED }),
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
  fs.writeFileSync(OUT, buffer);
  console.log("written", OUT, buffer.length, "headings", HEADINGS.length, "tocPages", tocPages);
  fs.writeFileSync("/tmp/source-report-headings.json", JSON.stringify(HEADINGS, null, 1));
});
