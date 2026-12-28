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
import { resolveDocTheme, type DocTheme } from './themes'

const WHITE = 'FFFFFF'

const border = (color: string, size = 4) => ({ style: BorderStyle.SINGLE, size, color })

// Covers Devanagari, Bengali, Gurmukhi, Gujarati, Odia, Tamil, Telugu, Kannada, Malayalam, and Sinhala.
const INDIC_SCRIPT_PATTERN = /[\u0900-\u0DFF]/

interface DocxFontSpec {
  hasIndic: boolean
  runFont: {
    ascii: string
    hAnsi: string
    cs: string
    eastAsia: string
    hint?: 'cs'
  }
}

function resolveDocxFonts(text: string): DocxFontSpec {
  const hasIndic = INDIC_SCRIPT_PATTERN.test(text)
  // Nirmala UI renders Latin + all major Indic scripts natively on Windows and maps cleanly
  // to Noto Sans / Kohinoor fallbacks in Google Docs, macOS Word, and LibreOffice.
  const family = hasIndic ? 'Nirmala UI' : 'Calibri'
  return {
    hasIndic,
    runFont: {
      ascii: family,
      hAnsi: family,
      cs: family,
      eastAsia: family,
      ...(hasIndic ? { hint: 'cs' as const } : {}),
    },
  }
}

function stripInvalidXmlChars(value: string): string {
  return value.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
}

function makeRun(
  text: string,
  options: { size: number; color: string; bold?: boolean; characterSpacing?: number },
  fonts: DocxFontSpec,
): TextRun {
  return new TextRun({
    text: stripInvalidXmlChars(text),
    font: fonts.runFont,
    size: options.size,
    sizeComplexScript: options.size,
    color: options.color,
    bold: options.bold,
    boldComplexScript: options.bold,
    characterSpacing: options.characterSpacing,
  })
}

function tableCell(
  cell: string,
  widthPercent: number,
  fonts: DocxFontSpec,
  theme: DocTheme,
  options: { header?: boolean; alt?: boolean } = {},
): TableCell {
  return new TableCell({
    width: { size: widthPercent, type: WidthType.PERCENTAGE },
    shading: options.header
      ? { type: ShadingType.CLEAR, fill: theme.accent, color: 'auto' }
      : options.alt
        ? { type: ShadingType.CLEAR, fill: theme.altRow, color: 'auto' }
        : undefined,
    margins: { top: 80, bottom: 80, left: 120, right: 120 },
    children: [
      new Paragraph({
        spacing: { after: 0, line: 260 },
        children: [
          makeRun(cell || ' ', { bold: Boolean(options.header), color: options.header ? WHITE : theme.body, size: 18 }, fonts),
        ],
      }),
    ],
  })
}

function buildTable(block: Extract<Block, { type: 'table' }>, fonts: DocxFontSpec, theme: DocTheme): Table {
  const columnCount = Math.min(block.headers.length, 6)
  if (columnCount === 0) return new Table({ rows: [] })
  const headers = block.headers.slice(0, columnCount)
  const baseWidth = Math.floor((100 / columnCount) * 100) / 100
  const lastWidth = Math.round((100 - baseWidth * (columnCount - 1)) * 100) / 100
  const widthFor = (index: number) => (index === columnCount - 1 ? lastWidth : baseWidth)

  const headerRow = new TableRow({
    tableHeader: true,
    children: headers.map((header, index) => tableCell(header, widthFor(index), fonts, theme, { header: true })),
  })
  const bodyRows = block.rows.map(
    (row, rowIndex) =>
      new TableRow({
        children: headers.map((_, index) => tableCell(row[index] ?? '', widthFor(index), fonts, theme, { alt: rowIndex % 2 === 1 })),
      }),
  )

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      top: border(theme.rule),
      bottom: border(theme.rule),
      left: border(theme.rule),
      right: border(theme.rule),
      insideHorizontal: border(theme.rule),
      insideVertical: border(theme.rule),
    },
    rows: [headerRow, ...bodyRows],
  })
}

function blockToChildren(block: Block, fonts: DocxFontSpec, theme: DocTheme): (Paragraph | Table)[] {
  if (block.type === 'heading') {
    if (block.level === 1) {
      return [
        new Paragraph({
          heading: HeadingLevel.HEADING_1,
          children: [makeRun(block.text, { bold: true, color: theme.ink, size: 34 }, fonts)],
        }),
      ]
    }
    if (block.level === 2) {
      return [
        new Paragraph({
          heading: HeadingLevel.HEADING_2,
          border: { bottom: border(theme.accent, 8) },
          spacing: { before: 320, after: 160 },
          children: [makeRun(block.text, { bold: true, color: theme.ink, size: 28 }, fonts)],
        }),
      ]
    }
    return [
      new Paragraph({
        heading: HeadingLevel.HEADING_3,
        spacing: { before: 240, after: 100 },
        children: [makeRun(block.text, { bold: true, color: theme.accentDark, size: 23 }, fonts)],
      }),
    ]
  }

  if (block.type === 'paragraph') {
    return [
      new Paragraph({
        spacing: { after: 180, line: 300 },
        children: [makeRun(block.text, { color: theme.body, size: 20 }, fonts)],
      }),
    ]
  }

  if (block.type === 'bullets') {
    return block.items.map(
      (item) =>
        new Paragraph({
          bullet: { level: 0 },
          spacing: { after: 80, line: 290 },
          children: [makeRun(item, { color: theme.body, size: 20 }, fonts)],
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
            makeRun(`${index + 1}.  `, { bold: true, color: theme.accentDark, size: 20 }, fonts),
            makeRun(item, { color: theme.body, size: 20 }, fonts),
          ],
        }),
    )
  }

  if (block.type === 'callout') {
    return [
      new Paragraph({
        shading: { type: ShadingType.CLEAR, fill: theme.soft, color: 'auto' },
        border: { left: { style: BorderStyle.SINGLE, size: 20, color: theme.accent, space: 12 } },
        indent: { left: 200, right: 160 },
        spacing: { before: 160, after: 260, line: 300 },
        children: [makeRun(block.text, { color: theme.body, size: 19 }, fonts)],
      }),
    ]
  }

  return [buildTable(block, fonts, theme)]
}

export async function renderMarkdownDocx(markdown: string, ctx: RenderContext): Promise<RenderedDocument> {
  const parsed = parseMarkdown(markdown)
  const { title, blocks } = extractDocumentTitle(parsed, ctx.title)
  const logicalText = [title, ctx.subtitle, blocksToPlainText(blocks)].filter(Boolean).join('\n\n')
  const fonts = resolveDocxFonts(`${logicalText} ${ctx.missionTitle}`)
  const theme = resolveDocTheme(ctx.styleHint, `${title} ${ctx.missionTitle}`)
  const INK = theme.ink
  const BODY = theme.body
  const MUTED = theme.muted
  const ACCENT = theme.accent
  const ACCENT_DARK = theme.accentDark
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
        makeRun('MISSIONZERO  ·  DELIVERABLE', { bold: true, color: ACCENT, size: 15, characterSpacing: 30 }, fonts),
      ],
    }),
    new Paragraph({
      spacing: { after: 120, line: 320 },
      children: [makeRun(title, { bold: true, color: INK, size: 42 }, fonts)],
    }),
  ]

  if (ctx.subtitle) {
    children.push(
      new Paragraph({
        spacing: { after: 100, line: 300 },
        children: [makeRun(ctx.subtitle, { color: MUTED, size: 21 }, fonts)],
      }),
    )
  }

  children.push(
    new Paragraph({
      spacing: { after: 120 },
      children: [makeRun(`${ctx.missionTitle}  ·  ${dateLabel}`, { color: MUTED, size: 16 }, fonts)],
    }),
    new Paragraph({
      border: { bottom: border(ACCENT, 12) },
      spacing: { after: 300 },
      children: [],
    }),
  )

  for (const block of blocks) {
    children.push(...blockToChildren(block, fonts, theme))
  }

  if (blocks.length === 0) {
    children.push(
      new Paragraph({
        spacing: { after: 180, line: 300 },
        children: [makeRun(markdown.trim(), { color: BODY, size: 20 }, fonts)],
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
          run: { font: fonts.runFont, size: 20, sizeComplexScript: 20, color: BODY },
          paragraph: { spacing: { line: 300, after: 160 } },
        },
        heading1: { run: { font: fonts.runFont, size: 34, sizeComplexScript: 34, bold: true, boldComplexScript: true, color: INK } },
        heading2: { run: { font: fonts.runFont, size: 28, sizeComplexScript: 28, bold: true, boldComplexScript: true, color: INK } },
        heading3: { run: { font: fonts.runFont, size: 23, sizeComplexScript: 23, bold: true, boldComplexScript: true, color: ACCENT_DARK } },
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
                  makeRun(`MissionZero · ${ctx.missionTitle} — Page `, { color: MUTED, size: 16 }, fonts),
                  new TextRun({ children: [PageNumber.CURRENT], font: fonts.runFont, color: MUTED, size: 16, sizeComplexScript: 16 }),
                  makeRun(' of ', { color: MUTED, size: 16 }, fonts),
                  new TextRun({ children: [PageNumber.TOTAL_PAGES], font: fonts.runFont, color: MUTED, size: 16, sizeComplexScript: 16 }),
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
