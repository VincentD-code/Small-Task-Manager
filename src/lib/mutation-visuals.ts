import type { Mutation } from '../types'
import type { SpeciesAdornment } from '../engine/tree-growth'

export interface VisualOverrides {
  trunkColor?: number
  leafColor?: number
  glowColor?: number
  showGlow?: boolean
  thicknessMult?: number
  adornment?: SpeciesAdornment
}

const VISUAL_MAP: Record<string, VisualOverrides> = {
  thorned_bark: { trunkColor: 0x2b1d12, thicknessMult: 1.1 },
  frost_bloom: { leafColor: 0xa8d8f0, glowColor: 0xcfefff, showGlow: true },
  ember_core: { leafColor: 0xff6a3d, glowColor: 0xff9a3d, showGlow: true },
  void_canopy: { leafColor: 0x2a2a3d, glowColor: 0x6a5acd, showGlow: true },
  crystal_bark: { trunkColor: 0xbfd8e8 },
  ironwood: { trunkColor: 0x1f2424 },
  moon_blossom: { glowColor: 0xe8f4ff, showGlow: true, adornment: { kind: 'blossom', density: 0.45, color: 0xe8f4ff } },
  lightning_crown: { leafColor: 0xfff2a8, glowColor: 0xbfd9ff, showGlow: true },
  shadow_root: { trunkColor: 0x1a1a24 },
  solar_flare: { leafColor: 0xffd24a, glowColor: 0xffe28a, showGlow: true, adornment: { kind: 'blossom', density: 0.35, color: 0xffd24a } },
  silver_leaf: { leafColor: 0xc8ccd4 },
  bloodwood: { trunkColor: 0x5a1f1f, glowColor: 0x8a2020, showGlow: true },
  starfall: { glowColor: 0xffffff, showGlow: true, adornment: { kind: 'blossom', density: 0.4, color: 0xffffff } },
  whisperwind: { leafColor: 0x9fd8c8, glowColor: 0xd8fff4, showGlow: true },
  timber_giant: { thicknessMult: 1.3 },
}

export function getVisualOverrides(mutations: Mutation[]): VisualOverrides {
  const out: VisualOverrides = {}
  for (const m of mutations) {
    const v = VISUAL_MAP[m.id]
    if (!v) continue
    if (v.trunkColor !== undefined) out.trunkColor = v.trunkColor
    if (v.leafColor !== undefined) out.leafColor = v.leafColor
    if (v.glowColor !== undefined) out.glowColor = v.glowColor
    if (v.showGlow) out.showGlow = true
    if (v.thicknessMult !== undefined) {
      out.thicknessMult = (out.thicknessMult ?? 1) * v.thicknessMult
    }
    if (v.adornment !== undefined) out.adornment = v.adornment
  }
  return out
}