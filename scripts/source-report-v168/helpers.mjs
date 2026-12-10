import fs from "node:fs";
import {
  Paragraph, TextRun, Table, TableRow, TableCell, WidthType, BorderStyle,
  ShadingType, AlignmentType, HeadingLevel, ImageRun, VerticalAlign,
  TableLayoutType, PageBreak,
} from "docx";

export const FONT = { ascii: "Tahoma", hAnsi: "Tahoma", eastAsia: "Tahoma", cs: "Tahoma" };
export const PURPLE = "4B0A63";
export const PURPLE_DARK = "2E053D";
export const GOLD = "C99A2E";
export const TEXT = "1F2937";
export const MUTED = "5B6472";
export const BORDER = "D8D2E4";
export const WHITE = "FFFFFF";
export const SOFT = "FAF7FD";

export const HEADINGS = [];

const NB = { style: BorderStyle.NONE, size: 0, color: WHITE };
export const noBorders = { top: NB, bottom: NB, left: NB, right: NB };
export const allNoBorders = { ...noBorders, insideHorizontal: NB, insideVertical: NB };
const tableBorders = {
  top: { style: BorderStyle.SINGLE, size: 4, color: BORDER },
  bottom: { style: BorderStyle.SINGLE, size: 4, color: BORDER },
  left: { style: BorderStyle.SINGLE, size: 4, color: BORDER },
  right: { style: BorderStyle.SINGLE, size: 4, color: BORDER },
  insideHorizontal: { style: BorderStyle.SINGLE, size: 4, color: BORDER },
  insideVertical: { style: BorderStyle.SINGLE, size: 4, color: BORDER },
};

export function run(text, opts = {}) {
  return new TextRun({
    text: String(text ?? ""),
    size: opts.size ?? 22,
    bold: Boolean(opts.bold),
    color: opts.color ?? TEXT,
    font: FONT,
    italics: Boolean(opts.italics),
  });
}

export function p(text, opts = {}) {
  return new Paragraph({
    bidirectional: true,
    alignment: opts.align ?? AlignmentType.JUSTIFIED,
    spacing: { line: opts.line ?? 300, before: opts.before ?? 0, after: opts.after ?? 110 },
    children: Array.isArray(text) ? text : [run(text, opts)],
  });
}

export function h1(text) {
  HEADINGS.push({ level: 1, text });
  return new Paragraph({
    heading: HeadingLevel.HEADING_1,
    bidirectional: true,
    alignment: AlignmentType.RIGHT,
    spacing: { before: 360, after: 140 },
    border: { bottom: { style: BorderStyle.SINGLE, size: 8, color: GOLD, space: 6 } },
    children: [run(text, { size: 30, bold: true, color: PURPLE })],
  });
}

export function h2(text) {
  HEADINGS.push({ level: 2, text });
  return new Paragraph({
    heading: HeadingLevel.HEADING_2,
    bidirectional: true,
    alignment: AlignmentType.RIGHT,
    spacing: { before: 260, after: 100 },
    children: [run(text, { size: 25, bold: true, color: PURPLE })],
  });
}

export function h3(text) {
  return new Paragraph({
    bidirectional: true,
    alignment: AlignmentType.RIGHT,
    spacing: { before: 180, after: 60 },
    children: [run(text, { size: 22, bold: true, color: "6B21A8" })],
  });
}

export function bullet(text) {
  return new Paragraph({
    bidirectional: true,
    alignment: AlignmentType.JUSTIFIED,
    spacing: { line: 290, after: 70 },
    indent: { right: 340 },
    children: [run("•  ", { size: 22, color: GOLD, bold: true }), run(text, { size: 21 })],
  });
}

export function numbered(n, text) {
  return new Paragraph({
    bidirectional: true,
    alignment: AlignmentType.JUSTIFIED,
    spacing: { line: 290, after: 70 },
    indent: { right: 340 },
    children: [run(`${n}. `, { size: 21, color: PURPLE, bold: true }), run(text, { size: 21 })],
  });
}

export function cell(text, opts = {}) {
  const paragraphs = (Array.isArray(text) ? text : [text]).map((line) =>
    new Paragraph({
      bidirectional: true,
      alignment: opts.align ?? AlignmentType.RIGHT,
      spacing: { line: 260, before: 15, after: 15 },
      children: [run(line, { size: opts.size ?? 18, bold: opts.bold, color: opts.color ?? TEXT })],
    })
  );
  return new TableCell({
    width: opts.width ? { size: opts.width, type: WidthType.DXA } : undefined,
    shading: opts.fill ? { type: ShadingType.CLEAR, fill: opts.fill } : undefined,
    margins: { top: 60, bottom: 60, left: 100, right: 100 },
    verticalAlign: VerticalAlign.CENTER,
    children: paragraphs,
  });
}

export function makeTable(headers, rows, widths, opts = {}) {
  const headerRow = new TableRow({
    tableHeader: true,
    cantSplit: true,
    children: headers.map((headerText, i) =>
      cell(headerText, { width: widths[i], fill: PURPLE, color: WHITE, bold: true, align: AlignmentType.CENTER, size: 18 })
    ),
  });
  const bodyRows = rows.map((row, ri) =>
    new TableRow({
      cantSplit: true,
      children: row.map((value, i) =>
        cell(value, {
          width: widths[i],
          fill: ri % 2 === 1 ? SOFT : WHITE,
          align: i === 0 && opts.centerFirst !== false ? AlignmentType.CENTER : AlignmentType.RIGHT,
          size: opts.size ?? 17,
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

export function caption(text) {
  return new Paragraph({
    bidirectional: true,
    alignment: AlignmentType.CENTER,
    spacing: { before: 50, after: 200 },
    children: [run(text, { size: 17, color: MUTED, italics: true })],
  });
}

export function image(path, widthPx, heightPx, captionText) {
  return [
    new Paragraph({
      bidirectional: true,
      alignment: AlignmentType.CENTER,
      spacing: { before: 140, after: 40 },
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

export function spacer(before = 120) {
  return new Paragraph({ spacing: { before }, children: [] });
}

export function pageBreak() {
  return new Paragraph({ children: [new PageBreak()] });
}

export function note(text) {
  return new Paragraph({
    bidirectional: true,
    alignment: AlignmentType.RIGHT,
    spacing: { before: 80, after: 140 },
    indent: { right: 200, left: 200 },
    border: { right: { style: BorderStyle.SINGLE, size: 18, color: GOLD, space: 10 } },
    shading: { type: ShadingType.CLEAR, fill: "FBF6E9" },
    children: [run(text, { size: 19, color: "5B4A1E" })],
  });
}
