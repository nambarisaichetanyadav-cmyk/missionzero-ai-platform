import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  HeadingLevel,
  Packer,
  PageNumber,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx'
import { blocksToPlainText, extractDocumentTitle, parseMarkdown, type Block } from './markdown'
import type { RenderContext, RenderedDocument } from './render-pdf'

const INK = '12202F'
const BODY = '243546'
const MUTED = '5E7182'
const ACCENT = '0E7490'
const ACCENT_DARK = '0B4D60'
const SOFT = 'E9F4F7'
const RULE = 'D5E0E6'
const WHITE = 'FFFFFF'

const border = (color: string, size = 4) => ({ style: BorderStyle.SINGLE, size, color })

function tableCell(cell: string, widthPercent: number, options: { header?: boolean; alt?: boolean } = {}): TableCell {
  return new TableCell({
    width: { size: widthPercent, type: WidthType.PERCENTAGE },
    shading: options.header
      ? { type: ShadingType.CLEAR, fill: ACCENT, color: 'auto' }
      : options.alt
        ? { type: ShadingType.CLEAR, fill: 'F3F8FA', color: 'auto' }
        : undefined,
    margins: { top: 80, bottom: 80, left: 120, right: 120 },
    children: [
      new Paragraph({
        spacing: { after: 0, line: 260 },
        children: [
          new TextRun({
            text: cell || ' ',
            bold: Boolean(options.header),
            color: options.header ? WHITE : BODY,
            size: 18,
          }),
        ],
      }),
    ],
  })
}

function buildTable(block: Extract<Block, { type: 'table' }>): Table {
  const columnCount = Math.min(block.headers.length, 6)
  if (columnCount === 0) return new Table({ rows: [] })
  const headers = block.headers.slice(0, columnCount)
  const baseWidth = Math.floor((100 / columnCount) * 100) / 100
  const lastWidth = Math.round((100 - baseWidth * (columnCount - 1)) * 100) / 100
  const widthFor = (index: number) => (index === columnCount - 1 ? lastWidth : baseWidth)

  const headerRow = new TableRow({
    tableHeader: true,
    children: headers.map((header, index) => tableCell(header, widthFor(index), { header: true })),
  })
  const bodyRows = block.rows.map(
    (row, rowIndex) =>
      new TableRow({
        children: headers.map((_, index) => tableCell(row[index] ?? '', widthFor(index), { alt: rowIndex % 2 === 1 })),
      }),
  )

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      top: border(RULE),
      bottom: border(RULE),
      left: border(RULE),
      right: border(RULE),
      insideHorizontal: border(RULE),
      insideVertical: border(RULE),
    },
    rows: [headerRow, ...bodyRows],
  })
}

function blockToChildren(block: Block): (Paragraph | Table)[] {
  if (block.type === 'heading') {
    if (block.level === 1) {
      return [
        new Paragraph({
          heading: HeadingLevel.HEADING_1,
          children: [new TextRun({ text: block.text, bold: true, color: INK, size: 34 })],
        }),
      ]
    }
    if (block.level === 2) {
      return [
        new Paragraph({
          heading: HeadingLevel.HEADING_2,
          border: { bottom: border(ACCENT, 8) },
          spacing: { before: 320, after: 160 },
          children: [new TextRun({ text: block.text, bold: true, color: INK, size: 28 })],
        }),
      ]
    }
    return [
      new Paragraph({
        heading: HeadingLevel.HEADING_3,
        spacing: { before: 240, after: 100 },
        children: [new TextRun({ text: block.text, bold: true, color: ACCENT_DARK, size: 23 })],
      }),
    ]
  }

  if (block.type === 'paragraph') {
    return [
      new Paragraph({
        spacing: { after: 180, line: 300 },
        children: [new TextRun({ text: block.text, color: BODY, size: 20 })],
      }),
    ]
  }

  if (block.type === 'bullets') {
    return block.items.map(
      (item) =>
        new Paragraph({
          bullet: { level: 0 },
          spacing: { after: 80, line: 290 },
          children: [new TextRun({ text: item, color: BODY, size: 20 })],
        }),
    )
  }

  if (block.type === 'numbered') {
    return block.items.map(
      (item, index) =>
        new Paragraph({
          indent: { left: 480, hanging: 280 },
          spacing: { after: 80, line: 290 },
          children: [
            new TextRun({ text: `${index + 1}.  `, bold: true, color: ACCENT_DARK, size: 20 }),
            new TextRun({ text: item, color: BODY, size: 20 }),
          ],
        }),
    )
  }

  if (block.type === 'callout') {
    return [
      new Paragraph({
        shading: { type: ShadingType.CLEAR, fill: SOFT, color: 'auto' },
        border: { left: { style: BorderStyle.SINGLE, size: 20, color: ACCENT, space: 12 } },
        indent: { left: 200, right: 160 },
        spacing: { before: 160, after: 260, line: 300 },
        children: [new TextRun({ text: block.text, color: BODY, size: 19 })],
      }),
    ]
  }

  return [buildTable(block)]
}

export async function renderMarkdownDocx(markdown: string, ctx: RenderContext): Promise<RenderedDocument> {
  const parsed = parseMarkdown(markdown)
  const { title, blocks } = extractDocumentTitle(parsed, ctx.title)
  const logicalText = [title, ctx.subtitle, blocksToPlainText(blocks)].filter(Boolean).join('\n\n')
  const dateLabel = new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(ctx.generatedAt))

  const children: (Paragraph | Table)[] = [
    new Paragraph({
      spacing: { after: 100 },
      children: [
        new TextRun({ text: 'MISSIONZERO  ·  DELIVERABLE', bold: true, color: ACCENT, size: 15, characterSpacing: 30 }),
      ],
    }),
    new Paragraph({
      spacing: { after: 120, line: 320 },
      children: [new TextRun({ text: title, bold: true, color: INK, size: 42 })],
    }),
  ]

  if (ctx.subtitle) {
    children.push(
      new Paragraph({
        spacing: { after: 100, line: 300 },
        children: [new TextRun({ text: ctx.subtitle, color: MUTED, size: 21 })],
      }),
    )
  }

  children.push(
    new Paragraph({
      spacing: { after: 120 },
      children: [new TextRun({ text: `${ctx.missionTitle}  ·  ${dateLabel}`, color: MUTED, size: 16 })],
    }),
    new Paragraph({
      border: { bottom: border(ACCENT, 12) },
      spacing: { after: 300 },
      children: [],
    }),
  )

  for (const block of blocks) {
    children.push(...blockToChildren(block))
  }

  if (blocks.length === 0) {
    children.push(
      new Paragraph({
        spacing: { after: 180, line: 300 },
        children: [new TextRun({ text: markdown.trim(), color: BODY, size: 20 })],
      }),
    )
  }

  const doc = new Document({
    creator: 'MissionZero',
    title,
    description: ctx.subtitle,
    styles: {
      default: {
        document: {
          run: { font: 'Calibri', size: 20, color: BODY },
          paragraph: { spacing: { line: 300, after: 160 } },
        },
        heading1: { run: { font: 'Calibri', size: 34, bold: true, color: INK } },
        heading2: { run: { font: 'Calibri', size: 28, bold: true, color: INK } },
        heading3: { run: { font: 'Calibri', size: 23, bold: true, color: ACCENT_DARK } },
      },
    },
    sections: [
      {
        properties: {
          page: {
            margin: { top: 1000, bottom: 1000, left: 1080, right: 1080 },
          },
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({ text: `MissionZero · ${ctx.missionTitle} — Page `, color: MUTED, size: 16 }),
                  new TextRun({ children: [PageNumber.CURRENT], color: MUTED, size: 16 }),
                  new TextRun({ text: ' of ', color: MUTED, size: 16 }),
                  new TextRun({ children: [PageNumber.TOTAL_PAGES], color: MUTED, size: 16 }),
                ],
              }),
            ],
          }),
        },
        children,
      },
    ],
  })

  const buffer = await Packer.toBuffer(doc)
  return { buffer: Buffer.from(buffer), previewText: logicalText, logicalText }
}
