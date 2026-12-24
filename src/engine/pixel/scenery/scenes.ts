/**
 * The backgrounds a tree can stand in. A scene is data plus a short recipe
 * of brush strokes, back to front. Unlock rules and display names live in
 * `domain/scene-unlocks.ts`; a test keeps the two lists in step.
 */
import type { SkyPhase } from '../../../domain/sky'
import { hash2, mix } from '../raster'
import { noise1, scaleColor, type GroundColors, type Painter, type Sky3 } from './painter'

export interface Scene {
  id: string
  ground: GroundColors
  sky?: Partial<Record<SkyPhase, Sky3>>
  /** Places without a day (caves, space): always drawn in this light. */
  always?: SkyPhase
  /** 0..1: how much the scene lights itself (glowing plants, crystals, bare sun). */
  lamp?: number
  paint: (p: Painter, ground: () => void) => void
}

export const DEFAULT_SCENE = 'meadow'

const GRASS: GroundColors = { far: 0x8fb766, mid: 0x6da04c, near: 0x588a40, dark: 0x3f6d33, light: 0x93c25e, kind: 'grass' }

function mushroom(p: Painter, x: number, y: number, tall: number, cap: number, spots: number): void {
  const wide = tall * 0.42
  p.post(x, y, tall * 0.17, tall * 0.72, 0xd9cdb8)
  p.glow(x, y + tall * 0.55, wide * 1.3, cap, 0.32)
  const base = p.Y(y + tall * 0.62)
  // The cap: a dome with a bright rim and glowing spots.
  p.oval(x, y + tall * 0.62, wide, tall * 0.4, (bx, by, dx, dy) => {
    if (by > base) return
    p.set(bx, by, by === base ? mix(cap, 0xffffff, 0.45) : dx * p.ls - dy > 0.75 ? mix(cap, 0xffffff, 0.22) : dx * p.ls < -0.45 ? scaleColor(cap, 0.66) : cap)
  })
  for (let k = 0; k < 5; k++) {
    const a = (k - 2) * 0.36
    p.disc(x + a * wide, y + tall * (0.76 + 0.12 * hash2(k, tall | 0, 5)) - Math.abs(a) * tall * 0.12, tall * 0.045, tall * 0.035, spots)
  }
}

function crystal(p: Painter, x: number, y: number, tall: number, lean: number, color: number): void {
  const rows = Math.ceil(tall * p.sc)
  for (let r = 0; r < rows; r++) {
    const f = r / rows
    const half = tall * 0.13 * (f < 0.72 ? 0.8 + f * 0.3 : (1 - f) * 3.6)
    const mid = p.X(x + lean * f * tall)
    const n = Math.round(half * p.sc)
    for (let d = -n; d <= n; d++) p.set(mid + d, p.Y(y) - r, d * p.ls > n * 0.35 ? mix(color, 0xffffff, 0.5) : d * p.ls < -n * 0.2 ? scaleColor(color, 0.55) : color)
  }
  p.glow(x + lean * tall * 0.5, y + tall * 0.5, tall * 0.75, color, 0.25)
}

function isle(p: Painter, x: number, y: number, wide: number, haze: number, seed: number): void {
  const rock = 0x8a7762
  for (let bx = p.X(x - wide); bx <= p.X(x + wide); bx++) {
    const dx = (bx - p.X(x)) / (wide * p.sc)
    const deep = wide * 0.95 * (1 - Math.abs(dx)) ** 0.8 * (0.8 + 0.35 * noise1(dx * 5, seed))
    for (let q = 0; q < deep; q += 1 / p.sc) p.set(bx, p.Y(y - q), p.tone(noise1(dx * 9, seed + Math.floor(q / 4)) * p.ls * 0.5 + dx * p.ls > 0.1 ? mix(rock, 0xffffff, 0.12) : scaleColor(rock, 0.78), haze))
    const crest = 1.5 + noise1(dx * 4, seed + 2)
    for (let q = -2.5; q < crest; q += 1 / p.sc) p.set(bx, p.Y(y + q), p.tone(q > crest - 1.2 ? 0xa6d271 : 0x6da04c, haze))
  }
  p.tree('round', x - wide * 0.3, y + 1, wide * 0.75, 0x5f9a48, haze, seed)
  p.tree('conifer', x + wide * 0.35, y + 1, wide * 0.6, 0x3f7d50, haze, seed + 1)
}

function cactus(p: Painter, x: number, y: number, tall: number): void {
  const c = 0x5b8a4a
  p.post(x, y, 4, tall, c)
  p.post(x - 6, y + tall * 0.42, 3, tall * 0.34, c)
  p.box(x - 6, y + tall * 0.42, 5, 3, p.tone(scaleColor(c, 0.85)))
  p.post(x + 6, y + tall * 0.3, 3, tall * 0.42, c)
  p.box(x + 2, y + tall * 0.3, 5, 3, p.tone(scaleColor(c, 0.85)))
}

function column(p: Painter, x: number, y: number, tall: number, broken: boolean): void {
  const stone = 0xcfc6b2
  p.post(x, y, 12, 3, stone)
  p.post(x, y + 3, 8, tall, stone)
  for (const f of [-2, 0.4]) p.box(x + f, y + 4, 1, tall - 2, p.tone(0x9c9482))
  if (!broken) {
    p.post(x, y + tall + 3, 11, 2, stone)
    p.post(x, y + tall + 5, 13, 2, stone)
  } else for (let k = 0; k < 3; k++) p.box(x - 4 + k * 3, y + tall + 3, 2, 1 + hash2(k, tall | 0, 3) * 4, p.tone(stone))
  // Ivy.
  for (let k = 0; k < tall; k += 2) p.dot(x + Math.sin(k * 0.45) * 3.4, y + k + 3, p.tone(k % 4 ? 0x5d8a45 : 0x7fae58))
}

export const SCENES: readonly Scene[] = [
  {
    id: 'meadow',
    ground: { ...GRASS, accents: [0xffffff, 0xffe066, 0xf5a3c7] },
    paint(p, ground) {
      p.sunMoon()
      p.clouds(11)
      p.ridge({ seed: 3, base: 34, amp: 16, width: 80, color: 0x86b38a, haze: 0.45 })
      p.ridge({ seed: 5, base: 17, amp: 9, width: 58, color: 0x7cae62, haze: 0.22 })
      p.treeline({ seed: 8, shape: 'round', y: 3, gap: 30, low: 14, high: 27, color: 0x5b9150, haze: 0.2, skip: 0.3 })
      ground()
      // A low fence between the tree and the hills.
      for (let x = -Math.ceil(p.side / 16) * 16; x < p.side; x += 16) p.post(x + 6, -4, 2, 9, 0xa9845a)
      for (const y of [-0.5, 2.5]) p.box(-p.side, y, p.side * 2, 1, p.tone(0x8f6d48))
    },
  },
  {
    id: 'lakeside',
    ground: { ...GRASS, accents: [0xffffff, 0xb9a6ff] },
    paint(p, ground) {
      p.sunMoon()
      p.clouds(23, 0.8, 95, 175)
      p.ridge({ seed: 14, base: 34, amp: 24, width: 62, color: 0x7a90ac, haze: 0.42, jag: true, snow: 44 })
      p.ridge({ seed: 15, base: 9, amp: 5, width: 60, color: 0x5f8f6a, haze: 0.28 })
      p.treeline({ seed: 16, shape: 'conifer', y: 0, gap: 7, low: 9, high: 19, color: 0x3f7355, haze: 0.22 })
      ground()
      p.water({ top: 0, bottom: -14, color: 0x3f86b8, seed: 17, shore: 0xc9bb8c })
      for (let i = -Math.ceil(p.side / 9); i <= p.side / 9; i++) {
        if (hash2(i, 1, 19) < 0.45) continue
        const x = i * 9 + hash2(i, 2, 19) * 8
        const tall = 7 + hash2(i, 3, 19) * 6
        p.line(x, -16, x + 1, -16 + tall, 1, p.tone(0x5f8a3e))
        p.box(x + 0.3, -16 + tall, 1.6, 3.5, p.tone(0x7a5230))
      }
    },
  },
  {
    id: 'autumn',
    ground: { far: 0xc79a55, mid: 0xa8793e, near: 0x8d6233, dark: 0x6d4826, light: 0xd8a24e, accents: [0xe2622b, 0xf2b13c, 0xc23f2a], kind: 'grass' },
    paint(p, ground) {
      p.sunMoon()
      p.clouds(31, 0.7)
      p.ridge({ seed: 32, base: 26, amp: 12, width: 70, color: 0xb98a63, haze: 0.45 })
      p.treeline({ seed: 33, shape: 'round', y: 6, gap: 11, low: 16, high: 26, color: 0xd99a45, haze: 0.4 })
      p.treeline({ seed: 34, shape: 'round', y: 1, gap: 17, low: 20, high: 34, color: 0xc7602c, haze: 0.24 })
      p.treeline({ seed: 35, shape: 'round', y: -1, gap: 37, low: 24, high: 38, color: 0xe0a035, haze: 0.14, skip: 0.3 })
      ground()
    },
  },
  {
    id: 'misty_pines',
    sky: { day: [0x8fb0bd, 0xb9cfd2, 0xe2ebe6] },
    ground: { far: 0x7f9a78, mid: 0x5d7f5a, near: 0x4a6b4c, dark: 0x35523d, light: 0x88a874, accents: [0xc4583c, 0xe9e2cf], kind: 'grass' },
    paint(p, ground) {
      p.sunMoon()
      p.treeline({ seed: 41, shape: 'conifer', y: 8, gap: 13, low: 52, high: 86, color: 0x5d8580, haze: 0.72 })
      p.mist(22, 16, 0.75)
      p.treeline({ seed: 42, shape: 'conifer', y: 3, gap: 18, low: 42, high: 70, color: 0x47766a, haze: 0.48 })
      p.mist(12, 12, 0.7)
      p.treeline({ seed: 43, shape: 'conifer', y: -2, gap: 27, low: 30, high: 56, color: 0x33604f, haze: 0.22, skip: 0.2 })
      p.mist(3, 7, 0.6)
      ground()
      p.rock(-84, -14, 9, 0x7f8a86)
      p.rock(-73, -16, 5, 0x7f8a86)
      p.rock(104, -12, 7, 0x7f8a86)
    },
  },
  {
    id: 'beach',
    sky: { day: [0x3f9ee0, 0x86d0f0, 0xdff4ee] },
    ground: { far: 0xf0dcaa, mid: 0xe6cb8f, near: 0xd9b877, dark: 0xc29f62, light: 0xf8ebc6, accents: [0xf28f7a, 0xffffff, 0xe8b7c9], kind: 'drift' },
    paint(p, ground) {
      p.sunMoon()
      p.clouds(51, 0.8, 80, 165)
      p.oval(-120, 14, 42, 13, (bx, by, dx, dy) => {
        if (by < p.Y(13)) p.set(bx, by, p.tone(dy + dx * p.ls * -0.4 < -0.35 ? 0x86b98a : 0x5f9a74, 0.35))
      })
      ground()
      p.water({ top: 14, bottom: -8, color: 0x2f9dbb, seed: 52, shore: 0xffffff })
      // A sail far out.
      const boat = Math.min(96, p.side * 0.7)
      p.box(boat - 5, 11, 10, 2, p.tone(0x7a4a34))
      for (let q = 0; q < 14; q += 1 / p.sc) p.box(boat - 4 + q * 0.25, 13 + q, 7 - q * 0.45, 1, p.tone(0xfffaf0))
      for (const [x, y, t] of [[-92, -13, 66], [-108, -10, 52], [116, -12, 60], [-190, -11, 58], [196, -13, 70]]) p.tree('palm', x, y, t, 0x4f9a50, 0.05, x * 7 + 400, 0x9a7650)
    },
  },
  {
    id: 'alpine',
    ground: { ...GRASS, far: 0x9abf78, accents: [0x7f8ef0, 0xffffff, 0xffd75e] },
    paint(p, ground) {
      p.sunMoon()
      p.clouds(61, 0.7, 110, 180)
      p.ridge({ seed: 62, base: 62, amp: 48, width: 74, color: 0x8092b4, haze: 0.42, jag: true, snow: 58 })
      p.ridge({ seed: 66, base: 30, amp: 26, width: 50, color: 0x66799a, haze: 0.26, jag: true, snow: 46 })
      p.ridge({ seed: 64, base: 10, amp: 7, width: 46, color: 0x6c9a62, haze: 0.18 })
      p.treeline({ seed: 65, shape: 'conifer', y: 1, gap: 12, low: 11, high: 22, color: 0x3d7050, haze: 0.14, skip: 0.3 })
      ground()
      p.rock(88, -13, 8, 0x9aa3ae)
      p.rock(-96, -10, 6, 0x9aa3ae)
    },
  },
  {
    id: 'snowfield',
    sky: { day: [0x86aed0, 0xbcd4e6, 0xeef4f6], night: [0x050a1c, 0x0c1c3a, 0x1d3a5a] },
    ground: { far: 0xe6eef6, mid: 0xdbe7f3, near: 0xc9d9ea, dark: 0xa9c0da, light: 0xffffff, kind: 'drift' },
    paint(p, ground) {
      p.sunMoon()
      p.aurora()
      p.ridge({ seed: 72, base: 40, amp: 30, width: 70, color: 0x8ea4c0, haze: 0.4, jag: true, snow: 26 })
      p.ridge({ seed: 73, base: 11, amp: 7, width: 55, color: 0xd5e3f0, haze: 0.2 })
      p.treeline({ seed: 74, shape: 'conifer', y: 1, gap: 15, low: 15, high: 30, color: 0x55807c, haze: 0.18, skip: 0.25 })
      ground()
      // A cabin with a light on.
      const x = -Math.min(100, p.side * 0.76)
      p.box(x - 13, -9, 26, 14, p.tone(0x7a5236))
      for (let k = 0; k < 14; k += 3) p.box(x - 13, -9 + k, 26, 1, p.tone(0x5e3d28))
      for (let q = 0; q < 12; q += 1 / p.sc) p.box(x - 16 + q * 1.2, 5 + q, 32 - q * 2.4, 1, p.tone(q > 9.5 ? 0xffffff : 0xe8f0f8))
      p.box(x + 5, 10, 4, 9, p.tone(0x8a7a72))
      p.box(x - 8, -4, 6, 6, 0xffcf70)
      p.box(x + 3, -9, 6, 10, p.tone(0x4a3020))
      if (p.dark) p.glow(x - 5, -1, 20, 0xffc060, 0.4)
      for (let k = 0; k < 7; k++) p.disc(x + 7 + k * 1.6 * -p.ls, 22 + k * 5, 2 + k * 0.5, 1.6 + k * 0.4, p.tone(0xe6ebf0, 0.35 + k * 0.08))
    },
  },
  {
    id: 'bamboo',
    sky: { day: [0x9fc9a0, 0xc6dfae, 0xecf3cf] },
    ground: { far: 0xa7b872, mid: 0x86a058, near: 0x6f8a48, dark: 0x536e38, light: 0xc0cd84, accents: [0xe6e0a8, 0xd8c98a], kind: 'grass' },
    paint(p, ground) {
      p.sunMoon()
      p.treeline({ seed: 81, shape: 'bamboo', y: 2, gap: 7, low: 150, high: 240, color: 0x8fb878, haze: 0.62 })
      p.treeline({ seed: 82, shape: 'bamboo', y: 0, gap: 13, low: 150, high: 240, color: 0x76a75c, haze: 0.38 })
      p.mist(8, 12, 0.6)
      ground()
      for (const s of [-1, 1]) for (let k = 0; k < 7; k++) p.tree('bamboo', s * (92 + k * 19 + hash2(k, s, 83) * 9), -5 - hash2(k, s, 84) * 10, 200 + k * 8, 0x5f9a4a, 0.05, 830 + k * s)
      p.rock(-70, -12, 5, 0x8b9486)
      p.rock(78, -15, 7, 0x8b9486)
    },
  },
  {
    id: 'desert',
    sky: { day: [0x4f9cd6, 0xa4d3e6, 0xf8e6c0] },
    ground: { far: 0xeac68a, mid: 0xdcae6c, near: 0xca9758, dark: 0xad7a45, light: 0xf5dba4, accents: [0xb58a5c, 0xf0e0c0], kind: 'drift' },
    paint(p, ground) {
      p.sunMoon()
      // Mesas.
      for (const [x, w, t] of [[-150, 44, 40], [-62, 26, 30], [84, 36, 46], [182, 40, 36]]) {
        for (let q = 0; q < t; q += 1 / p.sc) {
          const half = w * (q > t * 0.45 ? 0.62 : 1 - q / t) + noise1(q / 4, x + 500) * 2
          p.box(x - half, q, half * 2, 1, p.tone(Math.floor(q / 5) % 2 ? 0xc4744a : 0xb5623e, 0.34))
          p.box(p.ls > 0 ? x - half : x + half * 0.5, q, half * 0.5, 1, p.tone(0x99513a, 0.34))
        }
      }
      p.ridge({ seed: 92, base: 13, amp: 9, width: 70, color: 0xe6b878, haze: 0.2 })
      p.ridge({ seed: 93, base: 5, amp: 6, width: 90, color: 0xdca765, haze: 0.08 })
      ground()
      for (const [x, y, t] of [[-88, -12, 30], [72, -5, 20], [122, -15, 34], [-170, -9, 26], [210, -10, 28]]) cactus(p, x, y, t)
      p.rock(-66, -14, 5, 0xb07a52)
    },
  },
  {
    id: 'torii',
    sky: { day: [0x7fb4dc, 0xbcdcea, 0xfbe6e6] },
    ground: { ...GRASS, accents: [0xf7b7cf, 0xffd9e6, 0xf08fb2] },
    paint(p, ground) {
      p.sunMoon()
      p.clouds(101, 0.7, 100, 170)
      // The lone snow-capped cone.
      const px = -p.ls * 40
      p.columns((bx, x) => {
        const d = Math.abs(x - px)
        const top = Math.min(88, 122 * Math.exp(-d / 62) - 8) + noise1(x / 6, 102)
        for (let y = 0; y < top; y += 1 / p.sc) {
          const snow = y > 60 + noise1(x / 4, 103) * 12
          const lit = (x - px) * p.ls > noise1(y / 9, 104) * 8
          p.set(bx, p.Y(y), p.tone(snow ? (lit ? 0xffffff : 0xcfdcf0) : lit ? 0x8ba4c8 : 0x7690b6, 0.38))
        }
      })
      p.treeline({ seed: 105, shape: 'round', y: 1, gap: 15, low: 14, high: 25, color: 0xf0a3bf, haze: 0.2, trunk: 0x6a4a48 })
      ground()
      const x = -Math.min(88, p.side * 0.72)
      const red = 0xd0452f
      for (const s of [-1, 1]) {
        p.post(x + s * 15, -12, 5, 40, red)
        p.post(x + s * 15, -13, 7, 4, 0x3a3436)
      }
      p.box(x - 21, 18, 42, 3, p.tone(scaleColor(red, 0.85)))
      p.box(x - 1.5, 21, 3, 6, p.tone(red))
      p.box(x - 23, 27, 46, 4, p.tone(red))
      p.box(x - 26, 31, 52, 3, p.tone(0x3a3436))
      for (const s of [-1, 1]) p.box(x + (s < 0 ? -28 : 23), 33, 5, 2, p.tone(0x3a3436))
      // Stone lantern.
      const l = Math.min(84, p.side * 0.7)
      p.post(l, -14, 8, 2, 0x9a9a94)
      p.post(l, -12, 4, 8, 0x9a9a94)
      p.post(l, -4, 9, 7, 0xa8a8a0)
      p.box(l - 2, -3, 4, 4, p.dark ? 0xffd27a : p.tone(0x5a5a58))
      p.post(l, 3, 13, 2, 0x8c8c86)
      p.post(l, 5, 6, 2, 0x8c8c86)
      if (p.dark) p.glow(l, -1, 16, 0xffc060, 0.45)
    },
  },
  {
    id: 'city',
    ground: { ...GRASS, far: 0x86ac6a, accents: [0xffffff, 0xf2c14e] },
    paint(p, ground) {
      p.sunMoon()
      p.clouds(111, 0.7, 120, 180)
      for (const [seed, gap, low, high, color, haze] of [[112, 15, 40, 104, 0x7f93b0, 0.55], [113, 21, 22, 72, 0x5f7291, 0.28]] as const) {
        const n = Math.ceil(p.side / gap) + 1
        for (let i = -n; i <= n; i++) {
          const h = (k: number) => hash2(i, k, seed)
          const wide = gap * (0.7 + h(1) * 0.45)
          const tall = low + h(2) * h(3) * (high - low) * 1.6
          const x = i * gap
          const c = mix(color, [0xb08a78, 0x8aa0b8, 0x9a90b0][Math.floor(h(4) * 3)], 0.4)
          p.box(x, 0, wide, tall, p.tone(c, haze))
          p.box(p.ls > 0 ? x : x + wide * 0.78, 0, wide * 0.22, tall, p.tone(scaleColor(c, 0.8), haze))
          if (h(5) > 0.6) p.box(x + wide * 0.45, tall, 1, 7 + h(6) * 8, p.tone(scaleColor(c, 0.7), haze))
          for (let wy = 4; wy < tall - 3; wy += 5) {
            for (let wx = 2; wx < wide - 2; wx += 4) {
              const lit = hash2(i * 31 + wx, wy, seed + 5) < (p.phase === 'night' ? 0.5 : 0.28)
              p.box(x + wx, wy, 1.8, 2.2, p.dark && lit ? mix(0xffd77e, p.sky[2], haze * 0.5) : p.tone(mix(c, 0xdcefff, p.dark ? 0 : 0.32), haze))
            }
          }
        }
      }
      p.treeline({ seed: 114, shape: 'round', y: 0, gap: 14, low: 9, high: 16, color: 0x4f8a50, haze: 0.12 })
      ground()
      for (let x = -Math.ceil(p.side / 88) * 88 + 44 + 40; x < p.side; x += 88) {
        p.post(x, -12, 2, 32, 0x3f4650)
        p.box(x - 3, 20, 6, 1, p.tone(0x3f4650))
        p.box(x - 2, 16, 4, 4, p.dark ? 0xffe2a0 : p.tone(0xdde4e8))
        if (p.dark) p.glow(x, 18, 18, 0xffcf80, 0.45)
      }
    },
  },
  {
    id: 'savanna',
    sky: { day: [0x6fb0d8, 0xc3dccb, 0xf8e2a6], dusk: [0x4a2358, 0xc4503e, 0xffb04e] },
    ground: { far: 0xdcc078, mid: 0xc7a458, near: 0xb08c45, dark: 0x8a6a35, light: 0xecd592, kind: 'grass' },
    paint(p, ground) {
      p.sunMoon()
      p.ridge({ seed: 122, base: 15, amp: 9, width: 95, color: 0xb59a72, haze: 0.5 })
      p.ridge({ seed: 123, base: 5, amp: 4, width: 70, color: 0xcbb066, haze: 0.22 })
      p.treeline({ seed: 124, shape: 'acacia', y: 1, gap: 54, low: 15, high: 26, color: 0x7f8f48, haze: 0.28, skip: 0.2 })
      ground()
      p.tree('acacia', -Math.min(118, p.side * 0.86), -7, 48, 0x758a3f, 0.06, 125)
      p.tree('acacia', 168, -8, 54, 0x758a3f, 0.06, 127)
      // Termite mounds.
      p.rock(84, -10, 5, 0xb07a4c)
      p.rock(87, -8, 7, 0xb07a4c)
    },
  },
  {
    id: 'ruins',
    ground: { ...GRASS, mid: 0x7a9a58, near: 0x64854a, accents: [0xcfc6b2, 0xffffff, 0xcfc6b2] },
    paint(p, ground) {
      p.sunMoon()
      p.clouds(131, 0.9)
      p.ridge({ seed: 132, base: 24, amp: 14, width: 64, color: 0x8aa87c, haze: 0.42 })
      p.treeline({ seed: 133, shape: 'cypress', y: 3, gap: 23, low: 18, high: 32, color: 0x4f7a55, haze: 0.28, skip: 0.35 })
      // A temple front on the hill.
      for (let k = 0; k < 6; k++) p.box(68 + k * 7, 8, 3, 18, p.tone(0xd8d0bd, 0.36))
      p.box(64, 5, 44, 3, p.tone(0xc4bba6, 0.36))
      p.box(64, 26, 44, 3, p.tone(0xd8d0bd, 0.36))
      for (let q = 0; q < 9; q += 1 / p.sc) p.box(64 + q * 2.4, 29 + q, 44 - q * 4.8, 1, p.tone(0xc9c0ab, 0.36))
      ground()
      column(p, -100, -9, 44, false)
      column(p, -74, -12, 25, true)
      column(p, 92, -13, 34, true)
      column(p, 150, -8, 46, false)
      column(p, -168, -11, 38, true)
      // A fallen drum.
      p.disc(66, -13, 5, 5, p.tone(0xb9b09c))
      p.disc(66, -13, 2.5, 2.5, p.tone(0x9c9482))
    },
  },
  {
    id: 'mushrooms',
    always: 'night',
    lamp: 0.3,
    sky: { night: [0x0d0b22, 0x1b1a45, 0x2c3f6b] },
    ground: { far: 0x5fa08a, mid: 0x4f8f7c, near: 0x427a70, dark: 0x2f5f60, light: 0x86d0a8, accents: [0x9ff5ff, 0xffb0f0, 0xfff0a0], kind: 'grass' },
    paint(p, ground) {
      p.stars(0.6)
      p.treeline({ seed: 141, shape: 'round', y: 0, gap: 24, low: 80, high: 130, color: 0x50688a, haze: 0.62 })
      for (const [x, t, c] of [[-150, 74, 0x8a4f9a], [-58, 50, 0x3f7f9a], [70, 62, 0x7a4a94], [176, 80, 0x3f7f9a]]) mushroom(p, x, 0, t, mix(c, p.sky[2], 0.45), mix(0xcfe8ff, p.sky[2], 0.4))
      p.mist(4, 10, 0.45)
      ground()
      for (const [x, y, t, c] of [[-98, -8, 58, 0xc23f6e], [-74, -14, 22, 0xe07a3f], [94, -10, 46, 0x3fa0c4], [76, -16, 16, 0xc23f6e], [124, -13, 26, 0xa65ad0], [-186, -9, 64, 0x3fa0c4], [212, -9, 58, 0xc23f6e]]) mushroom(p, x, y, t, c, 0xfff2c8)
      for (let k = 0; k < 40; k++) {
        const x = (hash2(k, 1, 145) - 0.5) * 2 * p.side
        const y = -18 + hash2(k, 2, 145) * 110
        p.glow(x, y, 2.6, 0xbff8d8, 0.5)
        p.dot(x, y, 0xeafff0)
      }
    },
  },
  {
    id: 'volcano',
    sky: { day: [0x6d6f86, 0xa88f8c, 0xe8b48c], dusk: [0x2a1a38, 0x7a3040, 0xf0703a], night: [0x0c0812, 0x2a1220, 0x6a2a24], dawn: [0x3a3456, 0x96586a, 0xf09a6a] },
    ground: { far: 0x6b5a58, mid: 0x54484a, near: 0x453b40, dark: 0x2e282e, light: 0x7d6a64, accents: [0xff7a2e, 0xffb14a], kind: 'stone' },
    paint(p, ground) {
      p.stars(0.5)
      p.sunMoon()
      const vx = p.ls * -52
      const cone = (x: number) => Math.min(92, 128 * Math.exp(-Math.abs(x - vx) / 58) - 10) + noise1(x / 7, 151) * 3
      p.glow(vx, 96, 58, 0xff7a30, p.dark ? 0.6 : 0.4)
      for (let k = 0; k < 15; k++) p.puff(vx + k * 5 * p.ls + noise1(k, 152) * 8, 98 + k * 7, 7 + k * 1.5, 5 + k, p.tone(0x4a4248, 0.12), p.tone(0x625860, 0.15), p.tone(0x8a7a78, 0.15))
      p.columns((bx, x) => {
        const top = cone(x)
        for (let y = 0; y < top; y += 1 / p.sc) p.set(bx, p.Y(y), p.tone((x - vx) * p.ls + noise1(y / 6, 153) * 14 > 4 ? 0x7a6262 : 0x5a4a50, 0.24))
      })
      for (const [s, seed] of [[-0.24, 1], [0.05, 2], [0.42, 3]]) {
        for (let q = 0; q < 92; q += 0.5) {
          const x = vx + s * q + noise1(q / 11, 154 + seed) * 6
          const y = 92 - q
          if (y > cone(x)) continue
          p.box(x, y, 1 + q / 50, 1, q % 9 < 3 ? 0xffd070 : 0xff6a28)
        }
      }
      p.ridge({ seed: 155, base: 7, amp: 7, width: 26, color: 0x4f4448, haze: 0.1, jag: true })
      ground()
      // Lava showing through cracks, clear of the tree's foot.
      for (const x0 of [-150, -78, 72, 138]) {
        for (let q = 0; q < 34; q += 0.5) {
          const x = x0 + q
          const y = -10 - noise1(x / 9, 156) * 7 - (q / 34) * 6
          p.box(x, y, 1, 2, 0xff5a20)
          p.dot(x, y + 1, 0xffc860)
        }
        p.glow(x0 + 17, -12, 20, 0xff6a28, 0.25)
      }
      p.rock(-100, -11, 9, 0x5a4e52)
      p.rock(108, -12, 7, 0x5a4e52)
    },
  },
  {
    id: 'sky_isles',
    sky: { day: [0x4a92dc, 0x8cc8f0, 0xe8f6fb] },
    ground: { ...GRASS, far: 0x9ccc78, accents: [0xffffff, 0xffd75e, 0xa8b8ff] },
    paint(p, ground) {
      p.sunMoon()
      p.clouds(161, 1.2, 60, 180)
      isle(p, -112, 118, 26, 0.32, 162)
      isle(p, 98, 74, 20, 0.36, 163)
      isle(p, -62, 58, 12, 0.5, 164)
      isle(p, 172, 132, 30, 0.3, 165)
      isle(p, -192, 70, 24, 0.36, 166)
      // Water falling off the nearest isle.
      for (let q = 0; q < 70; q += 1 / p.sc) p.box(-104 + noise1(q / 9, 167), 117 - q, 2.4 - q * 0.02, 1, mix(p.tone(0xe6f6ff), p.sky[1], q / 76))
      // A sea of clouds below the edge of the island.
      for (let row = 0; row < 3; row++) {
        const c = mix(p.tone(0xffffff), p.sky[1], 0.35 - row * 0.15)
        for (let i = -Math.ceil(p.side / 13) - 1; i <= p.side / 13 + 1; i++) p.puff(i * 13 + row * 5, 12 - row * 6, 11 + hash2(i, row, 168) * 5, 6 + hash2(i, row, 169) * 4, mix(c, p.sky[1], 0.5), c, c)
      }
      ground()
    },
  },
  {
    id: 'crystal_cave',
    always: 'night',
    lamp: 0.3,
    sky: { night: [0x120e20, 0x221a3a, 0x3a2f5e] },
    ground: { far: 0x8a7ab0, mid: 0x6f6296, near: 0x5c5080, dark: 0x40386a, light: 0xa89ad0, accents: [0x7ff0ff, 0xe09aff], kind: 'stone' },
    paint(p, ground) {
      for (const [seed, base, color] of [[171, 74, 0x2a2246], [172, 40, 0x33294f]]) p.ridge({ seed, base, amp: 34, width: 34, color: scaleColor(color, 2), haze: 0.15, jag: true })
      // Stalactites from the roof.
      p.columns((bx, x) => {
        const n = Math.max(0, noise1(x / 8, 173))
        const len = 16 + noise1(x / 40, 174) * 10 + n * n * 90
        for (let by = 0; by < len * p.sc; by++) p.set(bx, by, noise1(x / 3, 175) * p.ls > 0.1 ? 0x2e2548 : 0x1c1630)
      })
      for (const [x, t, l, c] of [[-60, 44, -0.15, 0x5a6ad0], [64, 52, 0.12, 0x9a5ac8], [150, 60, 0.1, 0x4aa8c8], [-150, 56, 0.08, 0x9a5ac8]]) crystal(p, x, 0, t, l, mix(c, p.sky[2], 0.45))
      ground()
      for (const [x, y, t, l, c] of [[-98, -8, 46, -0.25, 0x58d8f0], [-88, -10, 30, 0.2, 0x7ab8ff], [-106, -11, 22, -0.5, 0x58d8f0], [92, -9, 40, 0.22, 0xd070f0], [82, -12, 24, -0.25, 0xf08ad8], [102, -13, 18, 0.5, 0xd070f0], [190, -9, 44, 0.1, 0x58d8f0], [-200, -10, 40, 0.15, 0xd070f0]]) crystal(p, x, y, t, l, c)
      for (let k = 0; k < 26; k++) p.dot((hash2(k, 1, 176) - 0.5) * 2 * p.side, hash2(k, 2, 176) * 130, 0xcff4ff)
    },
  },
  {
    id: 'moon',
    always: 'night',
    lamp: 0.55,
    sky: { night: [0x020308, 0x05070f, 0x0b0f1e] },
    ground: { far: 0xe0e0e8, mid: 0xc8c8d4, near: 0xb0b0c0, dark: 0x808094, light: 0xffffff, kind: 'stone' },
    paint(p, ground) {
      p.stars(2.6)
      // A band of distant stars.
      p.columns((bx, x) => {
        for (let q = -16; q < 16; q++) {
          const y = 104 + x * 0.32 + q
          if (hash2(bx, q, 181) < 0.13 * (1 - Math.abs(q) / 16)) p.blend(bx, p.Y(y), 0x9aa8e8, 0.45)
        }
      })
      // Home, half in shadow.
      const ex = -p.ls * Math.min(104, p.side * 0.72)
      p.glow(ex, 128, 34, 0x5f9ae8, 0.4)
      p.oval(ex, 128, 21, 21, (bx, by, dx, dy) => {
        const n = noise1(dx * 2.4 + 5, 182 + Math.floor((dy + 1) * 5)) + noise1(dy * 3, 183) * 0.5
        const c = Math.abs(dy) > 0.86 ? 0xf4f8ff : n > 0.18 ? 0x5fa860 : hash2(Math.floor(dx * 5), Math.floor(dy * 9), 184) < 0.2 ? 0xe8f2ff : 0x2f78c8
        const lit = dx * p.ls * 0.9 - dy * 0.4
        p.set(bx, by, lit > -0.15 ? c : lit > -0.4 && (bx + by) % 2 === 0 ? c : scaleColor(c, 0.22))
      })
      p.ridge({ seed: 185, base: 14, amp: 12, width: 48, color: 0xa8a8b8, haze: 0.2, jag: true })
      ground()
      for (const [x, y, r] of [[-86, -9, 13], [80, -14, 16], [44, -4, 7], [-150, -14, 18], [168, -7, 14], [-52, -24, 12]]) {
        p.oval(x, y, r, r * 0.3, (bx, by, dx, dy, d) => p.set(bx, by, d > 0.7 ? p.tone(dy < 0 ? 0x8a8a9c : 0xffffff) : p.tone(dx * p.ls < 0.1 ? 0x8e8ea0 : 0x74748a)))
      }
      // A small flag someone left.
      p.box(108, -12, 1, 18, p.tone(0xffffff))
      p.box(109, 0, 9, 6, 0xd0503f)
      p.box(109, 2, 9, 2, 0xf2ead8)
    },
  },
]
