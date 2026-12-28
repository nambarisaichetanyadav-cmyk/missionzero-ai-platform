export type PptxThemeCategory = 'all' | 'pitch' | 'tech' | 'academic' | 'creative' | 'minimal'

export type PptxThemeId =
  | 'carbon'
  | 'obsidian'
  | 'emerald'
  | 'editorial'
  | 'swiss'
  | 'oceanic'
  | 'royal'
  | 'sunset'
  | 'nordic'
  | 'forest'
  | 'terracotta'
  | 'midnight'

export interface PptxTheme {
  id: PptxThemeId
  label: string
  category: Exclude<PptxThemeCategory, 'all'>
  hint: string
  /** 6-char hex colors without leading '#' (for PptxGenJS compatibility). */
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

export const PPTX_THEME_CATEGORIES: { id: PptxThemeCategory; label: string }[] = [
  { id: 'all', label: 'All (12)' },
  { id: 'pitch', label: 'Pitch' },
  { id: 'tech', label: 'Tech & AI' },
  { id: 'academic', label: 'Academic' },
  { id: 'creative', label: 'Creative' },
  { id: 'minimal', label: 'Minimal' },
]

export const PPTX_THEMES: Record<PptxThemeId, PptxTheme> = {
  carbon: {
    id: 'carbon',
    label: 'Carbon Dark',
    category: 'pitch',
    hint: 'Modern executive & startup decks',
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
    label: 'Obsidian Tech',
    category: 'tech',
    hint: 'Dark cyan keynote for AI & product',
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
    label: 'Emerald Research',
    category: 'academic',
    hint: 'Healthcare, science & sustainability',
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
    label: 'Editorial Light',
    category: 'academic',
    hint: 'Clean classrooms, seminars & reports',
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
  swiss: {
    id: 'swiss',
    label: 'Swiss Monochrome',
    category: 'minimal',
    hint: 'Bold black, white & signal red grid',
    darkBg: '0A0A0A',
    darkSurface: '171717',
    darkBorder: '333333',
    darkText: 'FFFFFF',
    darkMuted: 'A3A3A3',
    slideBg: 'FFFFFF',
    cardBg: 'F5F5F5',
    cardBorder: 'E5E5E5',
    ink: '0A0A0A',
    body: '262626',
    muted: '525252',
    accent: 'DC2626',
    accentBright: 'F87171',
    accentSoft: 'FEF2F2',
    secondary: '171717',
    allDark: false,
  },
  oceanic: {
    id: 'oceanic',
    label: 'Oceanic SaaS',
    category: 'tech',
    hint: 'Deep navy & cobalt for SaaS decks',
    darkBg: '08142B',
    darkSurface: '102347',
    darkBorder: '1E3A6E',
    darkText: 'F8FAFC',
    darkMuted: '93C5FD',
    slideBg: 'F3F7FD',
    cardBg: 'FFFFFF',
    cardBorder: 'D8E4F8',
    ink: '0F172A',
    body: '334155',
    muted: '64748B',
    accent: '2563EB',
    accentBright: '60A5FA',
    accentSoft: 'DBEAFE',
    secondary: '0EA5E9',
    allDark: false,
  },
  royal: {
    id: 'royal',
    label: 'Royal Indigo',
    category: 'pitch',
    hint: 'Boardroom strategy, consulting & fintech',
    darkBg: '141236',
    darkSurface: '211D54',
    darkBorder: '342E7A',
    darkText: 'FAF5FF',
    darkMuted: 'C4B5FD',
    slideBg: 'F7F6FC',
    cardBg: 'FFFFFF',
    cardBorder: 'E2DDF5',
    ink: '1E1B4B',
    body: '37305F',
    muted: '636089',
    accent: '4F46E5',
    accentBright: 'FBBF24',
    accentSoft: 'EEF2FF',
    secondary: 'D97706',
    allDark: false,
  },
  sunset: {
    id: 'sunset',
    label: 'Sunset Pitch',
    category: 'creative',
    hint: 'Warm coral energy for marketing & demos',
    darkBg: '1E1216',
    darkSurface: '2E1B21',
    darkBorder: '472B34',
    darkText: 'FFF7ED',
    darkMuted: 'FDBA74',
    slideBg: 'FFF9F5',
    cardBg: 'FFFFFF',
    cardBorder: 'F5DFD0',
    ink: '2A1419',
    body: '573940',
    muted: '8A6B70',
    accent: 'EA580C',
    accentBright: 'FB923C',
    accentSoft: 'FFEDD5',
    secondary: 'E11D48',
    allDark: false,
  },
  nordic: {
    id: 'nordic',
    label: 'Nordic Slate',
    category: 'minimal',
    hint: 'Calm slate blue for engineering docs',
    darkBg: '0F172A',
    darkSurface: '1E293B',
    darkBorder: '334155',
    darkText: 'F1F5F9',
    darkMuted: '94A3B8',
    slideBg: 'F8FAFC',
    cardBg: 'FFFFFF',
    cardBorder: 'E2E8F0',
    ink: '0F172A',
    body: '334155',
    muted: '64748B',
    accent: '475569',
    accentBright: '38BDF8',
    accentSoft: 'F1F5F9',
    secondary: '0284C7',
    allDark: false,
  },
  forest: {
    id: 'forest',
    label: 'Forest Sage',
    category: 'academic',
    hint: 'Grounded green for climate & education',
    darkBg: '0D1F14',
    darkSurface: '163321',
    darkBorder: '234D33',
    darkText: 'F0FDF4',
    darkMuted: '86EFAC',
    slideBg: 'F6F9F4',
    cardBg: 'FFFFFF',
    cardBorder: 'DCE6D7',
    ink: '14261B',
    body: '31473A',
    muted: '5F7466',
    accent: '15803D',
    accentBright: '4ADE80',
    accentSoft: 'DCFCE7',
    secondary: 'CA8A04',
    allDark: false,
  },
  terracotta: {
    id: 'terracotta',
    label: 'Terracotta Story',
    category: 'creative',
    hint: 'Warm earth tones for culture & stories',
    darkBg: '231612',
    darkSurface: '36221C',
    darkBorder: '4F342B',
    darkText: 'FEF7EE',
    darkMuted: 'E7BFA4',
    slideBg: 'FCF6EE',
    cardBg: 'FFFFFF',
    cardBorder: 'EBDCCB',
    ink: '2B1810',
    body: '53382C',
    muted: '846557',
    accent: 'C2410C',
    accentBright: 'F59E0B',
    accentSoft: 'FFEDD5',
    secondary: '4D7C0F',
    allDark: false,
  },
  midnight: {
    id: 'midnight',
    label: 'Midnight Violet',
    category: 'tech',
    hint: 'Full-dark violet canvas for launches',
    darkBg: '0B0718',
    darkSurface: '160F2E',
    darkBorder: '291E52',
    darkText: 'F5F3FF',
    darkMuted: 'C4B5FD',
    slideBg: '0F0A22',
    cardBg: '1A1238',
    cardBorder: '2F235E',
    ink: 'F5F3FF',
    body: 'DDD6FE',
    muted: 'A78BFA',
    accent: 'A78BFA',
    accentBright: 'C4B5FD',
    accentSoft: '251A4A',
    secondary: '22D3EE',
    allDark: true,
  },
}

export const PPTX_THEME_LIST: PptxTheme[] = Object.values(PPTX_THEMES)

const PPTX_THEME_IDS = new Set<string>(Object.keys(PPTX_THEMES))

function extractExplicitStyleToken(source: string): string | null {
  const match = source.match(/\b(?:visual\s+style\s+preference|design\s+theme|document\s+style|theme)\s*[:=]\s*([a-z][a-z0-9_-]{1,28})\b/i)
  return match ? match[1].toLowerCase() : null
}

/** Resolves a PPTX theme honoring an explicit user choice first, then topic keywords. */
export function resolvePptxTheme(styleHint: string | undefined, fallbackText: string, hasIndic: boolean): PptxTheme {
  const combinedHint = styleHint ?? ''
  const explicit = extractExplicitStyleToken(combinedHint)
  if (explicit && PPTX_THEME_IDS.has(explicit)) {
    return PPTX_THEMES[explicit as PptxThemeId]
  }
  const lowerHint = combinedHint.toLowerCase()
  for (const id of Object.keys(PPTX_THEMES) as PptxThemeId[]) {
    if (new RegExp(`\\b${id}\\s+(?:theme|style|template)\\b`).test(lowerHint)) {
      return PPTX_THEMES[id]
    }
  }

  const lower = `${fallbackText} ${lowerHint}`.toLowerCase()
  if (/(pitch|launch|keynote|product|future|space|cyber|quantum|robotics|startup|vision|os\b|neural|gpu)/.test(lower)) {
    return PPTX_THEMES.obsidian
  }
  if (/(finance|revenue|market|growth|invest|budget|sustainab|green|climate|health|medical|education|roadmap|study)/.test(lower)) {
    return PPTX_THEMES.emerald
  }
  if (/(design|brand|creative|marketing|event|festival|social)/.test(lower)) {
    return PPTX_THEMES.sunset
  }
  if (/(strategy|consulting|fintech|enterprise|executive|board)/.test(lower)) {
    return PPTX_THEMES.royal
  }
  if (hasIndic || /(story|history|culture|moral|ethics|values|book|literature|guide|overview|research|report|policy|నీతి|పరిచయం|ఇతిహాసం|కథ|इतिहास|संस्कृति)/.test(lower)) {
    return PPTX_THEMES.editorial
  }
  return PPTX_THEMES.carbon
}

export type DocThemeId = 'executive' | 'carbon' | 'emerald' | 'royal' | 'editorial' | 'crimson'

export interface DocTheme {
  id: DocThemeId
  label: string
  hint: string
  /** 6-char hex colors without leading '#' (compatible with docx and prefixed for pdfkit). */
  ink: string
  body: string
  muted: string
  accent: string
  accentDark: string
  soft: string
  rule: string
  altRow: string
}

export const DOC_THEMES: Record<DocThemeId, DocTheme> = {
  executive: {
    id: 'executive',
    label: 'Executive Teal',
    hint: 'Clean corporate & project reports',
    ink: '12202F',
    body: '243546',
    muted: '5E7182',
    accent: '0E7490',
    accentDark: '0B4D60',
    soft: 'E9F4F7',
    rule: 'D5E0E6',
    altRow: 'F3F8FA',
  },
  carbon: {
    id: 'carbon',
    label: 'Carbon Minimal',
    hint: 'Crisp monochrome specs & docs',
    ink: '09090B',
    body: '27272A',
    muted: '63636B',
    accent: '18181B',
    accentDark: '09090B',
    soft: 'F4F4F5',
    rule: 'D4D4D8',
    altRow: 'F7F7F8',
  },
  emerald: {
    id: 'emerald',
    label: 'Emerald Research',
    hint: 'Healthcare, science & study guides',
    ink: '052E26',
    body: '23423A',
    muted: '54736B',
    accent: '0F766E',
    accentDark: '115E59',
    soft: 'E7F6F3',
    rule: 'C8E0DA',
    altRow: 'F2FAF8',
  },
  royal: {
    id: 'royal',
    label: 'Royal Indigo',
    hint: 'Proposals, strategy & whitepapers',
    ink: '1E1B4B',
    body: '2E2B57',
    muted: '615E85',
    accent: '3730A3',
    accentDark: '29237E',
    soft: 'EEF0FC',
    rule: 'D4D6EE',
    altRow: 'F4F5FD',
  },
  editorial: {
    id: 'editorial',
    label: 'Editorial Warm',
    hint: 'Essays, humanities & notes',
    ink: '291810',
    body: '473429',
    muted: '786458',
    accent: '9A3412',
    accentDark: '7C2D12',
    soft: 'FDF1E7',
    rule: 'E8D5C7',
    altRow: 'FCF7F2',
  },
  crimson: {
    id: 'crimson',
    label: 'Crimson Brief',
    hint: 'Executive memos & policy briefs',
    ink: '2B0B14',
    body: '472630',
    muted: '785862',
    accent: '9F1239',
    accentDark: '7A0E2C',
    soft: 'FCEEF2',
    rule: 'E9CFD7',
    altRow: 'FDF5F7',
  },
}

export const DOC_THEME_LIST: DocTheme[] = Object.values(DOC_THEMES)

const DOC_THEME_IDS = new Set<string>(Object.keys(DOC_THEMES))

/** Resolves a PDF/DOCX theme honoring an explicit user choice first, defaulting to Executive Teal. */
export function resolveDocTheme(styleHint: string | undefined, fallbackText: string): DocTheme {
  const combinedHint = styleHint ?? ''
  const explicit = extractExplicitStyleToken(combinedHint)
  if (explicit && DOC_THEME_IDS.has(explicit)) {
    return DOC_THEMES[explicit as DocThemeId]
  }
  const lower = `${combinedHint} ${fallbackText}`.toLowerCase()
  for (const id of Object.keys(DOC_THEMES) as DocThemeId[]) {
    if (new RegExp(`\\b${id}\\s+(?:style|theme|template)\\b`).test(lower)) {
      return DOC_THEMES[id]
    }
  }
  return DOC_THEMES.executive
}
