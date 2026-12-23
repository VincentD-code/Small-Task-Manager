import type { Difficulty } from './types'
import { clampDifficulty } from './sanitize'

/**
 * Rainbow difficulty spectrum. Difficulty 1-10 maps to a hue sweep
 * (red → magenta) so completed tasks grow visually diverse trees.
 * Color is never the only encoding: size + shape also grow with
 * difficulty (see `fruitSize` / `fruitShape`).
 */
export interface SpectrumEntry {
  difficulty: Difficulty
  name: string
  /** Hue in degrees (HSL). */
  hue: number
  /** CSS fill for badges, swatches, Pixi fruits (hsl string). */
  css: string
  /** Fruit radius in world units. */
  size: number
  /** Shape family so hue isn't the only signal. */
  shape: 'dot' | 'leaf' | 'diamond' | 'star'
  /** Whether the fruit gets a glow halo + particle burst. */
  glow: boolean
  /**
   * Growth weight in canopy points (linear 1-10: a D5 grows as much as
   * five D1s). Separate from visual `size` — looks never double as growth.
   */
  growth: number
}

const SPECTRUM: SpectrumEntry[] = [
  { difficulty: 1, name: 'Ember', hue: 0, css: 'hsl(0 85% 62%)', size: 1.1, shape: 'dot', glow: false, growth: 1 },
  { difficulty: 2, name: 'Amber', hue: 25, css: 'hsl(25 90% 58%)', size: 1.2, shape: 'dot', glow: false, growth: 2 },
  { difficulty: 3, name: 'Gold', hue: 50, css: 'hsl(50 95% 55%)', size: 1.3, shape: 'dot', glow: false, growth: 3 },
  { difficulty: 4, name: 'Leaf', hue: 110, css: 'hsl(110 60% 48%)', size: 1.5, shape: 'leaf', glow: false, growth: 4 },
  { difficulty: 5, name: 'Jade', hue: 165, css: 'hsl(165 65% 42%)', size: 1.6, shape: 'leaf', glow: false, growth: 5 },
  { difficulty: 6, name: 'Stream', hue: 190, css: 'hsl(190 80% 52%)', size: 1.7, shape: 'leaf', glow: false, growth: 6 },
  { difficulty: 7, name: 'Ocean', hue: 215, css: 'hsl(215 85% 60%)', size: 1.9, shape: 'diamond', glow: false, growth: 7 },
  { difficulty: 8, name: 'Dusk', hue: 250, css: 'hsl(250 75% 65%)', size: 2.0, shape: 'diamond', glow: false, growth: 8 },
  { difficulty: 9, name: 'Violet', hue: 275, css: 'hsl(275 80% 65%)', size: 2.3, shape: 'star', glow: true, growth: 9 },
  { difficulty: 10, name: 'Radiant', hue: 310, css: 'hsl(310 85% 62%)', size: 2.6, shape: 'star', glow: true, growth: 10 },
]

export function spectrumFor(difficulty: number): SpectrumEntry {
  const d = clampDifficulty(difficulty)
  return SPECTRUM[d - 1]
}

/** All 10 entries in order (for pickers / legends). */
export function fullSpectrum(): SpectrumEntry[] {
  return [...SPECTRUM]
}

/** Convert a spectrum hue to a Pixi hex color (full saturation, mid lightness). */
export function hueToHex(hue: number): number {
  const h = ((hue % 360) + 360) % 360 / 360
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
  const r = Math.round(ch(h + 1 / 3) * 255)
  const g = Math.round(ch(h) * 255)
  const b = Math.round(ch(h - 1 / 3) * 255)
  return (r << 16) | (g << 8) | b
}

/**
 * Canopy stage names, 0–10. Difficulty names are colours (Ember … Radiant)
 * and stage names are growth words, so the two never share a word
 * (review E20).
 */
export const STAGE_NAMES: readonly string[] = [
  'Seed', 'Sprout', 'Sapling', 'Young Tree', 'Growing Tree', 'Maturing Tree',
  'Mature Tree', 'Elder Tree', 'Ancient Tree', 'Great Tree', 'World Tree',
]

export function stageName(stage: number): string {
  return STAGE_NAMES[Math.min(10, Math.max(0, Math.floor(stage) || 0))]
}
