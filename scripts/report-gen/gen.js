// ژنراتور گزارش فاز صفر — فارسی راست‌به‌چپ، جلد R1 (نسخهٔ RTL)، TOC، جدول‌های RTL
const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell,
  ImageRun, PageBreak, Header, Footer, PageNumber, NumberFormat,
  AlignmentType, HeadingLevel, WidthType, BorderStyle, ShadingType,
  TableLayoutType, SectionType, TableOfContents,
} = require("docx");
const fs = require("fs");
const path = require("path");
const { cover, sections } = require("./content.js");

const ROOT = "/home/z/my-project";
const DL = path.join(ROOT, "download");
const OUT = path.join(DL, "Beidar-Phase0-Report.docx");

// ---------- پالت برند بیدار ----------
const P = {
  bg: "3D1255", titleColor: "FFFFFF", subtitleColor: "E9DFF2", metaColor: "D9CBEB",
  accent: "B99A5B", footerColor: "A99BB5",
  primary: "3D1255", body: "29252D", secondary: "716B75", surface: "F4EEF7",
};

// فونت فارسی — Tahoma (پشتیبانی کامل فارسی در Word/WPS)
const FA = { ascii: "Tahoma", hAnsi: "Tahoma", cs: "Tahoma", eastAsia: "Tahoma" };
const FA_LATIN = { ascii: "Arial", hAnsi: "Arial", cs: "Arial", eastAsia: "Arial" };

const NB = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
const noBorders = { top: NB, bottom: NB, left: NB, right: NB };
const allNoBorders = { top: NB, bottom: NB, left: NB, right: NB, insideHorizontal: NB, insideVertical: NB };

// ---------- محاسبهٔ چیدمان جلد (طبق design-system) ----------
function splitTitleLines(title, charsPerLine) {
  if (title.length <= charsPerLine) return [title];
  const breakAfter = new Set([..."،؛:!؟", ..."-_—–·/", ..." \t"]);
  const lines = [];
  let remaining = title;
  while (remaining.length > charsPerLine) {
    let breakAt = -1;
    for (let i = charsPerLine; i >= Math.floor(charsPerLine * 0.6); i--) {
      if (i < remaining.length && breakAfter.has(remaining[i - 1])) { breakAt = i; break; }
    }
    if (breakAt === -1) {
      const limit = Math.min(remaining.length, Math.ceil(charsPerLine * 1.3));
      for (let i = charsPerLine + 1; i < limit; i++) {
        if (breakAfter.has(remaining[i - 1])) { breakAt = i; break; }
      }
    }
    if (breakAt === -1) breakAt = charsPerLine;
    lines.push(remaining.slice(0, breakAt).trim());
    remaining = remaining.slice(breakAt).trim();
  }
  if (remaining) lines.push(remaining);
  if (lines.length > 1 && lines[lines.length - 1].length <= 2) {
    const last = lines.pop();
    lines[lines.length - 1] += last;
  }
  return lines;
}

function calcTitleLayout(title, maxWidthTwips, preferredPt = 40, minPt = 24) {
  const charWidth = (pt) => pt * 20;
  const charsPerLine = (pt) => Math.floor(maxWidthTwips / charWidth(pt));
  let titlePt = preferredPt;
  let lines;
  while (titlePt >= minPt) {
    const cpl = charsPerLine(titlePt);
    if (cpl < 2) { titlePt -= 2; continue; }
    lines = splitTitleLines(title, cpl);
    if (lines.length <= 3) break;
    titlePt -= 2;
  }
  if (!lines || lines.length > 3) {
    lines = splitTitleLines(title, charsPerLine(minPt));
    titlePt = minPt;
  }
  return { titlePt, titleLines: lines };
}

function calcCoverSpacing(params) {
  const {
    titleLineCount = 1, titlePt = 36, hasSubtitle = false,
    hasEnglishLabel = false, metaLineCount = 0,
    fixedHeight = 800, pageHeight = 16838,
    marginTop = 0, marginBottom = 0,
  } = params;
  const SAFETY = 1200;
  const usableHeight = pageHeight - marginTop - marginBottom - SAFETY;
  const titleHeight = titleLineCount * (titlePt * 23 + 200);
  const subtitleHeight = hasSubtitle ? (12 * 23 + 600) : 0;
  const englishLabelHeight = hasEnglishLabel ? (9 * 23 + 600) : 0;
  const metaHeight = metaLineCount * (10 * 23 + 100);
  const implicitParaHeight = 3 * 300;
  const contentHeight = titleHeight + subtitleHeight + englishLabelHeight + metaHeight + fixedHeight + implicitParaHeight;
  const remainingSpace = usableHeight - contentHeight;
  const safeRemaining = Math.max(remainingSpace, 400);
  const FOOTER_MIN = 800;
  const rawTop = Math.floor(safeRemaining * 0.45);
  const rawBottom = Math.floor(safeRemaining * 0.45);
  const bottomSpacing = Math.max(rawBottom, FOOTER_MIN);
  const topSpacing = Math.max(rawTop - Math.max(0, FOOTER_MIN - rawBottom), 400);
  const midSpacing = Math.max(safeRemaining - topSpacing - bottomSpacing, 0);
  return { topSpacing, midSpacing, bottomSpacing };
}

// ---------- جلد R1 — نسخهٔ راست‌به‌چپ ----------
function buildCoverR1RTL(config) {
  const padL = 1200, padR = 800;
  const availableWidth = 11906 - padL - padR - 300;
  const { titlePt, titleLines } = calcTitleLayout(config.title, availableWidth, 34, 24);
  const titleSize = titlePt * 2;
  const spacing = calcCoverSpacing({
    titleLineCount: titleLines.length, titlePt,
    hasSubtitle: !!config.subtitle, hasEnglishLabel: !!config.englishLabel,
    metaLineCount: (config.metaLines || []).length,
    fixedHeight: 400,
  });
  const accentRight = { style: BorderStyle.SINGLE, size: 8, color: P.accent, space: 12 };
  const children = [];

  children.push(new Paragraph({ spacing: { before: spacing.topSpacing } }));

  if (config.englishLabel) {
    children.push(new Paragraph({
      alignment: AlignmentType.RIGHT,
      indent: { left: padR, right: padL },
      spacing: { after: 500 },
      border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: P.accent, space: 8 } },
      children: [new TextRun({
        text: config.englishLabel.split("").join("  "),
        size: 18, color: P.accent, font: FA_LATIN, characterSpacing: 40,
      })],
    }));
  }

  for (let i = 0; i < titleLines.length; i++) {
    children.push(new Paragraph({
      bidirectional: true,
      alignment: AlignmentType.START,
      indent: { right: padL, left: padR },
      spacing: { after: i < titleLines.length - 1 ? 100 : 300, line: Math.ceil(titlePt * 23), lineRule: "atLeast" },
      children: [new TextRun({ text: titleLines[i], size: titleSize, bold: true, rightToLeft: true, color: P.titleColor, font: FA })],
    }));
  }

  if (config.subtitle) {
    children.push(new Paragraph({
      bidirectional: true, alignment: AlignmentType.START,
      indent: { right: padL, left: padR }, spacing: { after: 800, line: 340, lineRule: "atLeast" },
      children: [new TextRun({ text: config.subtitle, size: 24, rightToLeft: true, color: P.subtitleColor, font: FA })],
    }));
  }

  for (const line of (config.metaLines || [])) {
    children.push(new Paragraph({
      bidirectional: true, alignment: AlignmentType.START,
      indent: { right: padL + 200, left: padR }, spacing: { after: 80 },
      border: { right: accentRight },
      children: [new TextRun({ text: line, size: 24, rightToLeft: true, color: P.metaColor, font: FA })],
    }));
  }

  children.push(new Paragraph({ spacing: { before: spacing.bottomSpacing } }));

  children.push(new Paragraph({
    bidirectional: true, alignment: AlignmentType.START,
    indent: { right: padL, left: padR },
    border: { top: { style: BorderStyle.SINGLE, size: 2, color: P.accent, space: 8 } },
    spacing: { before: 200 },
    children: [
      new TextRun({ text: config.footerRight || "", size: 16, rightToLeft: true, color: P.footerColor, font: FA }),
      new TextRun({ text: "                                        ", size: 16 }),
      new TextRun({ text: config.footerLeft || "", size: 16, color: P.footerColor, font: FA_LATIN }),
    ],
  }));

  return [new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    layout: TableLayoutType.FIXED,
    borders: allNoBorders,
    rows: [new TableRow({
      height: { value: 16838, rule: "exact" },
      children: [new TableCell({
        shading: { type: ShadingType.CLEAR, fill: P.bg },
        borders: noBorders,
        children,
      })],
    })],
  })];
}

// ---------- سازنده‌های بدنهٔ راست‌به‌چپ ----------
function h(text, level) {
  return new Paragraph({
    heading: level === 1 ? HeadingLevel.HEADING_1 : level === 2 ? HeadingLevel.HEADING_2 : HeadingLevel.HEADING_3,
    bidirectional: true,
    alignment: AlignmentType.START,
    spacing: { before: level === 1 ? 360 : 240, after: level === 1 ? 160 : 120, line: 312 },
    children: [new TextRun({
      text, bold: true, rightToLeft: true, color: P.primary, font: FA,
      size: level === 1 ? 32 : level === 2 ? 28 : 24,
    })],
  });
}

function p(text) {
  return new Paragraph({
    bidirectional: true,
    alignment: AlignmentType.JUSTIFIED,
    spacing: { line: 312, after: 120 },
    children: [new TextRun({ text, size: 24, rightToLeft: true, color: P.body, font: FA })],
  });
}

function smallCaption(text) {
  return new Paragraph({
    bidirectional: true, alignment: AlignmentType.START, keepNext: true,
    spacing: { before: 200, after: 80, line: 276 },
    children: [new TextRun({ text, bold: true, size: 21, rightToLeft: true, color: P.secondary, font: FA })],
  });
}

function faTable(headers, rows, widths) {
  const mkCell = (text, isHeader, w) => new TableCell({
    width: { size: w, type: WidthType.PERCENTAGE },
    ...(isHeader ? { shading: { type: ShadingType.CLEAR, fill: P.surface } } : {}),
    margins: { top: 80, bottom: 80, left: 120, right: 120 },
    children: [new Paragraph({
      bidirectional: true, alignment: AlignmentType.START,
      spacing: { line: 276 },
      children: [new TextRun({
        text: String(text), bold: isHeader, size: 21, rightToLeft: true,
        color: isHeader ? P.primary : P.body, font: FA,
      })],
    })],
  });
  return new Table({
    visuallyRightToLeft: true,
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      top: { style: BorderStyle.SINGLE, size: 4, color: "C9BBD6" },
      bottom: { style: BorderStyle.SINGLE, size: 4, color: "C9BBD6" },
      left: NB, right: NB,
      insideHorizontal: { style: BorderStyle.SINGLE, size: 2, color: "E4DAEC" },
      insideVertical: NB,
    },
    rows: [
      new TableRow({ tableHeader: true, cantSplit: true, children: headers.map((t, i) => mkCell(t, true, widths[i])) }),
      ...rows.map((r) => new TableRow({ cantSplit: true, children: r.map((t, i) => mkCell(t, false, widths[i])) })),
    ],
  });
}

function imgBlock(file, captionText) {
  const buf = fs.readFileSync(path.join(DL, file));
  const w = buf.readUInt32BE(16);
  const hgt = buf.readUInt32BE(20);
  const dispW = 560;
  const dispH = Math.round(dispW * hgt / w);
  return [
    new Paragraph({
      alignment: AlignmentType.CENTER, keepNext: true, spacing: { before: 200 },
      children: [new ImageRun({ data: buf, transformation: { width: dispW, height: dispH }, type: "png" })],
    }),
    new Paragraph({
      bidirectional: true, alignment: AlignmentType.CENTER,
      spacing: { after: 200, line: 276 },
      children: [new TextRun({ text: captionText, size: 20, rightToLeft: true, color: P.secondary, font: FA })],
    }),
  ];
}

function bulletsBlock(items) {
  return items.map((t) => new Paragraph({
    bullet: { level: 0 },
    bidirectional: true, alignment: AlignmentType.START,
    spacing: { line: 312, after: 80 },
    children: [new TextRun({ text: t, size: 24, rightToLeft: true, color: P.body, font: FA })],
  }));
}

function buildBody() {
  const out = [];
  for (const sec of sections) {
    out.push(h(sec.h1, 1));
    for (const b of sec.blocks) {
      if (b.type === "h2") out.push(h(b.text, 2));
      else if (b.type === "p") out.push(p(b.text));
      else if (b.type === "bullets") out.push(...bulletsBlock(b.items));
      else if (b.type === "table") {
        out.push(smallCaption(b.caption));
        out.push(faTable(b.headers, b.rows, b.widths));
        out.push(new Paragraph({ spacing: { after: 120 }, children: [] }));
      } else if (b.type === "img") {
        out.push(...imgBlock(b.file, b.caption));
      }
    }
  }
  return out;
}

// ---------- سربرگ و پابرگ ----------
const bodyHeader = new Header({
  children: [new Paragraph({
    bidirectional: true, alignment: AlignmentType.START,
    border: { bottom: { style: BorderStyle.SINGLE, size: 2, color: "D8CCE2", space: 4 } },
    children: [new TextRun({ text: "گزارش بازبینی فاز صفر — سامانهٔ مدیریت پروژهٔ بیدار", size: 18, rightToLeft: true, color: "888888", font: FA })],
  })],
});

const bodyFooter = new Footer({
  children: [new Paragraph({
    alignment: AlignmentType.CENTER,
    children: [new TextRun({ children: [PageNumber.CURRENT], size: 18, color: "808080", font: FA_LATIN })],
  })],
});

// ---------- سند ----------
const pgSize = { width: 11906, height: 16838 };
const pgMargin = { top: 1440, bottom: 1440, left: 1701, right: 1417 };

const doc = new Document({
  creator: "Beidar Project Management",
  title: "گزارش بازبینی فاز صفر — نسخهٔ ۱.۳",
  styles: {
    default: {
      document: {
        run: { font: FA, size: 24, color: P.body },
        paragraph: { spacing: { line: 312 } },
      },
      heading1: {
        run: { font: FA, size: 32, bold: true, color: P.primary },
        paragraph: { spacing: { before: 360, after: 160, line: 312 } },
      },
      heading2: {
        run: { font: FA, size: 28, bold: true, color: P.primary },
        paragraph: { spacing: { before: 240, after: 120, line: 312 } },
      },
      heading3: {
        run: { font: FA, size: 24, bold: true, color: P.primary },
        paragraph: { spacing: { before: 200, after: 100, line: 312 } },
      },
    },
  },
  sections: [
    // بخش ۱ — جلد (بدون شمارهٔ صفحه)
    {
      properties: {
        page: { size: pgSize, margin: { top: 0, bottom: 0, left: 0, right: 0 } },
      },
      children: buildCoverR1RTL({ ...cover }),
    },
    // بخش ۲ — فهرست مطالب
    {
      properties: {
        type: SectionType.NEXT_PAGE,
        page: { size: pgSize, margin: pgMargin },
      },
      children: [
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 360, after: 240 },
          children: [new TextRun({ text: "فهرست مطالب", bold: true, size: 32, rightToLeft: true, color: P.primary, font: FA })],
        }),
        new Paragraph({
          bidirectional: true, alignment: AlignmentType.START,
          spacing: { after: 240 },
          children: [new TextRun({
            text: "یادداشت: این فهرست با کد فیلد ساخته شده است؛ برای به‌روزرسانی شمارهٔ صفحه‌ها پس از باز کردن سند، روی فهرست راست‌کلیک کنید و «Update Field» را برگزینید.",
            size: 18, rightToLeft: true, color: "888888", font: FA,
          })],
        }),
        new TableOfContents("Table of Contents", { hyperlink: true, headingStyleRange: "1-3" }),
      ],
    },
    // بخش ۳ — بدنه (شمارهٔ صفحه از ۱)
    {
      properties: {
        type: SectionType.NEXT_PAGE,
        page: { size: pgSize, margin: pgMargin, pageNumbers: { start: 1, formatType: NumberFormat.DECIMAL } },
      },
      headers: { default: bodyHeader },
      footers: { default: bodyFooter },
      children: buildBody(),
    },
  ],
});

Packer.toBuffer(doc).then((buf) => {
  fs.writeFileSync(OUT, buf);
  console.log("ساخته شد:", OUT, "—", Math.round(buf.length / 1024), "KB");
});
