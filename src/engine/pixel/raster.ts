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
import { popScale, SOIL_HALF, type FruitMotion, type TreeParticle } from './motion'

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
  /** Tree px per buffer px (default height / 200). The live view uses 1 for crisp pixels. */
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
}

/** Ground line and centre for a buffer (shared by the raster and hit tests). */
export function treeFrame(buf: { width: number; height: number }, treeScale?: number): { sc: number; cx: number; groundY: number } {
  const sc = treeScale ?? buf.height / REFERENCE_HEIGHT
  return { sc, cx: Math.floor(buf.width / 2), groundY: buf.height - Math.max(4, Math.round(10 * sc)) }
}

/** Where a fruit hangs in tree space: just below its branch end, swung by `swing` (rad). */
export function fruitPoint(pose: { x1: Float32Array; y1: Float32Array }, fruit: Pick<PixelFruit, 'seg' | 'size'>, swing = 0): { x: number; y: number } {
  const drop = fruit.size + 0.8
  return { x: pose.x1[fruit.seg] + Math.sin(swing) * drop, y: pose.y1[fruit.seg] - Math.cos(swing) * drop }
}

const WILT_COLOR = 0x9c8a4a

function mix(a: number, b: number, k: number): number {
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

function hash2(x: number, y: number, s: number): number {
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

/**
 * Draw `pose` into `buf`. The root sits at the bottom centre on a ground
 * line; tree px are scaled by height / 200.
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

  // Ground: a short soil band under the trunk.
  const soil = abgr(0x2a1d12)
  const soilTop = abgr(0x3b2a1a)
  const half = Math.round(SOIL_HALF * sc)
  for (let x = cx - half; x <= cx + half; x++) {
    put(x, groundY, soilTop)
    put(x, groundY + 1, soil)
    if (Math.abs(x - cx) < half - 3) put(x, groundY + 2, soil)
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

  // Branches: pass 0 outlines, pass 1 fills, so joints merge cleanly.
  const outline = abgr(recipe.bark.outline, barkAlpha)
  const dark = abgr(recipe.bark.dark, barkAlpha)
  const base = abgr(recipe.bark.base, barkAlpha)
  const light = abgr(recipe.bark.light, barkAlpha)
  const glowWord = abgr(lighten(recipe.bark.light, 0.55))
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < pose.n; i++) {
      if (pose.grown[i] === 0) continue
      const r = pose.radius[i] * sc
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
            if (ox * ox + oy * oy > rr * rr + 0.25) continue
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
  }

  // Leaves: shade mask first, outline and colour after.
  const sparkle = recipe.sparkle
  const shapeNoise = (x: number, y: number, id: number) => hash2(x, y, id + 101)
  const stampLeaf = (ccx: number, ccy: number, rad: number, id: number, shape: 'puff' | 'needle' | 'curtain', variation: number, lean: number) => {
    if (rad < 0.6) return
    const puffs = shape === 'curtain' ? 2 : 3 + Math.floor(variation * 3)
    const flat = shape === 'needle' ? 0.42 : shape === 'curtain' ? 0.7 : 0.82
    const ix = Math.round(ccx)
    const iy = Math.round(ccy)
    for (let p = 0; p < puffs; p++) {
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
          if (x < 0 || y < 0 || x >= W || y >= H) continue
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
          const idx = y * W + x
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
          if (x < 0 || y < 0 || x >= W || y >= H) continue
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
  for (const c of skel.clumps) {
    const open = pose.clumpOpen[c.id]
    if (open <= 0) continue
    const i = c.seg
    const fl = opts.wind * 0.6 * Math.sin(flutterT * 5.3 + c.id * 1.9)
    stampLeaf(toX(pose.x1[i]) + fl * sc, toY(pose.y1[i]), c.size * sc * (0.35 + 0.65 * open), c.id, recipe.clump, c.shape, opts.wind * 0.6 + fl * 0.3)
  }
  // Growing tips carry a small leaf tuft (seedling and sapling read leafy).
  for (let i = 0; i < pose.n; i++) {
    if (!pose.growingTip[i]) continue
    stampLeaf(toX(pose.x1[i]), toY(pose.y1[i]), recipe.clumpSize * 0.55 * sc, 5000 + i, recipe.clump === 'curtain' ? 'puff' : recipe.clump, 0.3, 0)
  }

  const leafOutline = abgr(mix(recipe.leaf.outline, WILT_COLOR, wiltK), leafAlpha)
  const shades = [...recipe.leaf.shades.map((c) => mix(c, WILT_COLOR, wiltK)), sparkle ? sparkle.color : recipe.leaf.shades[3]].map((c) => abgr(c, leafAlpha))
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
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
      const turn = p.y <= 0 ? 1 : Math.sin(opts.t * 3.1 + p.phase)
      if (turn > 0.3) put(x + 1, y, word)
      else if (turn < -0.3) put(x, y - 1, word)
      else put(x + 1, y - 1, word)
    }
  }
}
