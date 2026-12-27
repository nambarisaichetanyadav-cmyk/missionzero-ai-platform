import fs from 'node:fs'
import path from 'node:path'
import PDFDocument from 'pdfkit'
import { blocksToPlainText, extractDocumentTitle, parseMarkdown, type Block } from './markdown'

export interface RenderContext {
  title: string
  subtitle: string
  missionTitle: string
  format: string
  generatedAt: string
}

export interface RenderedDocument {
  buffer: Buffer
  previewText: string
  logicalText: string
}

const PAGE_WIDTH = 595.28
const PAGE_HEIGHT = 841.89
const LEFT = 54
const RIGHT = 54
const TOP = 60
const BOTTOM = 64
const CONTENT_WIDTH = PAGE_WIDTH - LEFT - RIGHT
const BOTTOM_LIMIT = PAGE_HEIGHT - BOTTOM

const INK = '#12202F'
const BODY = '#243546'
const MUTED = '#5E7182'
const ACCENT = '#0E7490'
const ACCENT_DARK = '#0B4D60'
const SOFT = '#E9F4F7'
const RULE = '#D5E0E6'
const WHITE = '#FFFFFF'

type FontSet = { body: string; bold: string }

function fontDir(): string {
  return path.join(process.cwd(), 'lib', 'deliverables', 'fonts')
}

function detectScript(text: string): 'latin' | 'devanagari' | 'bengali' | 'tamil' | 'telugu' {
  const counts: Record<'devanagari' | 'bengali' | 'tamil' | 'telugu', number> = {
    devanagari: (text.match(/[\u0900-\u097F]/g) ?? []).length,
    bengali: (text.match(/[\u0980-\u09FF]/g) ?? []).length,
    tamil: (text.match(/[\u0B80-\u0BFF]/g) ?? []).length,
    telugu: (text.match(/[\u0C00-\u0C7F]/g) ?? []).length,
  }
  let best: 'latin' | 'devanagari' | 'bengali' | 'tamil' | 'telugu' = 'latin'
  let max = 0
  for (const [script, count] of Object.entries(counts) as ['devanagari' | 'bengali' | 'tamil' | 'telugu', number][]) {
    if (count > max) {
      max = count
      best = script
    }
  }
  return best
}

function resolveFonts(doc: PDFKit.PDFDocument, text: string): FontSet {
  const script = detectScript(text)
  const files: Record<Exclude<typeof script, 'latin'>, [string, string]> = {
    devanagari: ['Hind-Regular.ttf', 'Hind-Bold.ttf'],
    bengali: ['HindSiliguri-Regular.ttf', 'HindSiliguri-Bold.ttf'],
    tamil: ['HindMadurai-Regular.ttf', 'HindMadurai-Bold.ttf'],
    telugu: ['HindGuntur-Regular.ttf', 'HindGuntur-Bold.ttf'],
  }
  if (script === 'latin') return { body: 'Helvetica', bold: 'Helvetica-Bold' }
  const [regularFile, boldFile] = files[script]
  const regularPath = path.join(fontDir(), regularFile)
  const boldPath = path.join(fontDir(), boldFile)
  if (!fs.existsSync(regularPath) || !fs.existsSync(boldPath)) {
    return { body: 'Helvetica', bold: 'Helvetica-Bold' }
  }
  doc.registerFont('MZBody', regularPath)
  doc.registerFont('MZBold', boldPath)
  return { body: 'MZBody', bold: 'MZBold' }
}

function formatDateLabel(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(date)
}

export async function renderMarkdownPdf(markdown: string, ctx: RenderContext): Promise<RenderedDocument> {
  const parsed = parseMarkdown(markdown)
  const { title, blocks } = extractDocumentTitle(parsed, ctx.title)
  const logicalText = [title, ctx.subtitle, blocksToPlainText(blocks)].filter(Boolean).join('\n\n')
  const fonts = resolveFontsSafePlaceholder()

  return await new Promise<RenderedDocument>((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margins: { top: TOP, bottom: BOTTOM, left: LEFT, right: RIGHT },
      bufferPages: true,
      autoFirstPage: true,
      info: {
        Title: title,
        Author: 'MissionZero',
        Subject: ctx.subtitle,
        Creator: 'MissionZero Creation Agent',
      },
    })
    const chunks: Buffer[] = []
    doc.on('data', (chunk: Buffer) => chunks.push(chunk))
    doc.on('error', (error: Error) => reject(error))
    doc.on('end', () => resolve({ buffer: Buffer.concat(chunks), previewText: logicalText, logicalText }))

    const fontSet = resolveFonts(doc, `${logicalText} ${ctx.missionTitle}`)
    fonts.body = fontSet.body
    fonts.bold = fontSet.bold
    const isIndic = fontSet.body !== 'Helvetica'
    const bodyLineGap = isIndic ? 4.5 : 3
    const listLineGap = isIndic ? 3.5 : 2.5

    let y = TOP

    const ensureSpace = (height: number) => {
      if (y + height > BOTTOM_LIMIT) {
        doc.addPage()
        y = TOP
      }
    }

    const drawRule = (fromY: number, color: string, weight = 0.8) => {
      doc.save().moveTo(LEFT, fromY).lineTo(LEFT + CONTENT_WIDTH, fromY).lineWidth(weight).strokeColor(color).stroke().restore()
    }

    // Document masthead
    doc.font(fonts.bold).fontSize(7.5).fillColor(ACCENT)
    doc.text('MISSIONZERO  ·  DELIVERABLE', LEFT, y, { lineBreak: false, characterSpacing: 1.1 })
    y += 16

    doc.font(fonts.bold).fontSize(22).fillColor(INK)
    const titleHeight = doc.heightOfString(title, { width: CONTENT_WIDTH, lineGap: 1 })
    doc.text(title, LEFT, y, { width: CONTENT_WIDTH, lineGap: 1 })
    y += titleHeight + 8

    if (ctx.subtitle) {
      doc.font(fonts.body).fontSize(10.5).fillColor(MUTED)
      const subtitleHeight = Math.min(doc.heightOfString(ctx.subtitle, { width: CONTENT_WIDTH, lineGap: 2 }), 46)
      doc.text(ctx.subtitle, LEFT, y, { width: CONTENT_WIDTH, lineGap: 2, height: subtitleHeight })
      y += subtitleHeight + 8
    }

    doc.font(fonts.body).fontSize(8)
    doc.fillColor(MUTED).text(
      `${ctx.missionTitle}  ·  ${formatDateLabel(ctx.generatedAt)}`.trim(),
      LEFT,
      y,
      { width: CONTENT_WIDTH, lineGap: 1 },
    )
    y += 18
    drawRule(y, ACCENT, 1.4)
    y += 20

    const drawParagraph = (text: string, options: { size?: number; color?: string; indent?: number } = {}) => {
      const size = options.size ?? 10
      const indent = options.indent ?? 0
      const width = CONTENT_WIDTH - indent
      doc.font(fonts.body).fontSize(size)
      const height = doc.heightOfString(text, { width, lineGap: bodyLineGap })
      ensureSpace(height + 4)
      doc.fillColor(options.color ?? BODY).text(text, LEFT + indent, y, { width, lineGap: bodyLineGap, align: 'left' })
      y += height + 9
    }

    const drawHeading = (block: Extract<Block, { type: 'heading' }>) => {
      if (block.level === 1) {
        ensureSpace(40)
        doc.font(fonts.bold).fontSize(16).fillColor(INK)
        const height = doc.heightOfString(block.text, { width: CONTENT_WIDTH, lineGap: 1 })
        doc.text(block.text, LEFT, y, { width: CONTENT_WIDTH, lineGap: 1 })
        y += height + 4
        drawRule(y, RULE, 0.8)
        y += 14
        return
      }
      if (block.level === 2) {
        ensureSpace(52)
        y += 8
        doc.font(fonts.bold).fontSize(13.5).fillColor(INK)
        const height = doc.heightOfString(block.text, { width: CONTENT_WIDTH, lineGap: 1 })
        doc.text(block.text, LEFT, y, { width: CONTENT_WIDTH, lineGap: 1 })
        y += height + 5
        doc.save().roundedRect(LEFT, y, 34, 2.4, 1.2).fill(ACCENT).restore()
        y += 11
        return
      }
      ensureSpace(34)
      y += 4
      doc.font(fonts.bold).fontSize(10.8).fillColor(ACCENT_DARK)
      const height = doc.heightOfString(block.text, { width: CONTENT_WIDTH, lineGap: 1 })
      doc.text(block.text, LEFT, y, { width: CONTENT_WIDTH, lineGap: 1 })
      y += height + 8
    }

    const drawList = (items: string[], ordered: boolean) => {
      const indent = 20
      const width = CONTENT_WIDTH - indent
      items.forEach((item, index) => {
        doc.font(fonts.body).fontSize(10)
        const height = doc.heightOfString(item, { width, lineGap: listLineGap })
        ensureSpace(height + 6)
        if (ordered) {
          doc.font(fonts.bold).fontSize(9.5).fillColor(ACCENT_DARK)
          doc.text(`${index + 1}.`, LEFT, y + 1, { width: indent - 4, lineBreak: false })
        } else {
          doc.save().circle(LEFT + 4.5, y + 5.2, 1.7).fill(ACCENT).restore()
        }
        doc.font(fonts.body).fontSize(10).fillColor(BODY)
        doc.text(item, LEFT + indent, y, { width, lineGap: listLineGap })
        y += height + 5
      })
      y += 5
    }

    const drawCallout = (text: string) => {
      const paddingX = 14
      const paddingY = 10
      const width = CONTENT_WIDTH - paddingX - 12
      doc.font(fonts.body).fontSize(9.8)
      const height = doc.heightOfString(text, { width, lineGap: listLineGap }) + paddingY * 2
      ensureSpace(height + 8)
      doc.save().roundedRect(LEFT, y, CONTENT_WIDTH, height, 5).fill(SOFT).restore()
      doc.save().roundedRect(LEFT, y, 3.2, height, 1.6).fill(ACCENT).restore()
      doc.font(fonts.body).fontSize(9.8).fillColor(BODY)
      doc.text(text, LEFT + paddingX + 4, y + paddingY, { width, lineGap: listLineGap })
      y += height + 12
    }

    const drawTable = (headers: string[], rows: string[][]) => {
      const columnCount = Math.min(headers.length, 6)
      if (columnCount === 0) return
      const safeHeaders = headers.slice(0, columnCount)
      const safeRows = rows.map((row) => safeHeaders.map((_, index) => row[index] ?? ''))
      const padX = 5
      const padY = 4
      const fontSizes = 8.4

      doc.font(fonts.body).fontSize(fontSizes)
      const natural = safeHeaders.map((header, index) => {
        doc.font(fonts.bold).fontSize(fontSizes)
        let widest = doc.widthOfString(header)
        doc.font(fonts.body).fontSize(fontSizes)
        for (const row of safeRows) {
          widest = Math.max(widest, doc.widthOfString(row[index] ?? ''))
        }
        return Math.min(190, Math.max(46, widest + padX * 2 + 4))
      })
      const total = natural.reduce((sum, value) => sum + value, 0)
      const scale = CONTENT_WIDTH / total
      const widths = natural.map((value) => value * scale)

      const rowHeight = (cells: string[], bold: boolean) => {
        doc.font(bold ? fonts.bold : fonts.body).fontSize(fontSizes)
        let tallest = 14
        cells.forEach((cell, index) => {
          const height = doc.heightOfString(cell || ' ', { width: widths[index] - padX * 2, lineGap: 1 })
          tallest = Math.max(tallest, height)
        })
        return Math.min(tallest + padY * 2, BOTTOM_LIMIT - TOP - padY * 2)
      }

      const paintRow = (cells: string[], bold: boolean, fill: string, color: string) => {
        const height = rowHeight(cells, bold)
        const rowTop = y
        let x = LEFT
        doc.save().rect(LEFT, rowTop, CONTENT_WIDTH, height).fill(fill).restore()
        cells.forEach((cell, index) => {
          doc.font(bold ? fonts.bold : fonts.body).fontSize(fontSizes).fillColor(color)
          doc.text(cell, x + padX, rowTop + padY, {
            width: widths[index] - padX * 2,
            height: height - padY * 2,
            lineGap: 1,
          })
          x += widths[index]
        })
        doc.save().lineWidth(0.5).strokeColor(RULE)
        doc.moveTo(LEFT, rowTop + height).lineTo(LEFT + CONTENT_WIDTH, rowTop + height).stroke()
        let gridX = LEFT
        for (let index = 0; index <= columnCount; index += 1) {
          doc.moveTo(gridX, rowTop).lineTo(gridX, rowTop + height).stroke()
          if (index < columnCount) gridX += widths[index]
        }
        doc.restore()
        y = rowTop + height
      }

      const headerHeight = rowHeight(safeHeaders, true)
      ensureSpace(headerHeight + rowHeight(safeRows[0] ?? safeHeaders, false))
      paintRow(safeHeaders, true, ACCENT, WHITE)
      safeRows.forEach((row, rowIndex) => {
        const needed = rowHeight(row, false)
        if (y + needed > BOTTOM_LIMIT) {
          doc.addPage()
          y = TOP
          paintRow(safeHeaders, true, ACCENT, WHITE)
        }
        paintRow(row, false, rowIndex % 2 === 1 ? '#F3F8FA' : WHITE, BODY)
      })
      y += 14
    }

    for (const block of blocks) {
      if (block.type === 'heading') drawHeading(block)
      else if (block.type === 'paragraph') drawParagraph(block.text)
      else if (block.type === 'bullets') drawList(block.items, false)
      else if (block.type === 'numbered') drawList(block.items, true)
      else if (block.type === 'callout') drawCallout(block.text)
      else if (block.type === 'table') drawTable(block.headers, block.rows)
    }

    if (blocks.length === 0) {
      drawParagraph(markdown.trim(), { size: 10 })
    }

    // Footers with page numbers, drawn after all pages exist
    const range = doc.bufferedPageRange()
    const footerTitle = ctx.missionTitle.length > 58 ? `${ctx.missionTitle.slice(0, 55)}…` : ctx.missionTitle
    for (let index = 0; index < range.count; index += 1) {
      doc.switchToPage(range.start + index)
      const savedBottom = doc.page.margins.bottom
      doc.page.margins.bottom = 0
      const footerY = PAGE_HEIGHT - 36
      doc.save().moveTo(LEFT, footerY - 10).lineTo(LEFT + CONTENT_WIDTH, footerY - 10).lineWidth(0.6).strokeColor(RULE).stroke().restore()
      doc.font(fonts.body).fontSize(7.5).fillColor(MUTED)
      doc.text(`MissionZero  ·  ${footerTitle}`, LEFT, footerY, { width: CONTENT_WIDTH * 0.7, lineBreak: false })
      doc.text(`Page ${index + 1} of ${range.count}`, LEFT + CONTENT_WIDTH * 0.7, footerY, {
        width: CONTENT_WIDTH * 0.3,
        align: 'right',
        lineBreak: false,
      })
      doc.page.margins.bottom = savedBottom
    }

    doc.end()
  })
}

function resolveFontsSafePlaceholder(): FontSet {
  return { body: 'Helvetica', bold: 'Helvetica-Bold' }
}
