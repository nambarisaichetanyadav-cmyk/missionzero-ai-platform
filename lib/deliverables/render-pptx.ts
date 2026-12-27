import JSZip from 'jszip'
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

interface DeckTheme {
  id: 'carbon' | 'obsidian' | 'emerald' | 'editorial'
  darkBg: string
  darkSurface: string
  darkBorder: string
  darkText: string
  darkMuted: string
  slideBg: string
  cardBg: string
  cardBorder: string
  ink: string
  body: string
  muted: string
  accent: string
  accentBright: string
  accentSoft: string
  secondary: string
  allDark: boolean
}

const THEMES: Record<DeckTheme['id'], DeckTheme> = {
  carbon: {
    id: 'carbon',
    darkBg: '09090B',
    darkSurface: '141418',
    darkBorder: '27272A',
    darkText: 'FAFAFA',
    darkMuted: 'A1A1AA',
    slideBg: 'F6F7F9',
    cardBg: 'FFFFFF',
    cardBorder: 'E4E4E7',
    ink: '09090B',
    body: '3F3F46',
    muted: '71717A',
    accent: '059669',
    accentBright: '34D399',
    accentSoft: 'ECFDF5',
    secondary: '0891B2',
    allDark: false,
  },
  obsidian: {
    id: 'obsidian',
    darkBg: '070B14',
    darkSurface: '111827',
    darkBorder: '1F2937',
    darkText: 'F8FAFC',
    darkMuted: '94A3B8',
    slideBg: '0B1120',
    cardBg: '131C31',
    cardBorder: '24324D',
    ink: 'F8FAFC',
    body: 'CBD5E1',
    muted: '94A3B8',
    accent: '22D3EE',
    accentBright: '67E8F9',
    accentSoft: '0E2A3B',
    secondary: '10B981',
    allDark: true,
  },
  emerald: {
    id: 'emerald',
    darkBg: '051A16',
    darkSurface: '0D2B24',
    darkBorder: '16473B',
    darkText: 'F0FDF9',
    darkMuted: '99C7BC',
    slideBg: 'F4FAF8',
    cardBg: 'FFFFFF',
    cardBorder: 'D1E7E0',
    ink: '052E26',
    body: '284A42',
    muted: '5B7A72',
    accent: '0D9488',
    accentBright: '2DD4BF',
    accentSoft: 'CCFBF1',
    secondary: '0284C7',
    allDark: false,
  },
  editorial: {
    id: 'editorial',
    darkBg: '111827',
    darkSurface: '1E293B',
    darkBorder: '334155',
    darkText: 'F8FAFC',
    darkMuted: 'CBD5E1',
    slideBg: 'FAF8F5',
    cardBg: 'FFFFFF',
    cardBorder: 'E7E2D9',
    ink: '111827',
    body: '374151',
    muted: '6B7280',
    accent: '0F766E',
    accentBright: 'F59E0B',
    accentSoft: 'FEF3C7',
    secondary: 'D97706',
    allDark: false,
  },
}

const SLIDE_W = 13.333
const SLIDE_H = 7.5
const MARGIN_X = 0.65
const INDIC_PATTERN = /[\u0900-\u0DFF]/

function pickTheme(source: string, hasIndic: boolean): DeckTheme {
  const lower = source.toLowerCase()
  if (/(pitch|launch|keynote|product|future|space|cyber|quantum|robotics|startup|vision|os\b|neural|gpu)/.test(lower)) {
    return THEMES.obsidian
  }
  if (/(finance|revenue|market|growth|invest|budget|sustainab|green|climate|health|medical|education|roadmap|study)/.test(lower)) {
    return THEMES.emerald
  }
  if (hasIndic || /(story|history|culture|moral|ethics|values|book|literature|guide|overview|research|report|policy|నీతి|పరిచయం|ఇతిహాసం|కథ|इतिहास|संस्कृति)/.test(lower)) {
    return THEMES.editorial
  }
  return THEMES.carbon
}

function stripInvalidXmlChars(value: string): string {
  // Remove XML 1.0 illegal control characters that break PowerPoint / JSZip parsers.
  return value.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
}

function sanitizeDeck(deck: DeckContent, ctx: RenderContext): DeckContent {
  const slides = (deck.slides ?? [])
    .map((slide) => ({
      title: stripInvalidXmlChars(String(slide.title ?? '')).trim().slice(0, 140),
      bullets: (slide.bullets ?? [])
        .map((bullet) => stripInvalidXmlChars(String(bullet)).trim())
        .filter(Boolean)
        .slice(0, 7),
      notes: stripInvalidXmlChars(String(slide.notes ?? '')).trim().slice(0, 600),
    }))
    .filter((slide) => slide.title.length > 0)
  return {
    title: stripInvalidXmlChars(String(deck.title ?? '')).trim() || ctx.title,
    subtitle: stripInvalidXmlChars(String(deck.subtitle ?? '')).trim() || ctx.subtitle,
    slides,
  }
}

/** Splits "Heading: details" or "Heading — details" into crisp card title + body text. */
function splitBullet(raw: string): { head: string | null; body: string } {
  const match = raw.match(/^([^:—–]{2,48}?)\s*(?::|—|–)\s+(.+)$/)
  if (match && match[2].trim().length >= 6) {
    return { head: match[1].trim(), body: match[2].trim() }
  }
  return { head: null, body: raw.trim() }
}

function isTimelineSlide(slide: DeckSlide): boolean {
  if (slide.bullets.length < 3 || slide.bullets.length > 5) return false
  if (/(timeline|roadmap|schedule|steps|phases|journey|plan|process|workflow|how it works|day\s*\d|దశలు|ప్రణాళిక|రోడ్‌మ్యాప్|चरण|योजना|రోజులు)/i.test(slide.title)) {
    return true
  }
  const sequentialHits = slide.bullets.filter((b) =>
    /^(step|phase|stage|day|week|month|quarter|q[1-4]|దశ|రోజు|चरण|दिन|\d+[.)])\b/i.test(b.trim()),
  ).length
  return sequentialHits >= 2
}

function isClosingSlide(slide: DeckSlide, index: number, total: number): boolean {
  if (index !== total - 1 || total < 2) return false
  return /(conclusion|summary|takeaway|next step|thank|wrap|final|key points|closing|ముగింపు|సారాంశం|ధన్యవాదాలు|నిష్కర్ష|निष्कर्ष|सारांश|धन्यवाद|முடிவு|উপসংহার)/i.test(
    slide.title,
  )
}

type LayoutKind = 'bento' | 'timeline' | 'split' | 'columns' | 'closing'

function pickLayout(slide: DeckSlide, index: number, total: number, prev: LayoutKind | null): LayoutKind {
  if (isClosingSlide(slide, index, total)) return 'closing'
  if (isTimelineSlide(slide)) return 'timeline'
  const count = slide.bullets.length
  if (count >= 6) return 'columns'
  if (count === 4 && prev !== 'bento') return 'bento'
  if (count === 3 && prev !== 'bento') return 'bento'
  if (count === 3 || count === 4) return 'split'
  if (count <= 2 || count === 5) return prev === 'split' ? 'columns' : 'split'
  return 'columns'
}

/** Draws subtle modern geometric rings & glass shards for dark hero/closing slides. */
function decorateDarkCanvas(pptx: PptxGenJS, slide: PptxGenJS.Slide, theme: DeckTheme, variant: 'cover' | 'closing') {
  slide.background = { color: theme.darkBg }
  const anchorX = variant === 'cover' ? 9.4 : -1.6
  const anchorY = variant === 'cover' ? -0.9 : 2.8

  // Concentric translucent precision rings
  slide.addShape(pptx.ShapeType.ellipse, {
    x: anchorX,
    y: anchorY,
    w: 5.6,
    h: 5.6,
    fill: { color: theme.accentBright, transparency: 92 },
    line: { color: theme.accentBright, transparency: 78, width: 1.2 },
  })
  slide.addShape(pptx.ShapeType.ellipse, {
    x: anchorX + 0.9,
    y: anchorY + 0.9,
    w: 3.8,
    h: 3.8,
    fill: { color: theme.secondary, transparency: 90 },
    line: { color: theme.secondary, transparency: 72, width: 1 },
  })
  slide.addShape(pptx.ShapeType.ellipse, {
    x: anchorX + 1.85,
    y: anchorY + 1.85,
    w: 1.9,
    h: 1.9,
    fill: { color: theme.accentBright, transparency: 84 },
    line: { color: 'FFFFFF', transparency: 82, width: 0.75 },
  })

  // Crisp left architectural accent rail
  slide.addShape(pptx.ShapeType.rect, {
    x: 0,
    y: 0,
    w: 0.14,
    h: SLIDE_H,
    fill: { color: theme.accentBright },
  })

  // Subtle decorative horizontal hairline near footer
  slide.addShape(pptx.ShapeType.rect, {
    x: MARGIN_X,
    y: 6.55,
    w: SLIDE_W - MARGIN_X * 2,
    h: 0.012,
    fill: { color: theme.darkBorder },
  })
}

function addSlideHeader(
  pptx: PptxGenJS,
  page: PptxGenJS.Slide,
  title: string,
  slideNumber: number,
  totalSlides: number,
  theme: DeckTheme,
  fontFace: string,
  eyebrow: string,
) {
  page.background = { color: theme.slideBg }

  // Ultra-thin top progress bar indicating deck progress
  const progressRatio = slideNumber / Math.max(1, totalSlides)
  page.addShape(pptx.ShapeType.rect, {
    x: 0,
    y: 0,
    w: SLIDE_W,
    h: 0.06,
    fill: { color: theme.cardBorder },
  })
  page.addShape(pptx.ShapeType.rect, {
    x: 0,
    y: 0,
    w: SLIDE_W * progressRatio,
    h: 0.06,
    fill: { color: theme.accent },
  })

  // Eyebrow chip
  page.addText(eyebrow.toUpperCase(), {
    x: MARGIN_X,
    y: 0.34,
    w: 7,
    h: 0.26,
    fontFace: 'Calibri',
    fontSize: 9.5,
    bold: true,
    color: theme.accent,
    charSpacing: 1.8,
  })

  // Crisp slide title
  page.addText(title, {
    x: MARGIN_X,
    y: 0.58,
    w: 11.4,
    h: 0.78,
    fontFace,
    fontSize: title.length > 62 ? 22 : title.length > 42 ? 25 : 28,
    bold: true,
    color: theme.ink,
    valign: 'middle',
    fit: 'shrink',
  })

  // Subtle slide number badge top-right
  page.addShape(pptx.ShapeType.roundRect, {
    x: SLIDE_W - MARGIN_X - 0.85,
    y: 0.58,
    w: 0.85,
    h: 0.38,
    rectRadius: 0.19,
    fill: { color: theme.cardBg },
    line: { color: theme.cardBorder, width: 0.75 },
  })
  page.addText(`${String(slideNumber).padStart(2, '0')} / ${String(totalSlides).padStart(2, '0')}`, {
    x: SLIDE_W - MARGIN_X - 0.85,
    y: 0.58,
    w: 0.85,
    h: 0.38,
    fontFace: 'Calibri',
    fontSize: 9,
    bold: true,
    color: theme.muted,
    align: 'center',
    valign: 'middle',
  })

  // Bottom hairline + minimal footer
  page.addShape(pptx.ShapeType.rect, {
    x: MARGIN_X,
    y: 6.92,
    w: SLIDE_W - MARGIN_X * 2,
    h: 0.01,
    fill: { color: theme.cardBorder },
  })
  page.addText('MISSIONZERO  ·  STUDIO DECK', {
    x: MARGIN_X,
    y: 6.98,
    w: 5,
    h: 0.3,
    fontFace: 'Calibri',
    fontSize: 8.5,
    bold: true,
    color: theme.muted,
    charSpacing: 1.2,
  })
  page.addText(`${slideNumber}`, {
    x: SLIDE_W - MARGIN_X - 1,
    y: 6.98,
    w: 1,
    h: 0.3,
    fontFace: 'Calibri',
    fontSize: 9,
    bold: true,
    color: theme.muted,
    align: 'right',
  })
}

function renderBentoLayout(
  pptx: PptxGenJS,
  page: PptxGenJS.Slide,
  bullets: string[],
  theme: DeckTheme,
  fontFace: string,
  hasIndic: boolean,
) {
  const count = bullets.length
  const cols = count === 3 ? 3 : 2
  const rows = Math.ceil(count / cols)
  const gapX = 0.28
  const gapY = 0.28
  const areaW = SLIDE_W - MARGIN_X * 2
  const areaY = 1.62
  const areaH = 5.02
  const cardW = (areaW - gapX * (cols - 1)) / cols
  const cardH = (areaH - gapY * (rows - 1)) / rows
  const lineSpacing = hasIndic ? 1.24 : 1.12

  bullets.forEach((raw, i) => {
    const col = i % cols
    const row = Math.floor(i / cols)
    const x = MARGIN_X + col * (cardW + gapX)
    const y = areaY + row * (cardH + gapY)
    const { head, body } = splitBullet(raw)
    const accentColor = i % 2 === 0 ? theme.accent : theme.secondary

    // Bento card shell
    page.addShape(pptx.ShapeType.roundRect, {
      x,
      y,
      w: cardW,
      h: cardH,
      rectRadius: 0.14,
      fill: { color: theme.cardBg },
      line: { color: theme.cardBorder, width: 1 },
      shadow: theme.allDark
        ? undefined
        : { type: 'outer', color: '000000', blur: 10, offset: 3, angle: 90, opacity: 0.05 },
    })

    // Top accent bar inside card
    page.addShape(pptx.ShapeType.roundRect, {
      x: x + 0.28,
      y: y + 0.24,
      w: 0.56,
      h: 0.08,
      rectRadius: 0.04,
      fill: { color: accentColor },
    })

    // Oversized editorial index numeral
    page.addText(String(i + 1).padStart(2, '0'), {
      x: x + cardW - 1.0,
      y: y + 0.14,
      w: 0.72,
      h: 0.45,
      fontFace: 'Calibri',
      fontSize: 20,
      bold: true,
      color: theme.allDark ? theme.darkBorder : 'E4E4E7',
      align: 'right',
    })

    if (head) {
      page.addText(head, {
        x: x + 0.28,
        y: y + 0.52,
        w: cardW - 0.56,
        h: 0.56,
        fontFace,
        fontSize: count <= 3 ? 16 : 15,
        bold: true,
        color: theme.ink,
        valign: 'top',
        fit: 'shrink',
      })
      page.addText(body, {
        x: x + 0.28,
        y: y + 1.08,
        w: cardW - 0.56,
        h: cardH - 1.3,
        fontFace,
        fontSize: body.length > 140 ? 12.5 : count <= 3 ? 13.5 : 13,
        color: theme.body,
        valign: 'top',
        lineSpacingMultiple: lineSpacing,
        fit: 'shrink',
      })
    } else {
      page.addText(body, {
        x: x + 0.28,
        y: y + 0.62,
        w: cardW - 0.56,
        h: cardH - 0.86,
        fontFace,
        fontSize: body.length > 150 ? 13 : 14.5,
        color: theme.body,
        valign: 'top',
        lineSpacingMultiple: lineSpacing,
        fit: 'shrink',
      })
    }
  })
}

function renderTimelineLayout(
  pptx: PptxGenJS,
  page: PptxGenJS.Slide,
  bullets: string[],
  theme: DeckTheme,
  fontFace: string,
  hasIndic: boolean,
) {
  const count = bullets.length
  const gap = 0.22
  const areaW = SLIDE_W - MARGIN_X * 2
  const stepW = (areaW - gap * (count - 1)) / count
  const trackY = 2.42
  const cardY = 2.98
  const cardH = 3.55
  const lineSpacing = hasIndic ? 1.24 : 1.12

  // Connecting horizontal rail
  page.addShape(pptx.ShapeType.rect, {
    x: MARGIN_X + stepW / 2,
    y: trackY,
    w: areaW - stepW,
    h: 0.05,
    fill: { color: theme.accent },
  })

  bullets.forEach((raw, i) => {
    const x = MARGIN_X + i * (stepW + gap)
    const centerX = x + stepW / 2
    const { head, body } = splitBullet(raw)

    // Milestone glowing node circle
    page.addShape(pptx.ShapeType.ellipse, {
      x: centerX - 0.34,
      y: trackY - 0.31,
      w: 0.68,
      h: 0.68,
      fill: { color: theme.accent, transparency: 82 },
    })
    page.addShape(pptx.ShapeType.ellipse, {
      x: centerX - 0.24,
      y: trackY - 0.21,
      w: 0.48,
      h: 0.48,
      fill: { color: i === count - 1 ? theme.secondary : theme.accent },
    })
    page.addText(String(i + 1), {
      x: centerX - 0.24,
      y: trackY - 0.21,
      w: 0.48,
      h: 0.48,
      fontFace: 'Calibri',
      fontSize: 13,
      bold: true,
      color: 'FFFFFF',
      align: 'center',
      valign: 'middle',
    })

    // Milestone card underneath
    page.addShape(pptx.ShapeType.roundRect, {
      x,
      y: cardY,
      w: stepW,
      h: cardH,
      rectRadius: 0.14,
      fill: { color: theme.cardBg },
      line: { color: theme.cardBorder, width: 1 },
    })

    if (head) {
      page.addText(head, {
        x: x + 0.2,
        y: cardY + 0.28,
        w: stepW - 0.4,
        h: 0.66,
        fontFace,
        fontSize: count >= 5 ? 12.5 : 14,
        bold: true,
        color: theme.ink,
        valign: 'top',
        fit: 'shrink',
      })
      page.addText(body, {
        x: x + 0.2,
        y: cardY + 0.96,
        w: stepW - 0.4,
        h: cardH - 1.18,
        fontFace,
        fontSize: count >= 5 ? 11.5 : 12.5,
        color: theme.body,
        valign: 'top',
        lineSpacingMultiple: lineSpacing,
        fit: 'shrink',
      })
    } else {
      page.addText(body, {
        x: x + 0.2,
        y: cardY + 0.34,
        w: stepW - 0.4,
        h: cardH - 0.56,
        fontFace,
        fontSize: count >= 5 ? 11.5 : 12.5,
        color: theme.body,
        valign: 'top',
        lineSpacingMultiple: lineSpacing,
        fit: 'shrink',
      })
    }
  })
}

function renderSplitLayout(
  pptx: PptxGenJS,
  page: PptxGenJS.Slide,
  bullets: string[],
  theme: DeckTheme,
  fontFace: string,
  hasIndic: boolean,
  invert: boolean,
) {
  const areaY = 1.62
  const areaH = 5.0
  const spotlightW = 4.2
  const listW = SLIDE_W - MARGIN_X * 2 - spotlightW - 0.35
  const listX = invert ? MARGIN_X + spotlightW + 0.35 : MARGIN_X
  const spotX = invert ? MARGIN_X : MARGIN_X + listW + 0.35
  const lineSpacing = hasIndic ? 1.24 : 1.12

  const mainBullets = bullets.length > 1 ? bullets.slice(0, -1) : bullets
  const spotlight = bullets[bullets.length - 1] ?? ''
  const spotParsed = splitBullet(spotlight)

  // Left (or right): sleek horizontal list cards
  const gap = 0.16
  const rowH = (areaH - gap * (mainBullets.length - 1)) / Math.max(1, mainBullets.length)
  mainBullets.forEach((raw, i) => {
    const y = areaY + i * (rowH + gap)
    const { head, body } = splitBullet(raw)

    page.addShape(pptx.ShapeType.roundRect, {
      x: listX,
      y,
      w: listW,
      h: rowH,
      rectRadius: 0.12,
      fill: { color: theme.cardBg },
      line: { color: theme.cardBorder, width: 1 },
    })
    page.addShape(pptx.ShapeType.roundRect, {
      x: listX + 0.22,
      y: y + rowH / 2 - 0.21,
      w: 0.42,
      h: 0.42,
      rectRadius: 0.1,
      fill: { color: theme.accentSoft },
    })
    page.addText(String(i + 1).padStart(2, '0'), {
      x: listX + 0.22,
      y: y + rowH / 2 - 0.21,
      w: 0.42,
      h: 0.42,
      fontFace: 'Calibri',
      fontSize: 10.5,
      bold: true,
      color: theme.allDark ? theme.accentBright : theme.accent,
      align: 'center',
      valign: 'middle',
    })

    const textRuns = head
      ? [
          { text: `${head}  —  `, options: { bold: true, color: theme.ink } },
          { text: body, options: { color: theme.body } },
        ]
      : [{ text: body, options: { color: theme.body } }]
    page.addText(textRuns, {
      x: listX + 0.8,
      y: y + 0.1,
      w: listW - 1.0,
      h: rowH - 0.2,
      fontFace,
      fontSize: mainBullets.length >= 4 ? 12.5 : 14,
      valign: 'middle',
      lineSpacingMultiple: lineSpacing,
      fit: 'shrink',
    })
  })

  // Dramatic dark keynote spotlight card
  page.addShape(pptx.ShapeType.roundRect, {
    x: spotX,
    y: areaY,
    w: spotlightW,
    h: areaH,
    rectRadius: 0.18,
    fill: { color: theme.darkBg },
    line: { color: theme.darkBorder, width: 1 },
  })
  page.addShape(pptx.ShapeType.ellipse, {
    x: spotX + spotlightW - 1.8,
    y: areaY - 0.6,
    w: 2.6,
    h: 2.6,
    fill: { color: theme.accentBright, transparency: 88 },
    line: { color: theme.accentBright, transparency: 72, width: 1 },
  })
  page.addShape(pptx.ShapeType.roundRect, {
    x: spotX + 0.34,
    y: areaY + 0.38,
    w: 0.64,
    h: 0.08,
    rectRadius: 0.04,
    fill: { color: theme.accentBright },
  })
  page.addText('KEY HIGHLIGHT', {
    x: spotX + 0.34,
    y: areaY + 0.58,
    w: spotlightW - 0.68,
    h: 0.28,
    fontFace: 'Calibri',
    fontSize: 9.5,
    bold: true,
    color: theme.accentBright,
    charSpacing: 1.8,
  })
  page.addText(spotParsed.head || 'Core Insight', {
    x: spotX + 0.34,
    y: areaY + 1.05,
    w: spotlightW - 0.68,
    h: 0.9,
    fontFace,
    fontSize: 19,
    bold: true,
    color: theme.darkText,
    valign: 'top',
    fit: 'shrink',
  })
  page.addText(spotParsed.body, {
    x: spotX + 0.34,
    y: areaY + 2.0,
    w: spotlightW - 0.68,
    h: areaH - 2.38,
    fontFace,
    fontSize: spotParsed.body.length > 180 ? 12.5 : 14,
    color: theme.darkMuted,
    valign: 'top',
    lineSpacingMultiple: hasIndic ? 1.28 : 1.18,
    fit: 'shrink',
  })
}

function renderColumnsLayout(
  pptx: PptxGenJS,
  page: PptxGenJS.Slide,
  bullets: string[],
  theme: DeckTheme,
  fontFace: string,
  hasIndic: boolean,
) {
  const areaY = 1.62
  const areaH = 5.0
  const gapX = 0.42
  const gapY = 0.2
  const colW = (SLIDE_W - MARGIN_X * 2 - gapX) / 2
  const rows = Math.ceil(bullets.length / 2)
  const rowH = (areaH - gapY * (rows - 1)) / Math.max(1, rows)
  const lineSpacing = hasIndic ? 1.24 : 1.12

  bullets.forEach((raw, i) => {
    const col = i < rows ? 0 : 1
    const row = col === 0 ? i : i - rows
    const x = MARGIN_X + col * (colW + gapX)
    const y = areaY + row * (rowH + gapY)
    const { head, body } = splitBullet(raw)

    page.addShape(pptx.ShapeType.roundRect, {
      x,
      y,
      w: colW,
      h: rowH,
      rectRadius: 0.12,
      fill: { color: theme.cardBg },
      line: { color: theme.cardBorder, width: 1 },
    })
    page.addShape(pptx.ShapeType.rect, {
      x,
      y: y + 0.16,
      w: 0.06,
      h: rowH - 0.32,
      fill: { color: i % 2 === 0 ? theme.accent : theme.secondary },
    })

    const runs = head
      ? [
          { text: `${head}\n`, options: { bold: true, color: theme.ink, fontSize: 13.5 } },
          { text: body, options: { color: theme.body, fontSize: 12 } },
        ]
      : [{ text: body, options: { color: theme.body, fontSize: 12.5 } }]
    page.addText(runs, {
      x: x + 0.24,
      y: y + 0.1,
      w: colW - 0.42,
      h: rowH - 0.2,
      fontFace,
      valign: 'middle',
      lineSpacingMultiple: lineSpacing,
      fit: 'shrink',
    })
  })
}

function renderClosingSlide(
  pptx: PptxGenJS,
  page: PptxGenJS.Slide,
  slide: DeckSlide,
  slideNumber: number,
  totalSlides: number,
  theme: DeckTheme,
  fontFace: string,
  hasIndic: boolean,
) {
  decorateDarkCanvas(pptx, page, theme, 'closing')
  page.addText('SUMMARY  ·  KEY TAKEAWAYS', {
    x: MARGIN_X,
    y: 0.65,
    w: 8,
    h: 0.3,
    fontFace: 'Calibri',
    fontSize: 10,
    bold: true,
    color: theme.accentBright,
    charSpacing: 2,
  })
  page.addText(slide.title, {
    x: MARGIN_X,
    y: 1.0,
    w: 11.4,
    h: 0.95,
    fontFace,
    fontSize: slide.title.length > 56 ? 26 : 34,
    bold: true,
    color: theme.darkText,
    valign: 'middle',
    fit: 'shrink',
  })

  const items = slide.bullets.slice(0, 4)
  if (items.length > 0) {
    const gap = 0.24
    const areaW = SLIDE_W - MARGIN_X * 2
    const cols = items.length >= 3 ? 2 : items.length
    const rows = Math.ceil(items.length / cols)
    const cardW = (areaW - gap * (cols - 1)) / cols
    const cardH = Math.min(1.9, (3.95 - gap * (rows - 1)) / rows)
    items.forEach((raw, i) => {
      const col = i % cols
      const row = Math.floor(i / cols)
      const x = MARGIN_X + col * (cardW + gap)
      const y = 2.28 + row * (cardH + gap)
      const { head, body } = splitBullet(raw)
      page.addShape(pptx.ShapeType.roundRect, {
        x,
        y,
        w: cardW,
        h: cardH,
        rectRadius: 0.14,
        fill: { color: theme.darkSurface },
        line: { color: theme.darkBorder, width: 1 },
      })
      page.addText(String(i + 1).padStart(2, '0'), {
        x: x + 0.26,
        y: y + 0.2,
        w: 0.55,
        h: 0.34,
        fontFace: 'Calibri',
        fontSize: 12,
        bold: true,
        color: theme.accentBright,
      })
      page.addText(
        head
          ? [
              { text: `${head} — `, options: { bold: true, color: theme.darkText } },
              { text: body, options: { color: theme.darkMuted } },
            ]
          : [{ text: body, options: { color: theme.darkText } }],
        {
          x: x + 0.26,
          y: y + 0.52,
          w: cardW - 0.52,
          h: cardH - 0.68,
          fontFace,
          fontSize: 13.5,
          valign: 'top',
          lineSpacingMultiple: hasIndic ? 1.26 : 1.15,
          fit: 'shrink',
        },
      )
    })
  }

  page.addText('MISSIONZERO  ·  AUTONOMOUS AI EXECUTION', {
    x: MARGIN_X,
    y: 6.72,
    w: 7,
    h: 0.3,
    fontFace: 'Calibri',
    fontSize: 9,
    bold: true,
    color: theme.darkMuted,
    charSpacing: 1.5,
  })
  page.addText(`${slideNumber} / ${totalSlides}`, {
    x: SLIDE_W - MARGIN_X - 1.2,
    y: 6.72,
    w: 1.2,
    h: 0.3,
    fontFace: 'Calibri',
    fontSize: 9.5,
    bold: true,
    color: theme.darkMuted,
    align: 'right',
  })
}

const TRANSITION_XML = [
  '<p:transition spd="med" advClick="1"><p:fade/></p:transition>',
  '<p:transition spd="med" advClick="1"><p:push dir="l"/></p:transition>',
  '<p:transition spd="med" advClick="1"><p:wipe dir="r"/></p:transition>',
  '<p:transition spd="med" advClick="1"><p:cover dir="l"/></p:transition>',
]

/** Builds a valid OOXML auto-playing staggered fade entrance animation block for real shapes on a slide. */
function buildEntranceTimingXml(shapeIds: number[]): string {
  const targets = shapeIds.slice(0, 14)
  if (targets.length === 0) return ''

  let nextId = 5
  const children = targets
    .map((spid, idx) => {
      const parId = nextId++
      const setId = nextId++
      const animId = nextId++
      const delay = idx === 0 ? 0 : idx * 80
      return (
        `<p:par><p:cTn id="${parId}" presetID="10" presetClass="entr" presetSubtype="0" fill="hold" nodeType="${idx === 0 ? 'afterEffect' : 'withEffect'}">` +
        `<p:stCondLst><p:cond delay="${delay}"/></p:stCondLst>` +
        `<p:childTnLst>` +
        `<p:set><p:cBhvr><p:cTn id="${setId}" dur="1" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst></p:cTn>` +
        `<p:tgtEl><p:spTgt spid="${spid}"/></p:tgtEl><p:attrNameLst><p:attrName>style.visibility</p:attrName></p:attrNameLst></p:cBhvr>` +
        `<p:to><p:strVal val="visible"/></p:to></p:set>` +
        `<p:animEffect transition="in" filter="fade"><p:cBhvr><p:cTn id="${animId}" dur="400"/>` +
        `<p:tgtEl><p:spTgt spid="${spid}"/></p:tgtEl></p:cBhvr></p:animEffect>` +
        `</p:childTnLst></p:cTn></p:par>`
      )
    })
    .join('')

  return (
    `<p:timing><p:tnLst><p:par><p:cTn id="1" dur="indefinite" restart="never" nodeType="tmRoot">` +
    `<p:childTnLst><p:seq concurrent="1" nextAc="seek"><p:cTn id="2" dur="indefinite" nodeType="mainSeq">` +
    `<p:childTnLst><p:par><p:cTn id="3" fill="hold">` +
    `<p:stCondLst><p:cond delay="indefinite"/><p:cond evt="onBegin" delay="0"><p:tn val="2"/></p:cond></p:stCondLst>` +
    `<p:childTnLst><p:par><p:cTn id="4" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst>` +
    `<p:childTnLst>${children}</p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn>` +
    `<p:prevCondLst><p:cond evt="onPrev" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:prevCondLst>` +
    `<p:nextCondLst><p:cond evt="onNext" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:nextCondLst>` +
    `</p:seq></p:childTnLst></p:cTn></p:par></p:tnLst></p:timing>`
  )
}

/** Post-processes each slide XML inside the generated PPTX to inject native transitions & entrance animations. */
async function injectTransitionsAndAnimations(buffer: Buffer): Promise<Buffer> {
  const zip = await JSZip.loadAsync(buffer)
  const slideFiles = Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name))
    .sort((a, b) => {
      const na = Number(a.match(/\d+/)?.[0] ?? 0)
      const nb = Number(b.match(/\d+/)?.[0] ?? 0)
      return na - nb
    })

  for (let i = 0; i < slideFiles.length; i += 1) {
    const file = slideFiles[i]
    const xml = await zip.file(file)!.async('string')
    if (xml.includes('<p:transition') || !xml.includes('</p:clrMapOvr>')) continue

    // Animate only real content shapes (skip id="1" group root and tiny background bars/ellipses when many exist)
    const shapeIds = [...xml.matchAll(/<p:cNvPr id="(\d+)"/g)]
      .map((m) => Number(m[1]))
      .filter((id) => id >= 2)
    const transition =
      i === 0 || i === slideFiles.length - 1
        ? TRANSITION_XML[0]
        : TRANSITION_XML[(i % (TRANSITION_XML.length - 1)) + 1]
    const timing = buildEntranceTimingXml(shapeIds.slice(1))
    const updated = xml.replace('</p:clrMapOvr>', `</p:clrMapOvr>${transition}${timing}`)
    zip.file(file, updated)
  }

  return await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' })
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
  const hasIndic = INDIC_PATTERN.test(`${logicalText} ${ctx.missionTitle}`)
  const fontFace = hasIndic ? 'Nirmala UI' : 'Calibri'
  const theme = pickTheme(`${deck.title} ${ctx.missionTitle}`, hasIndic)
  const totalSlides = deck.slides.length + 1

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

  // Slide 1 — Cinematic 2026 Hero Cover
  const cover = pptx.addSlide()
  decorateDarkCanvas(pptx, cover, theme, 'cover')

  // Title text is added before the eyebrow so extracted slide titles read as the deck title.
  cover.addText(deck.title, {
    x: MARGIN_X + 0.2,
    y: 1.95,
    w: 9.2,
    h: 2.05,
    fontFace,
    fontSize: deck.title.length > 64 ? 34 : deck.title.length > 40 ? 40 : 46,
    bold: true,
    color: theme.darkText,
    valign: 'top',
    lineSpacingMultiple: hasIndic ? 1.24 : 1.08,
    fit: 'shrink',
  })

  // Pill eyebrow tag
  cover.addShape(pptx.ShapeType.roundRect, {
    x: MARGIN_X + 0.2,
    y: 0.92,
    w: 2.95,
    h: 0.38,
    rectRadius: 0.19,
    fill: { color: theme.darkSurface },
    line: { color: theme.accentBright, transparency: 45, width: 0.9 },
  })
  cover.addText('MISSIONZERO  ·  2026 DECK', {
    x: MARGIN_X + 0.2,
    y: 0.92,
    w: 2.95,
    h: 0.38,
    fontFace: 'Calibri',
    fontSize: 9.5,
    bold: true,
    color: theme.accentBright,
    align: 'center',
    valign: 'middle',
    charSpacing: 1.4,
  })

  if (deck.subtitle) {
    cover.addText(deck.subtitle, {
      x: MARGIN_X + 0.2,
      y: 4.18,
      w: 8.6,
      h: 1.15,
      fontFace,
      fontSize: 18,
      color: theme.darkMuted,
      valign: 'top',
      lineSpacingMultiple: hasIndic ? 1.26 : 1.18,
      fit: 'shrink',
    })
  }

  cover.addShape(pptx.ShapeType.roundRect, {
    x: MARGIN_X + 0.2,
    y: 5.58,
    w: 1.25,
    h: 0.08,
    rectRadius: 0.04,
    fill: { color: theme.accentBright },
  })

  cover.addText(`${ctx.missionTitle}  ·  ${dateLabel}`, {
    x: MARGIN_X + 0.2,
    y: 6.7,
    w: 8.5,
    h: 0.32,
    fontFace,
    fontSize: 10.5,
    color: theme.darkMuted,
  })
  cover.addText(`${totalSlides} SLIDES`, {
    x: SLIDE_W - MARGIN_X - 2.0,
    y: 6.7,
    w: 2.0,
    h: 0.32,
    fontFace: 'Calibri',
    fontSize: 9.5,
    bold: true,
    color: theme.accentBright,
    align: 'right',
    charSpacing: 1.5,
  })

  // Content slides with dynamic modern layouts
  let prevLayout: LayoutKind | null = null
  let splitToggle = false

  deck.slides.forEach((slide, index) => {
    const slideNumber = index + 2
    const page = pptx.addSlide()
    const layout = pickLayout(slide, index, deck.slides.length, prevLayout)
    prevLayout = layout

    if (layout === 'closing') {
      renderClosingSlide(pptx, page, slide, slideNumber, totalSlides, theme, fontFace, hasIndic)
    } else {
      const sectionLabel =
        layout === 'timeline'
          ? `Roadmap  ·  Section ${String(index + 1).padStart(2, '0')}`
          : layout === 'bento'
            ? `Highlights  ·  Section ${String(index + 1).padStart(2, '0')}`
            : layout === 'split'
              ? `Key Points  ·  Section ${String(index + 1).padStart(2, '0')}`
              : `Overview  ·  Section ${String(index + 1).padStart(2, '0')}`
      addSlideHeader(pptx, page, slide.title, slideNumber, totalSlides, theme, fontFace, sectionLabel)

      if (layout === 'bento') {
        renderBentoLayout(pptx, page, slide.bullets, theme, fontFace, hasIndic)
      } else if (layout === 'timeline') {
        renderTimelineLayout(pptx, page, slide.bullets, theme, fontFace, hasIndic)
      } else if (layout === 'split') {
        renderSplitLayout(pptx, page, slide.bullets, theme, fontFace, hasIndic, splitToggle)
        splitToggle = !splitToggle
      } else {
        renderColumnsLayout(pptx, page, slide.bullets, theme, fontFace, hasIndic)
      }
    }

    if (slide.notes) page.addNotes(slide.notes)
  })

  const rawOutput = await pptx.write({ outputType: 'nodebuffer' })
  const rawBuffer = Buffer.isBuffer(rawOutput) ? rawOutput : Buffer.from(rawOutput as ArrayBuffer)
  const animatedBuffer = await injectTransitionsAndAnimations(rawBuffer)
  return { buffer: animatedBuffer, previewText: logicalText, logicalText }
}
