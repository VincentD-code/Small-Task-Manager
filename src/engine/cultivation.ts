import type { TreeStage, RealmRank } from '../types'

export function canBreakthrough(dantianQi: number, dantianCapacity: number): boolean {
  return dantianQi >= dantianCapacity
}

export function calculateTreeStage(currentRank: RealmRank, currentCap: number): TreeStage {
  if (currentRank <= 0 || currentCap <= 0) return 0
  const pct = currentRank / currentCap
  if (pct <= 0) return 0
  if (pct <= 0.1) return 1
  if (pct <= 0.2) return 2
  if (pct <= 0.3) return 3
  if (pct <= 0.4) return 4
  if (pct <= 0.5) return 5
  if (pct <= 0.6) return 6
  if (pct <= 0.7) return 7
  if (pct <= 0.8) return 8
  if (pct <= 0.9) return 9
  return 10
}

export function calculateSpiritEssence(
  highestRealm: RealmRank,
  rebirthCount: number,
  rebirthEssenceBonus: number,
): number {
  const base = 10
  const realmFactor = highestRealm / 70
  const countFactor = Math.max(1, rebirthCount)
  return Math.floor(base * realmFactor * countFactor * (1 + rebirthEssenceBonus))
}

export function calculateCapIncrease(
  baseGain: number,
  subRealmGainStat: number,
): number {
  return baseGain + subRealmGainStat
}

const STAGE_NAMES: Record<TreeStage, string> = {
  0: 'Mortal Seed',
  1: 'Germinated Seed',
  2: 'Sprout',
  3: 'Sapling',
  4: 'Young Tree',
  5: 'Maturing Tree',
  6: 'Mature Tree',
  7: 'Ancient Tree',
  8: 'Glowing Tree',
  9: 'Transcendent Tree',
  10: 'World Tree',
}

export function getTreeStageName(stage: TreeStage): string {
  return STAGE_NAMES[stage]
}
