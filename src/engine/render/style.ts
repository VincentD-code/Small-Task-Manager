/** Shared paint style: Taskwood alphas, view fit, colour shading, species colours. */
import { speciesColors, WORLD_WIDTH, WORLD_HEIGHT } from '../tree-growth'

/**
 * Taskwood styling: how much of each layer stays visible. FULL renders the
 * normal grove tree; TASKWOOD fades bark to a ghost so the tree reads as
 * made of its completed-task fruits (leaves dimmed, fruits full).
 * Ground + seed stay full in both: they are stage, not wood.
 */
export interface WoodStyle {
  wood: number
  leaf: number
  fruit: number
}

export const FULL_STYLE: WoodStyle = { wood: 1, leaf: 1, fruit: 1 }

export const TASKWOOD_STYLE: WoodStyle = { wood: 0.12, leaf: 0.35, fruit: 1 }

/** Uniform fit: one scale + centering so wide/short panels never stretch the tree. */
export function viewTransform(width: number, height: number): { s: number; ox: number; oy: number } {
  const s = Math.max(0.1, Math.min(width / WORLD_WIDTH, height / WORLD_HEIGHT))
  return { s, ox: (width - WORLD_WIDTH * s) / 2, oy: (height - WORLD_HEIGHT * s) / 2 }
}

export function branchAlpha(thickness: number, maxThickness: number): number {
  return Math.min(1, 0.45 + 0.55 * (thickness / Math.max(1, maxThickness)))
}

/**
 * Bottle-trunk profile (baobab): gaussian swell centered low on the trunk.
 * Everything else returns 1. Applied to order-0 segments only.
 */
export function trunkProfileMult(species: string, yWorld: number): number {
  if (species !== 'baobab') return 1
  const d = (yWorld - 58) / 16
  return 1 + 1.5 * Math.exp(-d * d)
}

export function shadeColor(hex: number, factor: number): number {
  const r = Math.min(255, Math.max(0, Math.round(((hex >> 16) & 0xff) * factor)))
  const g = Math.min(255, Math.max(0, Math.round(((hex >> 8) & 0xff) * factor)))
  const b = Math.min(255, Math.max(0, Math.round((hex & 0xff) * factor)))
  return (r << 16) | (g << 8) | b
}

/** Straight-line blend of two 0xRRGGBB colours (t clamped to 0–1). */
export function mixColor(a: number, b: number, t: number): number {
  const k = Math.min(1, Math.max(0, Number.isFinite(t) ? t : 0))
  const ch = (shift: number) => Math.round(((a >> shift) & 0xff) * (1 - k) + ((b >> shift) & 0xff) * k)
  return (ch(16) << 16) | (ch(8) << 8) | ch(0)
}

/** Dry yellow-green that wilting leaves drift toward. */
export const WILT_COLOR = 0x9c8a4a

/**
 * Gentle wilt (review I-G7): a leaf turns up to 45% of the way toward
 * hanging straight down and up to 35% toward a dry colour. Never removes
 * leaves; at wilt 0 it is the identity. Pure for testing.
 */
export function wiltLeaf(angle: number, color: number, wilt: number): { angle: number; color: number } {
  const w = Math.min(1, Math.max(0, Number.isFinite(wilt) ? wilt : 0))
  if (w === 0) return { angle, color }
  const down = Math.PI / 2
  const diff = Math.atan2(Math.sin(down - angle), Math.cos(down - angle))
  return { angle: angle + diff * 0.45 * w, color: mixColor(color, WILT_COLOR, 0.35 * w) }
}

/**
 * Canvas2D mirror of shadeColor for Grove thumbnails: same factor math,
 * returned as a css hex string. Pure for testing.
 */
export function shadeCss(hex: number, factor: number): string {
  return `#${shadeColor(hex, factor).toString(16).padStart(6, '0')}`
}

/**
 * Canopy ambient-occlusion factor: older inner wood (order ≤ 2) reads darker
 * than outer new growth. Pure for testing.
 */
export function canopyShade(order: number): number {
  return order <= 2 ? 0.9 : 1
}

export function getTreeColors(species: string): { trunk: number; leaf: number; glow: number } {
  return speciesColors(species)
}
