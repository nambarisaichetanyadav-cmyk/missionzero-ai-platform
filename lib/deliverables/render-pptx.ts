import PptxGenJS from 'pptxgenjs'
import type { RenderContext, RenderedDocument } from './render-pdf'

export interface DeckSlide {
  title: string
  bullets: string[]
  notes: string
}

export interface DeckContent {
  title: string
  subtitle: string
  slides: DeckSlide[]
}

const NAVY = '0B1626'
const INK = '12202F'
const BODY = '2A3B4D'
const MUTED = '6B7C8F'
const ACCENT = '0E7490'
const ACCENT_BRIGHT = '22D3EE'
const PALE = 'D6E2EA'

function sanitizeDeck(deck: DeckContent, ctx: RenderContext): DeckContent {
  const slides = (deck.slides ?? [])
    .map((slide) => ({
      title: String(slide.title ?? '').trim().slice(0, 140),
      bullets: (slide.bullets ?? []).map((bullet) => String(bullet).trim()).filter(Boolean).slice(0, 7),
      notes: String(slide.notes ?? '').trim().slice(0, 600),
    }))
    .filter((slide) => slide.title.length > 0)
  return {
    title: String(deck.title ?? '').trim() || ctx.title,
    subtitle: String(deck.subtitle ?? '').trim() || ctx.subtitle,
    slides,
  }
}

export async function renderDeckPptx(rawDeck: DeckContent, ctx: RenderContext): Promise<RenderedDocument> {
  const deck = sanitizeDeck(rawDeck, ctx)
  if (deck.slides.length === 0) {
    throw new Error('The deck has no slides.')
  }
  const logicalText = [
    deck.title,
    deck.subtitle,
    ...deck.slides.map((slide, index) => `Slide ${index + 2}: ${slide.title}\n${slide.bullets.map((b) => `• ${b}`).join('\n')}`),
  ]
    .filter(Boolean)
    .join('\n\n')
  const hasIndic = /[\u0900-\u0DFF]/.test(`${logicalText} ${ctx.missionTitle}`)
  const fontFace = hasIndic ? 'Nirmala UI' : 'Calibri'

  const dateLabel = new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(ctx.generatedAt))

  const pptx = new PptxGenJS()
  pptx.layout = 'LAYOUT_WIDE'
  pptx.author = 'MissionZero'
  pptx.company = 'MissionZero'
  pptx.title = deck.title
  pptx.subject = ctx.subtitle

  // Title slide
  const cover = pptx.addSlide()
  cover.background = { color: NAVY }
  cover.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 0.18, h: 7.5, fill: { color: ACCENT_BRIGHT } })
  // Title text is added before the eyebrow so extracted slide titles read as the deck title.
  cover.addText(deck.title, {
    x: 0.82,
    y: 1.85,
    w: 11.6,
    h: 1.9,
    fontFace,
    fontSize: deck.title.length > 64 ? 32 : 38,
    bold: true,
    color: 'FFFFFF',
    valign: 'top',
    fit: 'shrink',
  })
  cover.addText('MISSIONZERO  ·  DECK', {
    x: 0.85,
    y: 0.75,
    w: 8,
    h: 0.3,
    fontFace: 'Calibri',
    fontSize: 11,
    bold: true,
    color: '7DD3E8',
    charSpacing: 2,
  })
  if (deck.subtitle) {
    cover.addText(deck.subtitle, {
      x: 0.85,
      y: 3.95,
      w: 10.6,
      h: 1.2,
      fontFace,
      fontSize: 18,
      color: PALE,
      valign: 'top',
      fit: 'shrink',
    })
  }
  cover.addShape(pptx.ShapeType.rect, { x: 0.88, y: 5.55, w: 1.4, h: 0.06, fill: { color: ACCENT_BRIGHT } })
  cover.addText(`${ctx.missionTitle}  ·  ${dateLabel}`, {
    x: 0.85,
    y: 5.85,
    w: 11.4,
    h: 0.35,
    fontFace,
    fontSize: 11,
    color: '8FA3B5',
  })

  deck.slides.forEach((slide, index) => {
    const page = pptx.addSlide()
    page.background = { color: 'FFFFFF' }
    page.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 13.333, h: 0.1, fill: { color: ACCENT } })
    page.addText(slide.title, {
      x: 0.65,
      y: 0.45,
      w: 12.0,
      h: 0.85,
      fontFace,
      fontSize: slide.title.length > 58 ? 22 : 26,
      bold: true,
      color: INK,
      valign: 'middle',
      fit: 'shrink',
    })
    page.addShape(pptx.ShapeType.rect, { x: 0.68, y: 1.34, w: 1.15, h: 0.055, fill: { color: ACCENT } })
    page.addText(slide.bullets.length > 0 ? slide.bullets.join('\n') : ' ', {
      x: 0.78,
      y: 1.66,
      w: 11.85,
      h: 4.95,
      fontFace,
      fontSize: slide.bullets.length > 6 ? 15 : slide.bullets.some((b) => b.length > 110) ? 15 : 18,
      color: BODY,
      valign: 'top',
      bullet: { type: 'bullet', characterCode: '25CF', indent: 18 },
      paraSpaceAfter: 12,
      lineSpacingMultiple: hasIndic ? 1.28 : 1.08,
      fit: 'shrink',
    })
    if (slide.notes) page.addNotes(slide.notes)
    page.addText('MissionZero', { x: 0.68, y: 7.03, w: 3, h: 0.25, fontFace: 'Calibri', fontSize: 9, color: MUTED })
    page.addText(`${index + 2} / ${deck.slides.length + 1}`, {
      x: 11.6,
      y: 7.03,
      w: 1.05,
      h: 0.25,
      fontFace: 'Calibri',
      fontSize: 9,
      color: MUTED,
      align: 'right',
    })
  })

  const output = await pptx.write({ outputType: 'nodebuffer' })
  const buffer = Buffer.isBuffer(output) ? output : Buffer.from(output as ArrayBuffer)
  return { buffer, previewText: logicalText, logicalText }
}
