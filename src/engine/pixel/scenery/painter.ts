/**
 * Pixel painter for the scenery behind the tree: a small set of brushes
 * (skies, ridges, tree lines, water, ground, props) that the scenes in
 * `scenes.ts` combine. Coordinates are tree px: x from the tree's middle
 * (+ = right), y up from the horizon, so a scene looks the same around the
 * tree at any size and only shows more at the sides. Pure and seeded.
 */
import type { SkyPhase } from '../../../domain/sky'
import { hash2, mix, type GroundCover } from '../raster'

/** The horizon sits this far above the trunk's foot (tree px). */
export const HORIZON = 22

export type Sky3 = readonly [top: number, middle: number, horizon: number]

/** Default skies; a scene can bring its own. */
export const SKIES: Readonly<Record<SkyPhase, Sky3>> = {
  day: [0x5f9fd8, 0x9ccbea, 0xdcedea],
  dawn: [0x47508c, 0xb9809c, 0xf4bd8c],
  dusk: [0x2c2660, 0x8a4a78, 0xea8f60],
  night: [0x060917, 0x0f1733, 0x1f2d52],
}

export interface GroundColors {
  far: number
  mid: number
  near: number
  /** Tufts, cracks and shadows. */
  dark: number
  light: number
  /** Flowers, petals, shells … */
  accents?: readonly number[]
  kind: GroundCover['kind']
}

export interface Frame {
  width: number
  height: number
  sc: number
  cx: number
  groundY: number
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]
export const dither = (x: number, y: number) => BAYER[(y & 3) * 4 + (x & 3)] / 16

/** Darken / lighten by multiplying the channels. */
export function scaleColor(c: number, k: number): number {
  const f = (s: number) => Math.min(255, Math.round(((c >> s) & 255) * k))
  return (f(16) << 16) | (f(8) << 8) | f(0)
}

/** A scene colour in the light of the hour; `lamp` (0..1) lifts it back toward its own colour. */
export function inLight(c: number, phase: SkyPhase, lamp = 0): number {
  if (lamp > 0) return mix(inLight(c, phase), c, lamp)
  if (phase === 'dawn') return mix(scaleColor(c, 0.88), 0xe08a7a, 0.2)
  if (phase === 'dusk') return mix(scaleColor(c, 0.66), 0x8a3f6a, 0.22)
  if (phase === 'night') return mix(scaleColor(c, 0.42), 0x14204a, 0.36)
  return c
}

/** Smooth 1-D noise, about -1..1. */
export function noise1(x: number, seed: number): number {
  const at = (q: number, s: number) => {
    const i = Math.floor(q)
    const f = q - i
    const u = f * f * (3 - 2 * f)
    return (hash2(i, s, seed) * (1 - u) + hash2(i + 1, s, seed) * u) * 2 - 1
  }
  return at(x, 1) * 0.6 + at(x * 2.1, 2) * 0.27 + at(x * 4.7, 3) * 0.13
}

export type TreeShape = 'conifer' | 'round' | 'palm' | 'bamboo' | 'acacia' | 'cypress'

export class Painter {
  readonly px: Uint32Array
  readonly w: number
  readonly h: number
  readonly sc: number
  readonly cx: number
  /** Buffer row of the horizon. */
  readonly hz: number
  /** Tree px visible to each side of the middle, and above the horizon. */
  readonly side: number
  readonly top: number
  /** Lowest visible y (negative). */
  readonly bottom: number
  readonly sky: Sky3
  readonly phase: SkyPhase
  /** Light from the right (+1) or left (-1). */
  readonly ls: 1 | -1
  private readonly lamp: number
  /** What distance fades into: the horizon, cooler when the sun is low. */
  private readonly air: number

  constructor(frame: Frame, phase: SkyPhase, ls: 1 | -1, sky?: Partial<Record<SkyPhase, Sky3>>, lamp = 0) {
    this.phase = phase
    this.ls = ls
    this.lamp = lamp
    this.w = frame.width
    this.h = frame.height
    this.sc = frame.sc
    this.cx = frame.cx
    this.hz = frame.groundY - Math.round(HORIZON * frame.sc)
    this.px = new Uint32Array(this.w * this.h)
    this.side = this.cx / this.sc + 2
    this.top = this.hz / this.sc
    this.bottom = -(this.h - this.hz) / this.sc
    this.sky = sky?.[phase] ?? SKIES[phase]
    this.air = phase === 'dusk' || phase === 'dawn' ? mix(this.sky[2], this.sky[1], 0.6) : this.sky[2]
  }

  // ── Colour ──

  /** Scene colour in this light, faded `haze` (0..1) into the horizon. */
  tone(c: number, haze = 0): number {
    const lit = inLight(c, this.phase, this.lamp)
    return haze > 0 ? mix(lit, this.air, haze) : lit
  }

  /** True after dark: windows, lanterns and glowing things are on. */
  get dark(): boolean {
    return this.phase === 'night' || this.phase === 'dusk'
  }

  // ── Pixels and shapes ──

  set(bx: number, by: number, c: number): void {
    if (bx >= 0 && by >= 0 && bx < this.w && by < this.h) this.px[by * this.w + bx] = c
  }

  blend(bx: number, by: number, c: number, k: number): void {
    if (bx >= 0 && by >= 0 && bx < this.w && by < this.h) this.px[by * this.w + bx] = mix(this.px[by * this.w + bx], c, k)
  }

  X(x: number): number {
    return this.cx + Math.round(x * this.sc)
  }

  Y(y: number): number {
    return this.hz - Math.round(y * this.sc)
  }

  dot(x: number, y: number, c: number): void {
    this.set(this.X(x), this.Y(y), c)
  }

  /** Filled box standing on `y`, `wide` × `tall` tree px, from `x` rightwards. */
  box(x: number, y: number, wide: number, tall: number, c: number): void {
    const x1 = Math.max(this.X(x) + 1, this.X(x + wide))
    const y0 = Math.min(this.Y(y) - 1, this.Y(y + tall))
    for (let by = y0; by < this.Y(y); by++) for (let bx = this.X(x); bx < x1; bx++) this.set(bx, by, c)
  }

  /** Every buffer pixel inside an ellipse; `d` is 0 in the middle, 1 at the rim. */
  oval(x: number, y: number, rx: number, ry: number, ink: (bx: number, by: number, dx: number, dy: number, d: number) => void): void {
    const X = this.cx + x * this.sc
    const Y = this.hz - y * this.sc
    const RX = Math.max(0.6, rx * this.sc)
    const RY = Math.max(0.6, ry * this.sc)
    for (let by = Math.floor(Y - RY); by <= Y + RY; by++) {
      for (let bx = Math.floor(X - RX); bx <= X + RX; bx++) {
        const dx = (bx - X) / RX
        const dy = (by - Y) / RY
        const d = dx * dx + dy * dy
        if (d <= 1) ink(bx, by, dx, dy, d)
      }
    }
  }

  disc(x: number, y: number, rx: number, ry: number, c: number): void {
    this.oval(x, y, rx, ry, (bx, by) => this.set(bx, by, c))
  }

  /** A round mass with a lit upper side, a shaded lower side and dithered edges between. */
  puff(x: number, y: number, rx: number, ry: number, dark: number, mid: number, light: number): void {
    this.oval(x, y, rx, ry, (bx, by, dx, dy, d) => {
      if (d > 0.72 && hash2(bx, by, 9) < 0.4) return
      const v = -dy * 0.7 + dx * this.ls * 0.4 + (dither(bx, by) - 0.5) * 0.5
      this.set(bx, by, v > 0.38 ? light : v < -0.25 ? dark : mid)
    })
  }

  /** Straight stroke `t` tree px thick. */
  line(x0: number, y0: number, x1: number, y1: number, t: number, c: number): void {
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * this.sc * 1.5))
    const r = Math.max(0, Math.floor((t * this.sc) / 2))
    for (let i = 0; i <= n; i++) {
      const bx = this.X(x0 + ((x1 - x0) * i) / n)
      const by = this.Y(y0 + ((y1 - y0) * i) / n)
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) this.set(bx + dx, by + dy, c)
    }
  }

  /** Column by column: `ink(bx, x)` for every buffer column, x in tree px. */
  columns(ink: (bx: number, x: number) => void): void {
    for (let bx = 0; bx < this.w; bx++) ink(bx, (bx - this.cx) / this.sc)
  }

  /** Soft light around a point (screen blend, dithered). */
  glow(x: number, y: number, r: number, c: number, strength = 0.5): void {
    this.oval(x, y, r, r, (bx, by, _dx, _dy, d) => {
      const k = (1 - d) * strength
      const step = Math.floor(k * 5 + dither(bx, by)) / 5
      if (step > 0) this.blend(bx, by, c, step)
    })
  }

  // ── Sky ──

  fillSky(): void {
    const [a, b, c] = this.sky
    const bands = 18
    // The sky's colours span a fixed height, so a tall view just adds zenith.
    const span = Math.max(1, Math.min(this.hz, 215 * this.sc))
    for (let by = 0; by < this.h; by++) {
      const f = clamp01(1 - (this.hz - by) / span)
      for (let bx = 0; bx < this.w; bx++) {
        const q = clamp01(Math.floor(f * bands + dither(bx, by)) / bands)
        this.px[by * this.w + bx] = q < 0.6 ? mix(a, b, q / 0.6) : mix(b, c, (q - 0.6) / 0.4)
      }
    }
  }

  stars(density = 1): void {
    const k = this.phase === 'night' ? 1 : this.phase === 'dusk' ? 0.3 : this.phase === 'dawn' ? 0.15 : 0
    if (k === 0) return
    for (let by = 0; by < this.hz; by++) {
      for (let bx = 0; bx < this.w; bx++) {
        const n = hash2(bx - this.cx, this.hz - by, 41)
        if (n > 0.0035 * k * density * (0.35 + (1 - by / this.hz))) continue
        const m = hash2(bx - this.cx, by - this.hz, 43)
        this.blend(bx, by, m > 0.8 ? 0xffe9c0 : 0xe6ecff, 0.35 + m * 0.65)
        if (m > 0.93) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) this.blend(bx + dx, by + dy, 0xe6ecff, 0.35)
      }
    }
  }

  /** Sun by day, low sun at dawn and dusk, moon at night, on the light's side. */
  sunMoon(): void {
    const x = this.ls * Math.min(132, this.side * 0.78)
    if (this.phase === 'night') {
      const y = Math.min(150, this.top - 22)
      this.glow(x, y, 26, 0xaebcf0, 0.28)
      this.oval(x, y, 9, 9, (bx, by, dx, dy) => {
        // A crescent: a second disc bites it out.
        if ((dx + this.ls * 0.5) ** 2 + (dy + 0.25) ** 2 < 0.72) return
        this.set(bx, by, hash2(bx, by, 3) < 0.12 ? 0xcfd3df : 0xf3efdc)
      })
      return
    }
    const low = this.phase !== 'day'
    const y = low ? 26 : Math.min(158, this.top - 20)
    this.glow(x, y, low ? 48 : 30, low ? 0xffd08a : 0xfff6cf, low ? 0.55 : 0.6)
    this.disc(x, y, low ? 12 : 9, low ? 12 : 9, low ? 0xffe0a0 : 0xfff7d6)
  }

  clouds(seed: number, amount = 1, low = 70, high = 170): void {
    const body = this.phase === 'day' ? 0xffffff : this.phase === 'night' ? 0x2b3560 : this.phase === 'dawn' ? 0xf6c6b4 : 0xb56a86
    const shade = mix(body, this.sky[1], 0.45)
    const gap = 74 / Math.max(0.1, amount)
    for (let i = -Math.ceil(this.side / gap) - 1; i <= this.side / gap + 1; i++) {
      const h = (k: number) => hash2(i, k, seed)
      if (h(1) < 0.25) continue
      const x = (i + h(2) * 0.8) * gap
      const y = low + h(3) * (high - low)
      const size = 5 + h(4) * 6
      const lumps = 3 + Math.floor(h(5) * 3)
      const base = this.Y(y)
      for (let n = 0; n < lumps; n++) {
        const lx = x + (n - (lumps - 1) / 2) * size * 1.15
        const r = size * (0.65 + 0.5 * h(6 + n)) * (1 - Math.abs(n - (lumps - 1) / 2) * 0.16)
        this.oval(lx, y + r * 0.35, r * 1.35, r * 0.85, (bx, by, _dx, dy) => {
          if (by <= base) this.set(bx, by, dy > 0.25 - dither(bx, by) * 0.35 ? shade : body)
        })
      }
    }
  }

  aurora(): void {
    if (this.phase !== 'night') return
    for (const [seed, color, y0] of [[5, 0x4df0a8, 104], [9, 0x5fc7f2, 128], [13, 0xa071ec, 146]] as const) {
      this.columns((bx, x) => {
        const mid = y0 + noise1(x / 60, seed) * 26
        const len = 26 + noise1(x / 9, seed + 1) * 12
        for (let q = 0; q < len; q++) {
          const by = this.Y(mid + q)
          const k = Math.sin((q / len) * Math.PI) * 0.4 * (0.65 + 0.35 * noise1(x / 4, seed + 2))
          if (dither(bx, by) < k * 2) this.blend(bx, by, color, k)
        }
      })
    }
  }

  // ── Land ──

  /** Highest y of a ridge at `x` (tree px). */
  ridgeTop(x: number, o: { seed: number; base: number; amp: number; width: number; jag?: boolean }): number {
    const n = noise1(x / o.width, o.seed)
    return o.base + o.amp * (o.jag ? 1 - 2 * Math.abs(n) : n)
  }

  /** Hills, dunes or mountains: a noisy skyline filled down to the horizon. */
  ridge(o: { seed: number; base: number; amp: number; width: number; color: number; haze: number; jag?: boolean; snow?: number; light?: number }): void {
    const body = this.tone(o.color, o.haze)
    const lit = this.tone(mix(o.color, 0xffffff, o.light ?? 0.14), o.haze)
    const shade = this.tone(scaleColor(o.color, 0.82), o.haze)
    const snow = this.tone(0xf4f8ff, o.haze * 0.7)
    const snowShade = this.tone(0xb9cbe6, o.haze * 0.7)
    this.columns((bx, x) => {
      const top = this.ridgeTop(x, o)
      // Which way this side of the ridge faces decides whether it is lit.
      const slope = (this.ridgeTop(x + 3, o) - top) * -this.ls
      for (let by = this.Y(top); by <= this.hz; by++) {
        const y = (this.hz - by) / this.sc
        const deep = top - y
        const face = slope * (o.jag ? 0.3 : 0.2) + (dither(bx, by) - 0.5) * 0.7 + noise1((x + y * this.ls * 0.8) / 7, o.seed + 7) * (o.jag ? 0.8 : 0.25)
        const cap = o.snow !== undefined && y > o.snow + noise1(x / 5, o.seed + 9) * 9
        if (cap) this.set(bx, by, face > -0.1 ? snow : snowShade)
        else this.set(bx, by, deep < 2 && !o.jag ? lit : face > 0.4 ? lit : face < -0.45 ? shade : body)
      }
    })
  }

  /** A row of trees along `y`, from edge to edge. */
  treeline(o: { seed: number; shape: TreeShape; y?: number; gap: number; low: number; high: number; color: number; haze: number; skip?: number; trunk?: number }): void {
    const y = o.y ?? 0
    const n = Math.ceil(this.side / o.gap) + 2
    for (let i = -n; i <= n; i++) {
      const h = (k: number) => hash2(i, k, o.seed)
      if (h(1) < (o.skip ?? 0)) continue
      this.tree(o.shape, (i + (h(2) - 0.5) * 0.7) * o.gap, y, o.low + h(3) * (o.high - o.low), o.color, o.haze, o.seed + i * 13, o.trunk)
    }
  }

  tree(shape: TreeShape, x: number, y: number, tall: number, color: number, haze: number, seed: number, trunk = 0x4a3524): void {
    const mid = this.tone(color, haze)
    const dark = this.tone(scaleColor(color, 0.74), haze)
    const light = this.tone(mix(color, 0xf6ffd0, 0.2), haze)
    const wood = this.tone(trunk, haze)
    const h = (k: number) => hash2(seed, k, 77)
    switch (shape) {
      case 'conifer': {
        this.box(x - 0.8, y, 1.6, tall * 0.2, wood)
        const rows = Math.ceil(tall * 0.88 * this.sc)
        const y0 = this.Y(y + tall * 0.12)
        const tier = Math.max(3, Math.round(tall * 0.17 * this.sc))
        for (let r = 0; r < rows; r++) {
          const f = 1 - r / rows
          const half = f * tall * 0.25 * this.sc * (0.62 + 0.38 * (1 - (r % tier) / tier)) + 0.4
          const X = this.X(x)
          for (let dx = -Math.round(half); dx <= half; dx++) {
            const v = (dx / (half + 1)) * this.ls + (dither(X + dx, y0 - r) - 0.5) * 0.6
            this.set(X + dx, y0 - r, r % tier === 0 || v < -0.4 ? dark : v > 0.42 ? light : mid)
          }
        }
        break
      }
      case 'cypress':
        this.puff(x, y + tall * 0.5, tall * 0.12, tall * 0.5, dark, mid, light)
        break
      case 'round': {
        this.box(x - tall * 0.05, y, Math.max(1, tall * 0.1), tall * 0.5, wood)
        for (let k = 0; k < 4; k++) {
          const a = k * 1.9 + h(1) * 6
          const r = tall * (k === 0 ? 0.3 : 0.22)
          this.puff(x + Math.cos(a) * tall * (k === 0 ? 0 : 0.19), y + tall * 0.66 + Math.sin(a) * tall * (k === 0 ? 0 : 0.12), r, r * 0.85, dark, mid, light)
        }
        break
      }
      case 'acacia': {
        const lean = (h(1) - 0.5) * tall * 0.3
        this.line(x, y, x + lean, y + tall * 0.55, tall * 0.07, wood)
        for (const s of [-1, 0, 1]) this.line(x + lean, y + tall * 0.55, x + lean + s * tall * 0.34, y + tall * 0.82, 1, wood)
        this.puff(x + lean, y + tall * 0.88, tall * 0.6, tall * 0.11, dark, mid, light)
        this.puff(x + lean + tall * 0.12, y + tall * 0.97, tall * 0.34, tall * 0.08, dark, mid, light)
        break
      }
      case 'palm': {
        const bend = (h(1) < 0.5 ? -1 : 1) * tall * (0.12 + h(2) * 0.18)
        const at = (f: number): [number, number] => [x + bend * f * f, y + tall * f]
        for (let k = 0; k < 14; k++) {
          const [ax, ay] = at(k / 14)
          const [bx, by] = at((k + 1) / 14)
          this.line(ax, ay, bx, by, 2.4 - k * 0.07, k % 2 ? wood : this.tone(scaleColor(trunk, 1.2), haze))
        }
        const [tx, ty] = at(1)
        for (let k = 0; k < 9; k++) {
          const a = Math.PI * (k / 8) * 1.2 - Math.PI * 0.1
          const len = tall * (0.34 + 0.08 * h(k + 3))
          let px = tx
          let py = ty
          for (let q = 1; q <= 8; q++) {
            const f = q / 8
            const nx = tx + Math.cos(a) * len * f
            const ny = ty + Math.sin(a) * len * f * 0.8 - f * f * len * 0.62
            this.line(px, py, nx, ny, q < 7 ? 1.4 : 1, k % 3 === 0 ? dark : Math.cos(a) * this.ls > 0 ? light : mid)
            if (q > 2) this.line(nx, ny, nx, ny - len * 0.13, 1, k % 2 ? dark : mid)
            px = nx
            py = ny
          }
        }
        break
      }
      case 'bamboo': {
        const lean = (h(1) - 0.5) * tall * 0.07
        const wide = 1.6 + h(2) * 1.4
        const step = 9 + h(3) * 5
        for (let q = 0; q < tall; q += 1 / this.sc) {
          const X = x + lean * (q / tall)
          const node = q % step < 1
          this.box(X - wide / 2, y + q, wide, 1, node ? light : mid)
          this.dot(X - (this.ls * wide) / 2 + 0.4, y + q, dark)
        }
        for (let q = tall * 0.3; q < tall; q += step) {
          const s = h(q | 0) < 0.5 ? -1 : 1
          for (let l = 0; l < 3; l++) this.line(x + s * 2, y + q, x + s * (6 + l * 2.5), y + q + 3 - l * 3, 1, l % 2 ? mid : light)
        }
        break
      }
    }
  }

  /** Water from `top` down to `bottom` (y, tree px), mirroring the sky, with glints and a wavy near shore. */
  water(o: { top: number; bottom: number; color: number; seed: number; shore?: number }): void {
    const deep = this.tone(o.color)
    const far = mix(deep, this.sky[2], 0.5)
    const glint = mix(this.sky[2], 0xffffff, this.phase === 'day' ? 0.6 : 0.2)
    const shore = o.shore === undefined ? null : this.tone(o.shore)
    this.columns((bx, x) => {
      const edge = o.bottom + noise1(x / 26, o.seed) * 3
      const last = this.Y(edge)
      for (let by = this.Y(o.top); by <= last; by++) {
        const f = clamp01((by - this.Y(o.top)) / Math.max(1, last - this.Y(o.top)))
        const wave = hash2(Math.floor((x + by * 5.3) / (3 + f * 7)), by, o.seed + 1)
        this.set(bx, by, wave < 0.1 ? glint : wave > 0.86 ? scaleColor(deep, 0.86) : dither(bx, by) > f ? far : deep)
      }
      if (shore !== null) this.set(bx, last, shore)
    })
  }

  mist(y: number, thick: number, k: number): void {
    const c = this.sky[2]
    this.columns((bx, x) => {
      const mid = y + noise1(x / 45, 91) * 5
      for (let q = -thick; q <= thick; q += 1 / this.sc) {
        const by = this.Y(mid + q)
        const s = (1 - Math.abs(q) / thick) * k
        this.blend(bx, by, c, Math.floor(s * 5 + dither(bx, by)) / 5)
      }
    })
  }

  /** The ground the tree stands on: from the horizon to the lower edge, with texture that grows toward the viewer. */
  ground(g: GroundColors, seed: number): void {
    const far = this.tone(g.far, 0.22)
    const mid = this.tone(g.mid)
    const near = this.tone(g.near)
    const dark = this.tone(g.dark)
    const light = this.tone(g.light)
    const depth = Math.max(1, this.h - this.hz)
    this.columns((bx, x) => {
      const rise = Math.round((noise1(x / 38, seed) + 1) * 1.2 * this.sc)
      for (let by = this.hz - rise; by < this.h; by++) {
        const f = clamp01((by - this.hz) / depth)
        const patch = noise1(x / (10 + f * 26) + by * 0.13, seed + 3 + Math.floor(by / (2 + f * 3)))
        const q = f + (dither(bx, by) - 0.5) * 0.3 + patch * 0.12
        let c = q < 0.3 ? far : q < 0.72 ? mid : near
        if (patch > 0.42 && dither(bx, by) < 0.5) c = light
        else if (patch < -0.46 && dither(bx, by) < 0.5) c = dark
        this.set(bx, by, c)
      }
    })
    // Tufts, ripples or stones, larger and rarer toward the front.
    const seen = this.side
    for (let row = 0; row < 9; row++) {
      const f = (row + 0.5) / 9
      const y = this.bottom * f * 0.98
      const gap = 5 + f * 13
      for (let i = -Math.ceil(seen / gap); i <= seen / gap; i++) {
        const h = (k: number) => hash2(i, row * 17 + k, seed + 11)
        if (h(1) < (g.kind === 'drift' ? 0.7 : 0.46)) continue
        const x = (i + h(2)) * gap
        const yy = y + (h(3) - 0.5) * 4
        const s = 0.6 + f * 1.9
        if (g.accents && h(4) < 0.3) {
          const a = this.tone(g.accents[Math.floor(h(5) * g.accents.length)])
          if (g.kind === 'grass') this.line(x, yy, x, yy + s, 1, dark)
          this.dot(x, yy + s, a)
          if (f > 0.45) this.dot(x + 1 / this.sc, yy + s, a)
        } else if (g.kind === 'grass') {
          for (let b = -1; b <= 1; b++) this.line(x + b * 0.4, yy, x + b * s * 0.95 + (h(6) - 0.5) * s, yy + s * (b === 0 ? 1.9 : 1.4), 1, b === 0 ? light : dark)
        } else if (g.kind === 'drift') {
          const half = 3 + f * 9
          for (let q = -half; q <= half; q += 1 / this.sc) this.dot(x + q, yy + Math.cos((q / half) * 1.5) * s, light)
          for (let q = -half * 0.8; q <= half * 0.9; q += 1 / this.sc) this.dot(x + q, yy + Math.cos((q / half) * 1.5) * s - 1 / this.sc, dark)
        } else {
          this.puff(x, yy, s * 1.5, s, dark, light, light)
        }
      }
    }
  }

  // ── Props ──

  /** A boulder standing on `y`. */
  rock(x: number, y: number, r: number, color: number, haze = 0): void {
    const base = this.Y(y)
    const c = this.tone(color, haze)
    const dark = this.tone(scaleColor(color, 0.7), haze)
    const light = this.tone(mix(color, 0xffffff, 0.22), haze)
    this.oval(x, y + r * 0.2, r, r * 0.8, (bx, by, dx, dy) => {
      if (by >= base) return
      const v = -dy * 0.8 + dx * this.ls * 0.6 + (dither(bx, by) - 0.5) * 0.35
      this.set(bx, by, v > 0.55 ? light : v < 0 ? dark : c)
    })
  }

  /** An upright block shaded like stone or timber: lit edge, dark edge. */
  post(x: number, y: number, wide: number, tall: number, color: number, haze = 0): void {
    this.box(x - wide / 2, y, wide, tall, this.tone(color, haze))
    const e = Math.max(1, wide * 0.28)
    const lit = this.tone(mix(color, 0xffffff, 0.22), haze)
    const dark = this.tone(scaleColor(color, 0.7), haze)
    this.box(x - wide / 2, y, e, tall, this.ls > 0 ? dark : lit)
    this.box(x + wide / 2 - e, y, e, tall, this.ls > 0 ? lit : dark)
  }
}
