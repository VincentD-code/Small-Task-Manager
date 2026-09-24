import type { QiTypeRarity } from '../types'

/** Single source of truth for elemental-Qi release values (base, pre-multiplier). */
export const RELEASE_VALUES: Record<QiTypeRarity, number> = {
  common: 50,
  uncommon: 100,
  rare: 200,
  very_rare: 400,
  transcendent: 800,
  absolute: 1600,
}

export function releaseValueFor(rarity: QiTypeRarity): number {
  return RELEASE_VALUES[rarity] ?? RELEASE_VALUES.common
}
