/**
 * Pixel rasterizer: draws a posed tree into an RGBA pixel buffer. One
 * function for every view (live, Grove, time-lapse, pictures): only the
 * buffer size differs. Branches are pixel strokes with a 1 px dark outline
 * and a lighter sunny side; leaf clumps are noisy pixel masses shaded in four
 * tones with an ordered dither and one outline around the whole leaf mass.
 * Pure: writes only into the given buffers.
 */
import type { PixelSkeleton } from './skeleton'
import type { PixelPose } from './pose'
import type { PixelRecipe } from './recipes'
import type { PixelFruit } from './fruits'
import { landingY, popScale, type FruitMotion, type TreeParticle } from './motion'

export interface PixelBuffer {
  width: number
  height: number
  /** ABGR words (ImageData byte order on little-endian machines). */
  data: Uint32Array
  /** Scratch: leaf shade per pixel (0 = none, 1..4, 5 = accent). */
  leaf: Uint8Array
  /** Scratch: which clump drew each leaf pixel (for contours between clumps). */
  owner: Uint16Array
}

export interface RasterOptions {
  /** Light comes from the right (+1) or left (-1). */
  lightSign: 1 | -1
  /** Segments with birth in [from, to) glow (fresh growth after an infusion). */
  glow?: { from: number; to: number; strength: number }
  /** Time (s), for leaf flutter. */
  t: number
  /** Wind strength, for leaf flutter. */
  wind: number
  /** Buffer px per tree px (default height / 200). The live view uses 1 for crisp pixels. */
  treeScale?: number
  /** Fruits to hang (drawn in front of the leaves). */
  fruits?: readonly PixelFruit[]
  /** Swing and pop-in per fruit, in the same order (absent = at rest). */
  fruitMotion?: readonly FruitMotion[]
  /** Loose leaves and sparks. */
  particles?: readonly TreeParticle[]
  /** Taskwood view: ghost bark, dim leaves, full fruits. */
  taskwood?: boolean
  /** Gentle wilt 0..1: leaves shift toward olive. */
  wilt?: number
  /** What grows or drifts over the trunk's foot (default: grass). */
  cover?: GroundCover
}

/** Ground colours (0xRRGGBB) and texture around the trunk's foot. */
export interface GroundCover {
  kind: 'grass' | 'drift' | 'stone'
  dark: number
  mid: number
  light: number
}

export const DEFAULT_COVER: GroundCover = { kind: 'grass', dark: 0x2f5a2a, mid: 0x4a7f38, light: 0x79ab4e }

/** Ground in front of the trunk's foot (tree px), from there to the lower edge. */
export const GROUND_DEPTH = 30

/** Ground line and centre for a buffer (shared by the raster and hit tests). */
export function treeFrame(buf: { width: number; height: number }, treeScale?: number): { sc: number; cx: number; groundY: number } {
  const sc = treeScale ?? buf.height / REFERENCE_HEIGHT
  return { sc, cx: Math.floor(buf.width / 2), groundY: buf.height - Math.max(4, Math.round(GROUND_DEPTH * sc)) }
}

/** Where a fruit hangs in tree space: just below its branch end, swung by `swing` (rad). */
export function fruitPoint(pose: { x1: Float32Array; y1: Float32Array }, fruit: Pick<PixelFruit, 'seg' | 'size'>, swing = 0): { x: number; y: number } {
  const drop = fruit.size + 0.8
  return { x: pose.x1[fruit.seg] + Math.sin(swing) * drop, y: pose.y1[fruit.seg] - Math.cos(swing) * drop }
}

const WILT_COLOR = 0x9c8a4a

export function mix(a: number, b: number, k: number): number {
  const ch = (s: number) => Math.round(((a >> s) & 255) * (1 - k) + ((b >> s) & 255) * k)
  return (ch(16) << 16) | (ch(8) << 8) | ch(0)
}

/** 4×4 Bayer matrix (0..15) for ordered dithering. */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]

/** Reference height the generator's px refer to. */
export const REFERENCE_HEIGHT = 200

export function createBuffer(width: number, height: number): PixelBuffer {
  const w = Math.max(16, Math.round(width))
  const h = Math.max(16, Math.round(height))
  return { width: w, height: h, data: new Uint32Array(w * h), leaf: new Uint8Array(w * h), owner: new Uint16Array(w * h) }
}

/** 0xRRGGBB → ABGR word (opaque). */
export function abgr(rgb: number, alpha = 255): number {
  return ((alpha & 255) << 24 | (rgb & 0xff) << 16 | (rgb & 0xff00) | (rgb >> 16 & 0xff)) >>> 0
}

export function hash2(x: number, y: number, s: number): number {
  let h = Math.imul(x * 374761393 + y * 668265263 + s * 2246822519, 3266489917) >>> 0
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

function lighten(rgb: number, k: number): number {
  const r = rgb >> 16 & 255
  const g = rgb >> 8 & 255
  const b = rgb & 255
  const f = (c: number) => Math.min(255, Math.round(c + (255 - c) * k))
  return f(r) << 16 | f(g) << 8 | f(b)
}

interface Foot {
  /** Trunk radius at the ground and half-width of the flared foot (buffer px). */
  r: number
  half: number
  /** Height over which the trunk widens into its foot. */
  rise: number
  /** Trunk centre (px from the middle) per row above the ground. */
  centre: number[]
  /** Surface roots: side, reach, depth toward the viewer, thickness, wiggle. */
  roots: { side: number; reach: number; depth: number; thick: number; wave: number }[]
}

/**
 * How the trunk meets the ground: it widens into buttresses, and a few roots
 * run out over the surface before they sink. Everything follows the trunk's
 * radius, so the foot grows with the tree.
 */
function trunkFoot(skel: PixelSkeleton, pose: PixelPose, recipe: PixelRecipe, sc: number): Foot {
  const flare = recipe.rootFlare ?? 0.3
  const r = pose.n > 0 && pose.grown[0] > 0 ? pose.radius[0] * sc : 0
  const old = Math.max(0, Math.min(1, (pose.n > 0 ? pose.radius[0] - 0.8 : 0) / 2.5))
  const half = r * (1 + (0.8 + flare * 0.5) * old)
  const rise = r * (2.2 + flare * 0.9) * old
  const centre: number[] = [0]
  for (let i = 0; i < pose.n && centre.length <= rise + 1; i++) {
    if (skel.segments[i].depth !== 0 || pose.grown[i] === 0) continue
    while (centre.length <= rise + 1 && centre.length <= pose.y1[i] * sc) {
      const k = (centre.length / sc - pose.y0[i]) / Math.max(0.01, pose.y1[i] - pose.y0[i])
      centre.push((pose.x0[i] + (pose.x1[i] - pose.x0[i]) * k) * sc)
    }
  }
  const roots: Foot['roots'] = []
  const count = old > 0 ? 5 : 0
  for (let n = 0; n < count; n++) {
    const h = (k: number) => hash2(n, k, (skel.seed & 0xffff) + 31)
    const side = n % 2 === 0 ? -1 : 1
    roots.push({
      side: n === 4 ? (h(1) - 0.5) * 0.9 : side,
      reach: r * (2.1 + h(2) * 1.4 + flare * 0.5) * old,
      depth: n < 2 ? r * 0.12 * h(3) : r * (0.35 + 0.4 * h(3)) * old,
      thick: r * (0.26 + 0.12 * h(4)) * old,
      wave: (h(5) - 0.5) * 2,
    })
  }
  return { r, half, rise, centre, roots }
}

type Put = (x: number, y: number, word: number) => void

/** The flared foot and its surface roots: pass 0 outlines, pass 1 fills. */
function drawFoot(foot: Foot, pass: number, put: Put, x0: number, groundY: number, ls: number, bark: { outline: number; dark: number; base: number; light: number }): void {
  if (foot.half <= foot.r || foot.r <= 0) return
  const grow = pass === 0 ? 1 : 0
  for (const root of foot.roots) {
    const steps = Math.max(2, Math.ceil(root.reach * 2))
    for (let k = 0; k <= steps; k++) {
      const f = k / steps
      const x = x0 + root.side * (foot.r * 0.45 + root.reach * f)
      // Leaves the trunk a little up, humps over the ground, then sinks in.
      const y = groundY + root.depth * Math.sqrt(f) + root.wave * Math.sin(f * 5) * root.thick * 0.5 - root.thick * (1 - f) * 1.3
      const t = root.thick * (1 - f * 0.85) + grow
      const ti = Math.ceil(t)
      for (let dy = -ti; dy <= ti; dy++) {
        for (let dx = -ti; dx <= ti; dx++) {
          if (dx * dx + dy * dy > t * t + 0.25) continue
          const py = Math.round(y) + dy
          // The far half of a sinking root is already under the ground.
          if (py > groundY + root.depth + 1 - f * root.thick) continue
          put(Math.round(x) + dx, py, pass === 0 ? bark.outline : dy < -t * 0.25 ? bark.light : dy > t * 0.35 ? bark.dark : bark.base)
        }
      }
    }
  }
  // Buttresses: the trunk's own width at the top of the rise, wide at the ground.
  for (let h = 0; h <= foot.rise; h++) {
    const k = 1 - h / Math.max(1, foot.rise)
    const w = foot.r + (foot.half - foot.r) * k * k
    const mid = x0 + (foot.centre[Math.min(h, foot.centre.length - 1)] ?? 0)
    for (let x = Math.round(mid - w - grow); x <= Math.round(mid + w + grow); x++) {
      const d = (x - mid) / w
      // The foot's lower edge is round: its middle reaches toward the viewer.
      const lift = h === 0 ? Math.round(foot.r * 0.3 * Math.sqrt(Math.max(0, 1 - d * d))) : 0
      for (let y = groundY - h; y <= groundY - h + lift; y++) {
        if (pass === 0) {
          put(x, y, bark.outline)
          continue
        }
        const groove = foot.r >= 2.5 && Math.abs(d) < 0.85 && hash2(Math.round(d * 4.5), 3, 5) < 0.42 && k > 0.12
        put(x, y, groove ? bark.dark : d * ls > 0.35 ? bark.light : d * ls < -0.45 ? bark.dark : bark.base)
      }
    }
  }
}

/** Grass, a drift or stones over the foot, so bark and ground interlock. */
function drawCover(foot: Foot, cover: GroundCover, put: Put, cx: number, groundY: number, sc: number, opts: RasterOptions): void {
  if (foot.r <= 0) return
  const dark = abgr(cover.dark)
  const mid = abgr(cover.mid)
  const light = abgr(cover.light)
  let far = foot.half
  for (const r of foot.roots) far = Math.max(far, foot.r * 0.45 + r.reach)
  const span = Math.ceil(far + 5 * sc)
  const front = foot.r * 0.3
  for (let dx = -span; dx <= span; dx++) {
    const n = hash2(dx, 1, 71)
    const m = hash2(dx, 2, 71)
    const e = Math.abs(dx) / span
    // The rim of the foot, seen from slightly above.
    const rim = Math.round(groundY + front * Math.sqrt(Math.max(0, 1 - (dx / Math.max(1, foot.half)) ** 2))) + 1
    if (cover.kind === 'grass') {
      if (n > 0.92 - e * 0.35) continue
      const tall = Math.round((1 + m * m * 5 * (1 - e * 0.5)) * Math.max(0.6, sc) * Math.min(1, 0.7 + foot.r / 8))
      const lean = Math.round(Math.sin(opts.t * 2.2 + dx * 0.35) * opts.wind * 0.6 + (n - 0.5))
      for (let k = 0; k <= tall; k++) put(cx + dx + (k === tall && tall > 2 ? lean : 0), rim - k, k === 0 ? dark : k < tall * 0.6 ? mid : light)
    } else if (cover.kind === 'drift') {
      const hump = Math.round((1.2 + 1.6 * Math.sin(dx * 0.33 + 1) + m) * sc * (1 - e * e))
      for (let k = 0; k <= hump; k++) put(cx + dx, rim - k, k === hump ? light : mid)
    } else if (n < 0.3) {
      const w = m > 0.6 ? 2 : 1
      for (let k = 0; k < w; k++) {
        put(cx + dx + k, rim, dark)
        put(cx + dx + k, rim - 1, k === 0 ? light : mid)
        if (w > 1) put(cx + dx, rim - 2, light)
      }
    }
  }
}

/**
 * Draw `pose` into `buf`. The trunk's foot sits at the bottom centre, a
 * little above the lower edge: it flares into roots that sink into the ground,
 * and grass (or snow, sand, stones) grows over it. The ground itself belongs
 * to the scenery (`scenery/`); everything here is drawn on transparency.
 */
export function rasterTree(buf: PixelBuffer, skel: PixelSkeleton, pose: PixelPose, recipe: PixelRecipe, opts: RasterOptions): void {
  const { width: W, height: H, data, leaf, owner } = buf
  data.fill(0)
  leaf.fill(0)
  owner.fill(0)
  const { sc, cx, groundY } = treeFrame(buf, opts.treeScale)
  const barkAlpha = opts.taskwood ? 46 : 255
  const leafAlpha = opts.taskwood ? 96 : 255
  const wiltK = Math.max(0, Math.min(1, opts.wilt ?? 0)) * 0.35
  const toX = (x: number) => cx + x * sc
  const toY = (y: number) => groundY - y * sc
  const ls = opts.lightSign

  const put = (x: number, y: number, word: number) => {
    if (x < 0 || y < 0 || x >= W || y >= H) return
    data[y * W + x] = word
  }

  const cover = opts.cover ?? DEFAULT_COVER
  const foot = trunkFoot(skel, pose, recipe, sc)

  // Shade under the crown, lying on the ground: what the tree stands in.
  let reach = foot.half + 2
  for (const c of skel.clumps) if (pose.clumpOpen[c.id] > 0) reach = Math.max(reach, Math.abs(pose.x1[c.seg]) * sc * 0.8)
  const shadeH = Math.max(2, Math.min(9 * sc, reach * 0.16))
  const shadeX = cx - ls * reach * 0.12
  for (let y = Math.floor(-shadeH * 0.8); y <= shadeH; y++) {
    for (let x = Math.floor(shadeX - reach); x <= shadeX + reach; x++) {
      const d = ((x - shadeX) / reach) ** 2 + (y / shadeH) ** 2
      const Y = groundY + 1 + y
      if (d < 1 - (BAYER[(Y & 3) * 4 + (x & 3)] / 16) * 0.55) put(x, Y, d < 0.3 ? 0x70000000 : 0x48000000)
    }
  }

  // A planted seed before anything has grown (0 points).
  if (pose.n > 0 && pose.grown[0] === 0) {
    const sr = Math.max(2, 3 * sc)
    for (let dy = -Math.ceil(sr); dy <= 1; dy++) {
      for (let dx = -Math.ceil(sr) - 1; dx <= Math.ceil(sr) + 1; dx++) {
        const e = (dx * dx) / ((sr + 1) * (sr + 1)) + (dy * dy) / (sr * sr * 0.55)
        if (e > 1) continue
        put(cx + dx, groundY - 1 + dy, e > 0.6 ? abgr(recipe.bark.outline) : dx * ls > 0 && dy < 0 ? abgr(recipe.bark.light) : abgr(recipe.bark.base))
      }
    }
  }

  // Leaves: shade mask first, colours after the branches. None below the ground.
  const leafFloor = groundY
  // Later leaves cover earlier ones. Drawing the front ones first and skipping
  // taken pixels gives the same picture for a fraction of the work; hanging
  // strands compare shades, so curtains keep the plain order.
  const frontFirst = recipe.clump !== 'curtain'
  const sparkle = recipe.sparkle
  const shapeNoise = (x: number, y: number, id: number) => hash2(x, y, id + 101)
  const stampLeaf = (ccx: number, ccy: number, rad: number, id: number, shape: 'puff' | 'needle' | 'curtain', variation: number, lean: number) => {
    if (rad < 0.6) return
    const puffs = shape === 'curtain' ? 2 : 3 + Math.floor(variation * 3)
    const flat = shape === 'needle' ? 0.42 : shape === 'curtain' ? 0.7 : 0.82
    const ix = Math.round(ccx)
    const iy = Math.round(ccy)
    for (let q = 0; q < puffs; q++) {
      const p = frontFirst ? puffs - 1 - q : q
      const pa = variation * 6.283 + p * 2.399
      const pr = rad * (p === 0 ? 0.0 : 0.45)
      const pcx = ccx + Math.cos(pa) * pr * (shape === 'needle' ? 1.4 : 1)
      const pcy = ccy + Math.sin(pa) * pr * flat * 0.8
      const prad = rad * (p === 0 ? 0.85 : 0.62)
      const rx = prad * (shape === 'needle' ? 1.35 : 1)
      const ry = prad * flat
      const ex = Math.ceil(rx) + 1
      const ey = Math.ceil(ry) + 1
      for (let dy = -ey; dy <= ey; dy++) {
        for (let dx = -ex; dx <= ex; dx++) {
          const x = Math.round(pcx) + dx
          const y = Math.round(pcy) + dy
          if (x < 0 || y < 0 || x >= W || y > leafFloor) continue
          const idx = y * W + x
          if (frontFirst && leaf[idx] !== 0) continue
          const nx = (x - pcx) / rx
          const ny = (y - pcy) / ry
          const d = nx * nx + ny * ny
          // Ragged pixel edge; the pattern moves with the clump. A few stray
          // single leaves sit just outside it.
          const noise = shapeNoise(x - ix, y - iy, id)
          const edge = 0.78 + 0.32 * noise
          if (d > edge && !(d < edge + 0.45 && noise > 0.93)) continue
          // Shade: light from above and the light side, dithered to 4 tones.
          const lx = (x - ccx) / Math.max(1, rad)
          const ly = (y - ccy) / Math.max(1, rad)
          let v = 0.55 - ly * 0.45 + lx * ls * 0.25 - d * 0.18
          v += (BAYER[(y & 3) * 4 + (x & 3)] / 16 - 0.5) * 0.28
          let shade = v > 0.78 ? 4 : v > 0.52 ? 3 : v > 0.28 ? 2 : 1
          if (sparkle && shade >= 2 && d < 0.75 && hash2(x - ix, y - iy, id + 977) < sparkle.density) shade = 5
          // Later clumps sit in front: they take the pixel and its ownership.
          leaf[idx] = shade
          owner[idx] = (id % 65535) + 1
        }
      }
    }
    if (shape === 'curtain') {
      // Hanging strands below the clump, swaying with the wind.
      const strands = 3 + Math.floor(variation * 3)
      for (let s = 0; s < strands; s++) {
        const sx0 = ccx + (s - (strands - 1) / 2) * Math.max(1, rad * 0.55)
        const strandLen = rad * (2.2 + hash2(s, id, 3) * 1.6)
        for (let k = 0; k < strandLen; k++) {
          const sway = lean * (k / Math.max(1, strandLen)) * rad * 0.9
          const x = Math.round(sx0 + sway)
          const y = Math.round(ccy + k)
          // Strands stop just above the grass, each at its own length.
          if (x < 0 || y < 0 || x >= W || y > leafFloor - 2 - 5 * sc * hash2(s, id, 17)) continue
          const shade = k < strandLen * 0.35 ? 3 : k < strandLen * 0.75 ? 2 : 1
          const idx = y * W + x
          if (leaf[idx] === 0 || shade > leaf[idx]) {
            leaf[idx] = shade
            owner[idx] = (id % 65535) + 1
          }
        }
      }
    }
  }

  const flutterT = opts.t
  const stampTips = () => {
    // Growing tips carry a small leaf tuft (seedling and sapling read leafy).
    for (let q = 0; q < pose.n; q++) {
      const i = frontFirst ? pose.n - 1 - q : q
      if (!pose.growingTip[i]) continue
      stampLeaf(toX(pose.x1[i]), toY(pose.y1[i]), recipe.clumpSize * 0.55 * sc, 5000 + i, recipe.clump === 'curtain' ? 'puff' : recipe.clump, 0.3, 0)
    }
  }
  if (frontFirst) stampTips()
  for (let q = 0; q < skel.clumps.length; q++) {
    const c = skel.clumps[frontFirst ? skel.clumps.length - 1 - q : q]
    const open = pose.clumpOpen[c.id]
    if (open <= 0) continue
    const i = c.seg
    const fl = opts.wind * 0.6 * Math.sin(flutterT * 5.3 + c.id * 1.9)
    stampLeaf(toX(pose.x1[i]) + fl * sc, toY(pose.y1[i]), c.size * sc * (0.35 + 0.65 * open), c.id, recipe.clump, c.shape, opts.wind * 0.6 + fl * 0.3)
  }
  if (!frontFirst) stampTips()

  // Branches: pass 0 outlines, pass 1 fills, so joints merge cleanly.
  const outline = abgr(recipe.bark.outline, barkAlpha)
  const dark = abgr(recipe.bark.dark, barkAlpha)
  const base = abgr(recipe.bark.base, barkAlpha)
  const light = abgr(recipe.bark.light, barkAlpha)
  const glowWord = abgr(lighten(recipe.bark.light, 0.55))
  // Most twigs end up behind leaves: skip those that are covered completely.
  const hidden = new Uint8Array(pose.n)
  for (let i = 0; i < pose.n; i++) {
    if (pose.grown[i] === 0) continue
    const m = pose.radius[i] * sc + 2
    const x0 = Math.floor(toX(Math.min(pose.x0[i], pose.x1[i])) - m)
    const x1 = Math.ceil(toX(Math.max(pose.x0[i], pose.x1[i])) + m)
    const y0 = Math.floor(toY(Math.max(pose.y0[i], pose.y1[i])) - m)
    const y1 = Math.ceil(toY(Math.min(pose.y0[i], pose.y1[i])) + m)
    if (x0 < 0 || y0 < 0 || x1 >= W || y1 >= H) continue
    let covered = true
    for (let y = y0; y <= y1 && covered; y++) for (let x = x0; x <= x1; x++) if (leaf[y * W + x] === 0) { covered = false; break }
    if (covered) hidden[i] = 1
  }
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < pose.n; i++) {
      if (pose.grown[i] === 0 || hidden[i]) continue
      const r = pose.radius[i] * sc
      // The trunk ends in its foot, never as a round stub below the ground.
      const floorY = skel.segments[i].depth === 0 ? groundY : groundY + 1
      const ax = toX(pose.x0[i])
      const ay = toY(pose.y0[i])
      const bx = toX(pose.x1[i])
      const by = toY(pose.y1[i])
      const len = Math.hypot(bx - ax, by - ay)
      const steps = Math.max(1, Math.ceil(len * 2))
      const rr = pass === 0 ? r + 1 : r
      const glowing = pass === 1 && opts.glow && opts.glow.strength > 0 && skel.segments[i].birth >= opts.glow.from && skel.segments[i].birth < opts.glow.to
      // Perpendicular pointing to the light side (screen space).
      const nx = len > 0 ? -(by - ay) / len : 1
      const ny = len > 0 ? (bx - ax) / len : 0
      const sideSign = nx * ls >= 0 ? 1 : -1
      for (let k = 0; k <= steps; k++) {
        const px = ax + ((bx - ax) * k) / steps
        const py = ay + ((by - ay) * k) / steps
        const ri = Math.ceil(rr)
        for (let dy = -ri; dy <= ri; dy++) {
          for (let dx = -ri; dx <= ri; dx++) {
            const x = Math.round(px) + dx
            const y = Math.round(py) + dy
            const ox = x - px
            const oy = y - py
            if (y > floorY || ox * ox + oy * oy > rr * rr + 0.25) continue
            if (pass === 0) {
              put(x, y, outline)
              continue
            }
            let word = base
            if (r >= 1.2) {
              const d = ((ox * nx + oy * ny) * sideSign) / r
              word = d > 0.35 ? light : d < -0.45 ? dark : base
              // Bark texture: short dark streaks along thick wood.
              if (r >= 2.2 && word === base && hash2(Math.round(d * 4), Math.floor((x * -ny + y * nx) / 3), i) < 0.16) word = dark
            }
            if (glowing && hash2(x, y, 7) < opts.glow!.strength) word = glowWord
            put(x, y, word)
          }
        }
      }
    }
    drawFoot(foot, pass, put, toX(0), groundY, ls, { outline, dark, base, light })
  }
  drawCover(foot, cover, put, cx, groundY, sc, opts)

  const leafOutline = abgr(mix(recipe.leaf.outline, WILT_COLOR, wiltK), leafAlpha)
  const shades = [...recipe.leaf.shades.map((c) => mix(c, WILT_COLOR, wiltK)), sparkle ? sparkle.color : recipe.leaf.shades[3]].map((c) => abgr(c, leafAlpha))
  // Only where there can be leaves: the crown's box, not the whole wide view.
  let left = W
  let right = -1
  let above = H
  let below = -1
  const room = (recipe.clumpSize * (recipe.clump === 'curtain' ? 5 : 2) + 6) * sc + 3
  for (let i = 0; i < pose.n; i++) {
    if (pose.grown[i] === 0) continue
    const x = toX(pose.x1[i])
    const y = toY(pose.y1[i])
    left = Math.min(left, x - room)
    right = Math.max(right, x + room)
    above = Math.min(above, y - room)
    below = Math.max(below, y + room)
  }
  left = Math.max(0, Math.floor(left))
  right = Math.min(W - 1, Math.ceil(right))
  above = Math.max(0, Math.floor(above))
  below = Math.min(H - 1, Math.ceil(below))
  for (let y = above; y <= below; y++) {
    for (let x = left; x <= right; x++) {
      const idx = y * W + x
      const s = leaf[idx]
      if (s > 0) {
        // Contour inside the crown: the pixel just behind a clump's lower or
        // side edge belongs to another clump → draw it in the darkest shade.
        const o = owner[idx]
        const behind =
          (y > 0 && leaf[idx - W] > 0 && owner[idx - W] !== o && owner[idx - W] > o) ||
          (x > 0 && leaf[idx - 1] > 0 && owner[idx - 1] !== o && owner[idx - 1] > o) ||
          (x < W - 1 && leaf[idx + 1] > 0 && owner[idx + 1] !== o && owner[idx + 1] > o)
        data[idx] = behind && s !== 5 ? shades[0] : shades[s - 1]
        continue
      }
      // Outline: an empty pixel touching leaves (4-neighbourhood).
      if ((x > 0 && leaf[idx - 1]) || (x < W - 1 && leaf[idx + 1]) || (y > 0 && leaf[idx - W]) || (y < H - 1 && leaf[idx + W])) {
        data[idx] = leafOutline
      }
    }
  }

  // Fruits, in front of everything: a round pixel fruit with an outline and
  // a highlight on the light side; the hardest ones get a faint halo.
  const fruits = opts.fruits ?? []
  for (let n = 0; n < fruits.length; n++) {
    const f = fruits[n]
    const motion = opts.fruitMotion?.[n]
    const pop = motion ? popScale(motion.age) : 1
    if (pop <= 0) continue
    if (f.seg < 0 || f.seg >= pose.n || pose.grown[f.seg] === 0) continue
    const fp = fruitPoint(pose, f, motion?.swing)
    const fx = toX(fp.x)
    const fy = toY(fp.y)
    const r = Math.max(1, f.size * sc * pop)
    const ri = Math.ceil(r) + 2
    const body = abgr(f.color)
    const rim = abgr(mix(f.color, 0x000000, 0.55))
    const shine = abgr(lighten(f.color, 0.6))
    const halo = abgr(lighten(f.color, 0.3), 90)
    for (let dy = -ri; dy <= ri; dy++) {
      for (let dx = -ri; dx <= ri; dx++) {
        const x = Math.round(fx) + dx
        const y = Math.round(fy) + dy
        const d2 = (x - fx) ** 2 + (y - fy) ** 2
        if (d2 <= r * r) put(x, y, body)
        else if (d2 <= (r + 1) * (r + 1)) put(x, y, rim)
        else if (f.difficulty >= 9 && d2 <= (r + 2) * (r + 2) && (x + y) % 2 === 0) put(x, y, halo)
      }
    }
    put(Math.round(fx + ls * r * 0.4), Math.round(fy - r * 0.45), shine)
    // Short stem up to the branch.
    put(Math.round(fx), Math.round(fy - r - 1), outline)
  }

  // Loose leaves (two pixels that turn as they flutter) and sparks.
  for (const p of opts.particles ?? []) {
    const x = Math.round(toX(p.x))
    const y = Math.round(toY(p.y))
    const word = abgr(p.kind === 'leaf' ? mix(p.color, WILT_COLOR, wiltK) : p.color, p.kind === 'leaf' ? leafAlpha : 255)
    put(x, y, word)
    if (p.kind === 'leaf' && sc >= 0.8) {
      const turn = p.y <= landingY(p) ? 1 : Math.sin(opts.t * 3.1 + p.phase)
      if (turn > 0.3) put(x + 1, y, word)
      else if (turn < -0.3) put(x, y - 1, word)
      else put(x + 1, y - 1, word)
    }
  }
}
