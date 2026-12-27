import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'

const ROOT = process.cwd()
const FONTS_DIR = path.join(ROOT, 'lib', 'deliverables', 'fonts')

const EXPECTED_FONT_FILES = [
  'Hind-Regular.ttf',
  'Hind-Bold.ttf',
  'HindGuntur-Regular.ttf',
  'HindGuntur-Bold.ttf',
  'HindMadurai-Regular.ttf',
  'HindMadurai-Bold.ttf',
  'HindSiliguri-Regular.ttf',
  'HindSiliguri-Bold.ttf',
  'NotoSansGujarati-Regular.ttf',
  'NotoSansGujarati-Bold.ttf',
  'NotoSansGurmukhi-Regular.ttf',
  'NotoSansGurmukhi-Bold.ttf',
  'NotoSansKannada-Regular.ttf',
  'NotoSansKannada-Bold.ttf',
  'NotoSansMalayalam-Regular.ttf',
  'NotoSansMalayalam-Bold.ttf',
  'NotoSansOriya-Regular.ttf',
  'NotoSansOriya-Bold.ttf',
  'OFL.txt',
]

test('all 9 Indic script font pairs (18 TTFs) and OFL license are bundled', () => {
  for (const name of EXPECTED_FONT_FILES) {
    const full = path.join(FONTS_DIR, name)
    assert.ok(fs.existsSync(full), `missing font asset: ${name}`)
    const stat = fs.statSync(full)
    if (name.endsWith('.ttf')) {
      assert.ok(stat.size > 40_000, `font ${name} looks truncated (${stat.size} bytes)`)
    } else {
      assert.ok(stat.size > 1_000, `license ${name} looks empty`)
    }
  }
})

test('DOCX, PPTX, and PDF renderers preserve Indic font shaping safeguards', () => {
  const docx = fs.readFileSync(path.join(ROOT, 'lib', 'deliverables', 'render-docx.ts'), 'utf8')
  const pptx = fs.readFileSync(path.join(ROOT, 'lib', 'deliverables', 'render-pptx.ts'), 'utf8')
  const pdf = fs.readFileSync(path.join(ROOT, 'lib', 'deliverables', 'render-pdf.ts'), 'utf8')

  assert.ok(docx.includes('Nirmala UI'), 'DOCX must keep Nirmala UI for Indic shaping')
  assert.ok(docx.includes('sizeComplexScript'), 'DOCX must keep complex-script sizing')
  assert.ok(pptx.includes('Nirmala UI'), 'PPTX must keep Nirmala UI for Indic shaping')
  assert.ok(pptx.includes('<p:transition'), 'PPTX must keep native OOXML slide transitions')
  assert.ok(pptx.includes('<p:timing'), 'PPTX must keep staggered OOXML animations')
  assert.ok(pdf.includes('NotoSansKannada'), 'PDF must keep bundled Noto Sans Indic fonts')
  assert.ok(pdf.includes('Helvetica'), 'PDF must keep Latin Helvetica fallback')
})
