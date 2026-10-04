import type { Difficulty } from '../types'
import { spectrumFor } from '../lib/difficulty-spectrum'
import { GROUND_Y } from './tree-growth'

/**
 * A completed task hanging from the tree. One fruit per completion —
 * repeating tasks grow a new fruit every cycle. Fruits survive task
 * deletion (the garden remembers) but un-completing removes the latest
 * fruit for that task (honest state).
 */
export interface TaskFruit {
  /** Unique per completion: `${taskId}:${completedAt}` (or suffixed). */
  id: string
  taskId: string
  taskName: string
  difficulty: Difficulty
  completedAt: string
}

export interface FruitMark {
  fruitId: string
  x: number
  y: number
  color: number
  size: number
  shape: 'dot' | 'leaf' | 'diamond' | 'star'
  glow: boolean
}

/** Completed fruits needed per canopy stage. 50 fruits = World Tree. */
export const FRUITS_PER_STAGE = 5

export const MAX_TREE_STAGE = 10

/** Canopy stage for a fruit count (monotonic; the tree never shrinks). */
export function targetStageForFruitCount(count: number): number {
  if (!Number.isFinite(count) || count <= 0) return 0
  return Math.min(MAX_TREE_STAGE, Math.floor(count / FRUITS_PER_STAGE))
}

function hashStr(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/**
 * Pure derivation of fruit positions — never persisted. Each fruit is
 * assigned round-robin to an eligible branch tip (above the ground fringe,
 * ordered by completion time), then offset along a golden-angle spiral so
 * same-tip fruits fan out instead of stacking. Deterministic in fruit id.
 * Shared by the Pixi renderer and the 2D archive thumbnails.
 */
export function deriveFruitMarks(
  nodes: { id: number; x: number; y: number; isTip?: boolean; parentId?: number | null }[],
  seed: number,
  fruits: Pick<TaskFruit, 'id' | 'difficulty'>[],
): FruitMark[] {
  if (fruits.length === 0 || nodes.length <= 1) return []
  const tips = nodes.filter(
    (n) => n.isTip !== false && Number.isFinite(n.x) && Number.isFinite(n.y) && n.y < GROUND_Y - 4,
  )
  if (tips.length === 0) return []
  const ordered = [...fruits].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  return ordered.map((fruit, i) => {
    const tip = tips[i % tips.length]
    const h1 = hashStr(fruit.id) ^ (seed >>> 0)
    const angle = ((h1 % 628) / 100) + (Math.floor(i / tips.length) % 8) * 0.785398
    const ring = Math.floor(i / tips.length)
    const gap = 1.2 + ring * 1.6
    const spec = spectrumFor(fruit.difficulty)
    return {
      fruitId: fruit.id,
      x: tip.x + Math.cos(angle) * gap,
      y: tip.y + Math.sin(angle) * gap * 0.7,
      color: hexFromHue(spec.hue),
      size: spec.size,
      shape: spec.shape,
      glow: spec.glow,
    }
  })
}

/** HSL(hue, 85%, 58%) → 24-bit hex (matches hueToHex in the spectrum lib). */
function hexFromHue(hue: number): number {
  const h = (((hue % 360) + 360) % 360) / 360
  const s = 0.85
  const l = 0.58
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s
  const p = 2 * l - q
  const ch = (t: number): number => {
    let tt = t
    if (tt < 0) tt += 1
    if (tt > 1) tt -= 1
    if (tt < 1 / 6) return p + (q - p) * 6 * tt
    if (tt < 1 / 2) return q
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6
    return p
  }
  return (
    (Math.round(ch(h + 1 / 3) * 255) << 16) |
    (Math.round(ch(h) * 255) << 8) |
    Math.round(ch(h - 1 / 3) * 255)
  )
}

/**
 * Nearest fruit to a world-space point (for tap-to-inspect). Hit radius is
 * the fruit's own size plus a flat padding so swaying fruits and touch
 * pointers stay tappable against the rest pose. Pure; screen→world mapping
 * lives with the caller (viewTransform inverse). Returns null on a miss.
 */
export function nearestFruitMark(
  marks: FruitMark[],
  worldX: number,
  worldY: number,
  scale = 1,
): FruitMark | null {
  if (!Number.isFinite(worldX) || !Number.isFinite(worldY)) return null
  const s = Number.isFinite(scale) && scale > 0 ? scale : 1
  let best: FruitMark | null = null
  let bestDist = Infinity
  for (const m of marks) {
    const radius = (m.size + 1.4) * s
    const d = Math.hypot(m.x - worldX, m.y - worldY)
    if (d <= radius && d < bestDist) {
      best = m
      bestDist = d
    }
  }
  return best
}
