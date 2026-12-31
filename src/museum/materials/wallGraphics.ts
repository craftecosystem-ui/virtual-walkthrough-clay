/**
 * WALL GRAPHICS — canvas-rendered typography & illustration textures.
 *
 * Everything is laid out in physical METRES and rasterised at a fixed pixel
 * density (≥ ~500 px/m; small, text-dense items get more), capped at 4096 px.
 * Transparent textures contain ink only and are meant to be overlaid on a
 * plaster wall (like cut vinyl lettering); opaque ones are printed panels/cards.
 *
 * Fonts are provided by the app via CSS: "Cormorant Garamond" (300–600) and
 * "Inter" (400–600). Each factory awaits `document.fonts.load` first.
 */

import { breath } from '../utils/breath'
import * as THREE from 'three'
import { loc, numberIn, translate, type Lang } from '../i18n/core'
import { airy, brush, cutIn, facesOf, lined, readIn, space } from '../i18n/paint'
import { languageOf } from '../i18n/languages'
import { EXHIBITION_TITLE, type InfographicConfig } from '../config/infographics'
import { mulberry32 } from './noise'

const INK = '#2e2a26'
const INK_SOFT = 'rgba(46, 42, 38, 0.78)'
const ACCENT = '#8a4a33'
const PAPER = '#f5f1e8'
const CARD = '#f7f4ee'
const MAX_PX = 4096

/* ------------------------------------------------------------------ */
/* Infrastructure                                                      */
/* ------------------------------------------------------------------ */

let fontsReady: Promise<void> | null = null

/** Resolve once the display/UI fonts are loaded, with the letters of the language (or after a timeout — never rejects). */
export async function ensureWallFonts(lang: Lang = 'en'): Promise<void> {
  await Promise.all([latinFonts(), facesOf(lang)])
}
function latinFonts(): Promise<void> {
  if (fontsReady) return fontsReady
  fontsReady = (async () => {
    if (typeof document === 'undefined' || !document.fonts) return
    const specs = [
      `300 64px "Cormorant Garamond"`,
      `400 64px "Cormorant Garamond"`,
      `500 64px "Cormorant Garamond"`,
      `600 64px "Cormorant Garamond"`,
      `400 32px Inter`,
      `500 32px Inter`,
      `600 32px Inter`,
    ]
    const load = Promise.all(specs.map((s) => document.fonts.load(s).catch(() => []))).then(() => undefined)
    const timeout = new Promise<void>((r) => setTimeout(r, 4000))
    await Promise.race([load, timeout])
  })()
  return fontsReady
}

interface Surface {
  canvas: HTMLCanvasElement
  ctx: CanvasRenderingContext2D
  /** px per metre */
  s: number
  W: number
  H: number
  /** metres → px */
  m: (v: number) => number
}

function surface(widthM: number, heightM: number, pxPerM: number): Surface {
  const s = Math.min(pxPerM, MAX_PX / Math.max(widthM, heightM))
  const W = Math.max(2, Math.round(widthM * s))
  const H = Math.max(2, Math.round(heightM * s))
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('2D canvas unavailable')
  ctx.textBaseline = 'alphabetic'
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  return { canvas, ctx, s, W, H, m: (v) => v * s }
}

function toTexture(canvas: HTMLCanvasElement, name: string): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(canvas)
  t.name = name
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  t.generateMipmaps = true
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.magFilter = THREE.LinearFilter
  t.needsUpdate = true
  return t
}

function setFont(ctx: CanvasRenderingContext2D, weight: number, px: number, family: string, spacingEm = 0) {
  ctx.font = `${weight} ${px.toFixed(2)}px ${family}`
  space(ctx, spacingEm * px)
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const out: string[] = []
  for (const para of text.split('\n')) {
    const words = para.split(/\s+/).filter(Boolean)
    let line = ''
    for (const w of words) {
      const test = line ? `${line} ${w}` : w
      if (ctx.measureText(test).width <= maxW || !line) line = test
      else {
        out.push(line)
        line = w
      }
    }
    if (line) out.push(line)
  }
  return out
}

/** Width that holds ~`chars` characters of running text in the current font. */
function measureWidthForChars(ctx: CanvasRenderingContext2D, chars: number): number {
  const sample = 'the craft of carving a block and pressing colour onto cloth by hand '
  return (ctx.measureText(sample).width / sample.length) * chars
}

/* ------------------------------------------------------------------ */
/* 1. Reveal-wall title lettering (transparent)                         */
/* ------------------------------------------------------------------ */

export interface TitleWallOptions {
  /** World height (m) of the texture's bottom edge. Default 0 (texture starts at the floor). */
  bottomY?: number
}

export async function createTitleWallTexture(widthM: number, heightM: number, options: TitleWallOptions = {}): Promise<THREE.CanvasTexture> {
  await ensureWallFonts()
  const { ctx, m, s } = surface(widthM, heightM, 650)
  const bottomY = options.bottomY ?? 0
  const T = EXHIBITION_TITLE
  const SERIF = cutIn('en'), SANS = readIn('en')

  const left = Math.max(0.12, widthM * 0.14)
  const blockW = Math.min(widthM - left - 0.12, widthM * 0.68)

  // Size the title to the composition width (max 0.26 m cap-ish size).
  setFont(ctx, 400, 100, SERIF, -0.005)
  const titleW100 = ctx.measureText(T.title).width
  const titleSize = Math.min(0.27, (m(blockW) / titleW100) * 100 / s)

  const kickerSize = Math.max(0.028, titleSize * 0.14)
  const subSize = titleSize * 0.34
  const introSize = Math.max(0.032, titleSize * 0.16)
  const introLH = introSize * 1.62

  setFont(ctx, 400, m(introSize), SANS)
  const introMaxW = Math.min(m(blockW * 0.92), measureWidthForChars(ctx, 62))
  const introLines = wrap(ctx, T.intro, introMaxW)

  // Vertical rhythm (metres, measured downward from the kicker baseline).
  const gapKT = titleSize * 0.95
  const gapTS = subSize * 1.55
  const gapSR = subSize * 1.0
  const gapRI = introSize * 2.2
  const blockH = gapKT + gapTS + gapSR + gapRI + (introLines.length - 1) * introLH + kickerSize
  // Centre the block a little above eye level (1.6 m), keep inside the texture.
  const centreY = 1.78 - bottomY
  let topY = centreY + blockH / 2 // world height (rel. to bottom edge) of kicker baseline
  topY = Math.min(topY, heightM - kickerSize - 0.1)
  topY = Math.max(topY, blockH + 0.08)
  const Y = (h: number) => m(heightM - h) // height above bottom → canvas y

  let y = topY
  // Kicker — letter-spaced small caps in madder.
  ctx.fillStyle = ACCENT
  setFont(ctx, 500, m(kickerSize), SANS, 0.32)
  ctx.fillText(T.kicker.toUpperCase(), m(left), Y(y))

  // Title
  y -= gapKT
  ctx.fillStyle = INK
  setFont(ctx, 400, m(titleSize), SERIF, -0.005)
  ctx.fillText(T.title, m(left - titleSize * 0.04), Y(y))

  // Subtitle
  y -= gapTS
  ctx.fillStyle = INK_SOFT
  setFont(ctx, 400, m(subSize), SERIF, 0.02)
  ctx.fillText(T.subtitle, m(left), Y(y))

  // Rule
  y -= gapSR
  ctx.fillStyle = ACCENT
  ctx.fillRect(m(left), Y(y), m(Math.min(0.36, blockW * 0.16)), Math.max(1.5, m(0.0028)))

  // Intro paragraph
  y -= gapRI
  ctx.fillStyle = INK
  setFont(ctx, 400, m(introSize), SANS)
  for (const line of introLines) {
    ctx.fillText(line, m(left), Y(y))
    y -= introLH
  }

  return toTexture(ctx.canvas, 'title-wall')
}

/* ------------------------------------------------------------------ */
/* 1b. Facade lettering (transparent)                                  */
/* ------------------------------------------------------------------ */

/**
 * The exhibition's name above the pavilion door: widely spaced serif capitals in oxblood,
 * sized to fit `widthM` on one line, centred. Transparent background.
 */
export async function createFacadeLetteringTexture(text: string, widthM: number, heightM: number, lang: Lang, opts: { capM?: number; inlay?: boolean } = {}): Promise<THREE.CanvasTexture> {
  await ensureWallFonts(lang)
  await breath()
  const { ctx, m, W, H } = surface(widthM, heightM, 420)
  brush(ctx, lang)
  const SERIF = cutIn(lang)
  const label = text.trim().toUpperCase()
  const spacing = lang !== 'en' ? 0 : opts.inlay ? 0.16 : 0.32
  setFont(ctx, 500, 100, SERIF, spacing)
  const w100 = ctx.measureText(label).width
  // a requested cap height (Cormorant's capitals are ~0.63 em), never wider than the strip
  const want = opts.capM ? m(opts.capM / 0.63) : m(heightM * 0.62)
  let size = Math.min(want, (W * 0.96 * 100) / Math.max(1, w100))
  const box = ctx.measureText(label), high = box.actualBoundingBoxAscent + box.actualBoundingBoxDescent
  if (lang !== 'en') size = Math.min(size, (H * 0.94 * 100) / Math.max(1, high))
  setFont(ctx, opts.inlay ? 600 : 500, size, SERIF, spacing)
  ctx.textAlign = 'center'
  const x = W / 2 + (size * spacing) / 2
  const y = H / 2 + (lang === 'en' ? size * 0.32 : ((box.actualBoundingBoxAscent - box.actualBoundingBoxDescent) / 200) * size)
  if (opts.inlay) {
    // raised brass letters: their shadow on the clay below-right, then the letter face in white
    // (the material's brass colour and metalness tint it)
    ctx.fillStyle = 'rgba(28, 10, 6, 0.6)'
    ctx.fillText(label, x + size * 0.035, y + size * 0.05)
    ctx.fillStyle = '#ffffff'
  } else ctx.fillStyle = '#6a2a22'
  // letter-spacing adds space after the last glyph too: shift back by half of it
  ctx.fillText(label, x, y)
  return toTexture(ctx.canvas, 'facade-lettering')
}

/* ------------------------------------------------------------------ */
/* 2. Craft infographic panels (opaque print)                           */
/* ------------------------------------------------------------------ */

export async function createInfographicTexture(cfg: InfographicConfig, widthM: number, heightM: number, lang: Lang): Promise<THREE.CanvasTexture> {
  await ensureWallFonts(lang)
  await breath()
  const { ctx, m } = surface(widthM, heightM, 1000)
  const { from, bar } = brush(ctx, lang)
  const SERIF = cutIn(lang), SANS = readIn(lang), wide = m(widthM)

  // Paper
  ctx.fillStyle = PAPER
  ctx.fillRect(0, 0, m(widthM), m(heightM))
  paperGrain(ctx, m(widthM), m(heightM), cfg.id.length * 17 + 3)
  // Subtle inset border
  ctx.strokeStyle = 'rgba(46, 42, 38, 0.13)'
  ctx.lineWidth = Math.max(1, m(0.0014))
  const inset = Math.min(widthM, heightM) * 0.022
  ctx.strokeRect(m(inset), m(inset), m(widthM - inset * 2), m(heightM - inset * 2))

  const u = Math.min(widthM / 1.45, heightM / 1.95) // layout unit relative to the design size
  const pad = 0.11 * u
  const innerW = widthM - pad * 2
  let y = pad + 0.02 * u

  // Header: number + series line
  ctx.fillStyle = ACCENT
  setFont(ctx, 500, m(0.085 * u), SERIF)
  const num = loc(cfg, 'kicker', lang) ?? cfg.kicker
  y += 0.07 * u
  ctx.fillText(num, from(m(pad), wide), m(y))
  const numW = ctx.measureText(num).width
  bar(m(pad) + numW + m(0.03 * u), m(y - 0.026 * u), m(0.1 * u), Math.max(1, m(0.0018)), wide)
  ctx.fillStyle = 'rgba(46, 42, 38, 0.55)'
  setFont(ctx, 500, m(0.019 * u), SANS, 0.24)
  ctx.fillText(translate(lang, 'panel.craft'), from(m(pad) + numW + m(0.16 * u), wide), m(y - 0.02 * u))

  // Title
  y += 0.15 * u * airy(lang)
  ctx.fillStyle = INK
  setFont(ctx, 500, m(0.115 * u), SERIF, -0.005)
  const titleLines = wrap(ctx, loc(cfg, 'title', lang) ?? cfg.title, m(innerW))
  for (const l of titleLines) {
    ctx.fillText(lined(l, lang), from(m(pad), wide), m(y))
    y += 0.12 * u * airy(lang)
  }
  y -= 0.12 * u

  // Illustration band
  const illTop = y + 0.07 * u
  const illH = 0.7 * u
  ctx.save()
  drawIllustration(ctx, cfg, { x: m(pad), y: m(illTop), w: m(innerW), h: m(illH) }, m(0.0032 * u), m(u), lang)
  ctx.restore()

  // Thin rule before body
  y = illTop + illH + 0.07 * u
  ctx.fillStyle = 'rgba(46, 42, 38, 0.18)'
  ctx.fillRect(m(pad), m(y), m(innerW), Math.max(1, m(0.0012)))

  // Body text
  y += 0.085 * u
  ctx.fillStyle = INK
  const maxY = heightM - pad
  let bodySize = 0.034 * u
  let bodyLines: string[]
  // a language that needs more room is set smaller, never cut short
  for (;;) {
    setFont(ctx, 400, m(bodySize), SANS)
    bodyLines = wrap(ctx, loc(cfg, 'body', lang) ?? cfg.body, lang === 'en' ? Math.min(m(innerW), measureWidthForChars(ctx, 52)) : m(innerW))
    if (lang === 'en' || y + (bodyLines.length - 1) * bodySize * 1.6 <= maxY || bodySize < 0.016 * u) break
    bodySize *= 0.95
  }
  const bodyLH = bodySize * 1.6
  for (const l of bodyLines) {
    if (y > maxY) break
    ctx.fillText(lined(l, lang), from(m(pad), wide), m(y))
    y += bodyLH
  }


  return toTexture(ctx.canvas, `infographic-${cfg.id}`)
}

function paperGrain(ctx: CanvasRenderingContext2D, W: number, H: number, seed: number) {
  // Very faint fibre speckle so the print doesn't read as flat CG white.
  const img = ctx.getImageData(0, 0, W, H)
  const d = img.data
  const rnd = mulberry32(seed)
  for (let i = 0; i < d.length; i += 4) {
    const n = (rnd() - 0.5) * 5
    d[i] += n
    d[i + 1] += n
    d[i + 2] += n
  }
  ctx.putImageData(img, 0, 0)
}

interface Box {
  x: number
  y: number
  w: number
  h: number
}

/** Line illustrations. `lw` = base stroke width px, `U` = px per layout-metre. */
function drawIllustration(ctx: CanvasRenderingContext2D, cfg: InfographicConfig, b: Box, lw: number, U: number, lang: Lang) {
  ctx.strokeStyle = INK
  ctx.fillStyle = INK
  ctx.lineWidth = lw
  switch (cfg.icon) {
    case 'map':
      return drawMap(ctx, b, lw, U, lang)
    case 'dye':
      return drawDyes(ctx, b, lw, U, lang)
    case 'block':
      return drawBlock(ctx, b, lw, U, lang)
    case 'process':
      return drawProcess(ctx, b, lw, U, loc(cfg, 'steps', lang) ?? ([1, 2, 3, 4, 5] as const).map((n) => translate(lang, `panel.step.${n}`)), lang)
  }
}

/** Smooth closed curve through points (Catmull-Rom → Bézier). */
function closedCurve(ctx: CanvasRenderingContext2D, pts: [number, number][]) {
  const n = pts.length
  ctx.beginPath()
  ctx.moveTo(pts[0][0], pts[0][1])
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n]
    const p1 = pts[i]
    const p2 = pts[(i + 1) % n]
    const p3 = pts[(i + 2) % n]
    ctx.bezierCurveTo(
      p1[0] + (p2[0] - p0[0]) / 6,
      p1[1] + (p2[1] - p0[1]) / 6,
      p2[0] - (p3[0] - p1[0]) / 6,
      p2[1] - (p3[1] - p1[1]) / 6,
      p2[0],
      p2[1],
    )
  }
  ctx.closePath()
}

function drawMap(ctx: CanvasRenderingContext2D, b: Box, lw: number, U: number, lang: Lang) {
  // Abstract region outline with nested contours — explicitly not a real map.
  const cx = b.x + b.w * 0.5
  const cy = b.y + b.h * 0.52
  const R = Math.min(b.w * 0.36, b.h * 0.44)
  const rnd = mulberry32(412)
  const N = 11
  const radii = Array.from({ length: N }, () => 0.78 + rnd() * 0.3)
  const ring = (scale: number, wob: number): [number, number][] =>
    radii.map((r, i) => {
      const a = (i / N) * Math.PI * 2 - Math.PI / 2
      const rr = R * scale * (1 + (r - 0.93) * wob)
      return [cx + Math.cos(a) * rr * 1.18, cy + Math.sin(a) * rr]
    })

  ctx.save()
  ctx.fillStyle = 'rgba(138, 74, 51, 0.06)'
  closedCurve(ctx, ring(1, 1))
  ctx.fill()
  ctx.lineWidth = lw * 1.1
  ctx.strokeStyle = INK
  ctx.stroke()
  ctx.lineWidth = lw * 0.55
  ctx.strokeStyle = 'rgba(46, 42, 38, 0.45)'
  for (const [sc, wob] of [
    [0.78, 1.4],
    [0.56, 1.9],
    [0.34, 2.4],
  ] as const) {
    closedCurve(ctx, ring(sc, wob))
    ctx.stroke()
  }
  // A meandering river line
  ctx.setLineDash([lw * 2.5, lw * 2.2])
  ctx.lineWidth = lw * 0.8
  ctx.strokeStyle = 'rgba(46, 42, 38, 0.6)'
  ctx.beginPath()
  ctx.moveTo(cx - R * 1.35, cy + R * 0.55)
  ctx.bezierCurveTo(cx - R * 0.6, cy + R * 0.1, cx - R * 0.2, cy + R * 0.75, cx + R * 0.3, cy + R * 0.25)
  ctx.bezierCurveTo(cx + R * 0.7, cy - R * 0.15, cx + R * 1.0, cy + R * 0.05, cx + R * 1.4, cy - R * 0.35)
  ctx.stroke()
  ctx.setLineDash([])

  // Pin
  const px = cx - R * 0.18
  const py = cy - R * 0.12
  const pr = 0.03 * U
  ctx.fillStyle = ACCENT
  ctx.beginPath()
  ctx.moveTo(px, py)
  ctx.bezierCurveTo(px - pr * 0.5, py - pr * 1.1, px - pr * 1.25, py - pr * 1.55, px - pr * 1.25, py - pr * 2.35)
  ctx.arc(px, py - pr * 2.35, pr * 1.25, Math.PI, 0)
  ctx.bezierCurveTo(px + pr * 1.25, py - pr * 1.55, px + pr * 0.5, py - pr * 1.1, px, py)
  ctx.fill()
  ctx.fillStyle = PAPER
  ctx.beginPath()
  ctx.arc(px, py - pr * 2.35, pr * 0.48, 0, Math.PI * 2)
  ctx.fill()
  // pin shadow ellipse
  ctx.fillStyle = 'rgba(46, 42, 38, 0.25)'
  ctx.beginPath()
  ctx.ellipse(px, py + pr * 0.1, pr * 0.8, pr * 0.25, 0, 0, Math.PI * 2)
  ctx.fill()

  // North arrow
  const nx = b.x + b.w - 0.05 * U
  const ny = b.y + 0.06 * U
  ctx.strokeStyle = INK
  ctx.fillStyle = INK
  ctx.lineWidth = lw * 0.8
  ctx.beginPath()
  ctx.moveTo(nx, ny + 0.07 * U)
  ctx.lineTo(nx, ny)
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(nx, ny - 0.012 * U)
  ctx.lineTo(nx - 0.012 * U, ny + 0.012 * U)
  ctx.lineTo(nx + 0.012 * U, ny + 0.012 * U)
  ctx.closePath()
  ctx.fill()
  setFont(ctx, 500, 0.022 * U, readIn(lang), 0.1)
  ctx.textAlign = 'center'
  ctx.fillText(translate(lang, 'wall.north'), nx, ny + 0.105 * U)
  ctx.textAlign = 'start'
  ctx.restore()
}

function drawDyes(ctx: CanvasRenderingContext2D, b: Box, lw: number, U: number, lang: Lang) {
  const dyes = [
    { name: translate(lang, 'panel.dye.indigo'), color: '#2f3d66' },
    { name: translate(lang, 'panel.dye.madder'), color: '#9a3d2c' },
    { name: translate(lang, 'panel.dye.ochre'), color: '#c28f36' },
  ]
  const slot = b.w / dyes.length
  const bowlW = Math.min(slot * 0.62, 0.3 * U)
  const bowlH = bowlW * 0.5
  const baseY = b.y + b.h * 0.7
  dyes.forEach((dye, i) => {
    const cx = b.x + slot * (i + 0.5)
    const top = baseY - bowlH
    // liquid surface (ellipse) and bowl body
    ctx.save()
    ctx.lineWidth = lw
    ctx.strokeStyle = INK
    // bowl
    ctx.beginPath()
    ctx.moveTo(cx - bowlW / 2, top)
    ctx.bezierCurveTo(cx - bowlW / 2, top + bowlH * 0.9, cx - bowlW * 0.28, baseY, cx, baseY)
    ctx.bezierCurveTo(cx + bowlW * 0.28, baseY, cx + bowlW / 2, top + bowlH * 0.9, cx + bowlW / 2, top)
    ctx.stroke()
    // foot
    ctx.beginPath()
    ctx.moveTo(cx - bowlW * 0.16, baseY + lw * 0.3)
    ctx.lineTo(cx - bowlW * 0.2, baseY + bowlH * 0.16)
    ctx.lineTo(cx + bowlW * 0.2, baseY + bowlH * 0.16)
    ctx.lineTo(cx + bowlW * 0.16, baseY + lw * 0.3)
    ctx.stroke()
    // rim & dye
    ctx.fillStyle = dye.color
    ctx.beginPath()
    ctx.ellipse(cx, top + bowlH * 0.05, bowlW * 0.44, bowlH * 0.13, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.beginPath()
    ctx.ellipse(cx, top, bowlW / 2, bowlH * 0.17, 0, 0, Math.PI * 2)
    ctx.stroke()
    // falling drop
    const dr = bowlW * 0.075
    const dy = top - bowlH * 0.75
    ctx.beginPath()
    ctx.moveTo(cx, dy - dr * 2.4)
    ctx.bezierCurveTo(cx + dr * 0.35, dy - dr * 1.4, cx + dr, dy - dr * 0.7, cx + dr, dy)
    ctx.arc(cx, dy, dr, 0, Math.PI)
    ctx.bezierCurveTo(cx - dr, dy - dr * 0.7, cx - dr * 0.35, dy - dr * 1.4, cx, dy - dr * 2.4)
    ctx.fill()
    // swatch + label
    const sw = bowlW * 0.5
    const sy = baseY + bowlH * 0.42
    ctx.fillRect(cx - sw / 2, sy, sw, sw * 0.16)
    ctx.fillStyle = INK
    setFont(ctx, 500, 0.022 * U, readIn(lang), 0.18)
    ctx.textAlign = 'center'
    ctx.fillText(dye.name.toUpperCase(), cx, sy + sw * 0.16 + 0.042 * U, slot * 0.98)
    ctx.textAlign = 'start'
    ctx.restore()
  })
}

function drawBlock(ctx: CanvasRenderingContext2D, b: Box, lw: number, U: number, lang: Lang) {
  // Isometric carved block (face down) with a turned handle, beside its printed repeat.
  const S = Math.min(b.w * 0.2, b.h * 0.34) // half-diagonal of the top face
  const cx = b.x + Math.max(b.w * 0.27, S * 0.9 + b.w * 0.02)
  const cy = b.y + b.h * 0.6 // half-diagonal of the top face
  const iso = (x: number, y: number, z: number): [number, number] => [cx + (x - y) * S * 0.866, cy + (x + y) * S * 0.5 - z * S]
  const thick = 0.42
  const P = {
    t0: iso(-1, -1, thick),
    t1: iso(1, -1, thick),
    t2: iso(1, 1, thick),
    t3: iso(-1, 1, thick),
    b1: iso(1, -1, 0),
    b2: iso(1, 1, 0),
    b3: iso(-1, 1, 0),
  }
  const poly = (pts: [number, number][]) => {
    ctx.beginPath()
    ctx.moveTo(pts[0][0], pts[0][1])
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1])
    ctx.closePath()
  }
  ctx.save()
  ctx.lineWidth = lw
  ctx.strokeStyle = INK
  // side faces with light tone
  ctx.fillStyle = 'rgba(138, 74, 51, 0.10)'
  poly([P.t1, P.t2, P.b2, P.b1])
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = 'rgba(138, 74, 51, 0.18)'
  poly([P.t2, P.t3, P.b3, P.b2])
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = 'rgba(245, 241, 232, 1)'
  poly([P.t0, P.t1, P.t2, P.t3])
  ctx.fill()
  ctx.stroke()
  // wood grain lines on the top face
  ctx.lineWidth = lw * 0.45
  ctx.strokeStyle = 'rgba(46, 42, 38, 0.35)'
  for (let k = -0.6; k <= 0.61; k += 0.3) {
    const a = iso(-0.85, k, thick)
    const c = iso(0.85, k + 0.08, thick)
    ctx.beginPath()
    ctx.moveTo(a[0], a[1])
    ctx.quadraticCurveTo((a[0] + c[0]) / 2, (a[1] + c[1]) / 2 - S * 0.03, c[0], c[1])
    ctx.stroke()
  }
  // carved relief hint along the bottom edge (teeth of the motif)
  ctx.lineWidth = lw * 0.6
  ctx.strokeStyle = INK
  for (let k = -0.8; k <= 0.81; k += 0.2) {
    const p = iso(k, 1, 0)
    ctx.beginPath()
    ctx.moveTo(p[0], p[1])
    ctx.lineTo(p[0], p[1] + S * 0.07)
    ctx.stroke()
  }
  // handle: a turned knob
  const hb = iso(0, 0, thick)
  const hr = S * 0.17
  const hh = S * 0.42
  ctx.lineWidth = lw
  ctx.fillStyle = PAPER
  ctx.beginPath()
  ctx.moveTo(hb[0] - hr * 0.55, hb[1])
  ctx.bezierCurveTo(hb[0] - hr * 0.25, hb[1] - hh * 0.35, hb[0] - hr * 1.25, hb[1] - hh * 0.65, hb[0] - hr, hb[1] - hh)
  ctx.lineTo(hb[0] + hr, hb[1] - hh)
  ctx.bezierCurveTo(hb[0] + hr * 1.25, hb[1] - hh * 0.65, hb[0] + hr * 0.25, hb[1] - hh * 0.35, hb[0] + hr * 0.55, hb[1])
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
  ctx.beginPath()
  ctx.ellipse(hb[0], hb[1] - hh, hr, hr * 0.42, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  ctx.beginPath()
  ctx.ellipse(hb[0], hb[1], hr * 0.55, hr * 0.22, 0, 0, Math.PI)
  ctx.stroke()
  ctx.restore()

  // Printed repeat to the right: a small four-petal motif in madder.
  const gx0 = b.x + b.w * 0.66
  const gy0 = b.y + b.h * 0.2
  const cell = Math.min(b.w * 0.105, b.h * 0.2)
  ctx.save()
  ctx.fillStyle = ACCENT
  ctx.strokeStyle = ACCENT
  ctx.lineWidth = lw * 0.6
  for (let r = 0; r < 3; r++)
    for (let c = 0; c < 3; c++) {
      const mx = gx0 + (c + (r % 2 ? 0.5 : 0)) * cell
      const my = gy0 + r * cell * 0.95 + cell * 0.5
      motif(ctx, mx, my, cell * 0.36)
    }
  ctx.fillStyle = 'rgba(46, 42, 38, 0.55)'
  setFont(ctx, 500, 0.019 * U, readIn(lang), 0.2)
  ctx.textAlign = 'left'
  ctx.fillText(translate(lang, 'panel.impression'), gx0 - cell * 0.35, gy0 + cell * 3.45)
  ctx.restore()
  // arrow block → print
  ctx.save()
  ctx.strokeStyle = 'rgba(46, 42, 38, 0.5)'
  ctx.lineWidth = lw * 0.7
  const ax0 = b.x + b.w * 0.55
  const ax1 = b.x + b.w * 0.62
  const ay = b.y + b.h * 0.5
  ctx.beginPath()
  ctx.moveTo(ax0, ay)
  ctx.lineTo(ax1, ay)
  ctx.moveTo(ax1 - lw * 3, ay - lw * 2.4)
  ctx.lineTo(ax1, ay)
  ctx.lineTo(ax1 - lw * 3, ay + lw * 2.4)
  ctx.stroke()
  ctx.restore()
}

function motif(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2
    ctx.beginPath()
    ctx.ellipse(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55, r * 0.5, r * 0.24, a, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.beginPath()
  ctx.arc(x, y, r * 0.16, 0, Math.PI * 2)
  ctx.fillStyle = PAPER
  ctx.fill()
  ctx.fillStyle = ACCENT
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + (k * Math.PI) / 2
    ctx.beginPath()
    ctx.arc(x + Math.cos(a) * r * 0.95, y + Math.sin(a) * r * 0.95, r * 0.09, 0, Math.PI * 2)
    ctx.fill()
  }
}

function drawProcess(ctx: CanvasRenderingContext2D, b: Box, lw: number, U: number, steps: string[], lang: Lang) {
  const n = steps.length
  const rtl = languageOf(lang).dir === 'rtl'
  const across = (x: number) => (rtl ? 2 * b.x + b.w - x : x)
  const vertical = b.w / n < 0.17 * U
  const r = Math.min(0.058 * U, (vertical ? b.h / n : b.w / n) * 0.24)
  ctx.save()
  const centres: [number, number][] = steps.map((_, i) =>
    vertical ? [across(b.x + r * 1.4), b.y + (b.h / n) * (i + 0.5)] : [across(b.x + (b.w / n) * (i + 0.5)), b.y + b.h * 0.42],
  )
  // connectors
  ctx.strokeStyle = 'rgba(46, 42, 38, 0.55)'
  ctx.lineWidth = lw * 0.7
  for (let i = 0; i < n - 1; i++) {
    const [x0, y0] = centres[i]
    const [x1, y1] = centres[i + 1]
    const g = (rtl && !vertical ? -1 : 1) * r * 1.35
    const sx = vertical ? x0 : x0 + g
    const sy = vertical ? y0 + g : y0
    const ex = vertical ? x1 : x1 - g
    const ey = vertical ? y1 - g : y1
    ctx.beginPath()
    ctx.moveTo(sx, sy)
    ctx.lineTo(ex, ey)
    ctx.stroke()
    const ah = lw * 2.4
    ctx.beginPath()
    if (vertical) {
      ctx.moveTo(ex - ah, ey - ah)
      ctx.lineTo(ex, ey)
      ctx.lineTo(ex + ah, ey - ah)
    } else {
      const back = rtl ? ah : -ah
      ctx.moveTo(ex + back, ey - ah)
      ctx.lineTo(ex, ey)
      ctx.lineTo(ex + back, ey + ah)
    }
    ctx.stroke()
  }
  // nodes
  steps.forEach((label, i) => {
    const [x, y] = centres[i]
    ctx.lineWidth = lw
    ctx.strokeStyle = i === n - 1 ? ACCENT : INK
    ctx.fillStyle = i === n - 1 ? ACCENT : PAPER
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = i === n - 1 ? PAPER : INK
    setFont(ctx, 500, r * 1.05, cutIn(lang))
    ctx.textAlign = 'center'
    ctx.fillText(numberIn(lang, i + 1), x, y + r * 0.36)
    ctx.fillStyle = INK
    setFont(ctx, 500, 0.022 * U, readIn(lang), 0.14)
    if (vertical) {
      ctx.textAlign = 'start'
      ctx.fillText(label.toUpperCase(), x + (rtl ? -1 : 1) * r * 1.8, y + 0.008 * U)
    } else {
      ctx.fillText(label.toUpperCase(), x, y + r + 0.055 * U, (b.w / n) * 0.98)
    }
    ctx.textAlign = 'start'
  })
  ctx.restore()
}

/* ------------------------------------------------------------------ */
/* 4. Artwork caption labels (opaque card)                              */
/* ------------------------------------------------------------------ */

export interface LabelLine {
  text: string
  style: 'title' | 'meta' | 'body'
}

export async function createLabelTexture(lines: LabelLine[], widthM: number, heightM: number, lang: Lang): Promise<THREE.CanvasTexture> {
  await ensureWallFonts(lang)
  await breath()
  const { ctx, m } = surface(widthM, heightM, 2400)
  const { from } = brush(ctx, lang)
  const SERIF = cutIn(lang), SANS = readIn(lang)
  ctx.fillStyle = CARD
  ctx.fillRect(0, 0, m(widthM), m(heightM))
  paperGrain(ctx, m(widthM), m(heightM), 91)

  const pad = Math.min(widthM, heightM) * 0.13
  const innerW = widthM - pad * 2
  const styleOf = (st: LabelLine['style'], k: number) =>
    st === 'title'
      ? { weight: 600, size: 0.0205 * k, family: SERIF, color: INK, lh: 1.18 * airy(lang), spacing: 0, before: 0, upper: false }
      : st === 'meta'
        ? { weight: 500, size: 0.0085 * k, family: SANS, color: 'rgba(46, 42, 38, 0.62)', lh: 1.55, spacing: 0.12, before: 0.35, upper: true }
        : { weight: 400, size: 0.0098 * k, family: SANS, color: INK, lh: 1.55, spacing: 0, before: 0.9, upper: false }

  // Fit: shrink until it fits the card height.
  let k = Math.min(1.8, Math.max(0.7, widthM / 0.3))
  type Laid = { text: string; x: number; y: number; st: ReturnType<typeof styleOf> }
  let laid: Laid[] = []
  for (let iter = 0; iter < 12; iter++) {
    laid = []
    let y = pad
    let prev: LabelLine['style'] | null = null
    for (const line of lines) {
      const st = styleOf(line.style, k)
      setFont(ctx, st.weight, m(st.size), st.family, st.spacing)
      const text = st.upper ? line.text.toUpperCase() : line.text
      const wrapped = wrap(ctx, text, m(innerW))
      if (prev !== null) y += st.size * (prev === line.style ? 0.2 : st.before)
      for (const w of wrapped) {
        y += st.size * (laid.length === 0 ? 0.95 * airy(lang) : st.lh)
        laid.push({ text: w, x: pad, y, st })
      }
      prev = line.style
    }
    if (y <= heightM - pad * 0.8) break
    k *= 0.92
  }
  for (const l of laid) {
    ctx.fillStyle = l.st.color
    setFont(ctx, l.st.weight, m(l.st.size), l.st.family, l.st.spacing)
    ctx.fillText(lined(l.text, lang), from(m(l.x), m(widthM)), m(l.y))
  }
  return toTexture(ctx.canvas, 'label')
}
