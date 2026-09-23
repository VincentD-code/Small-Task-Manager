import type { TreeStage, RealmRank } from '../types'

export function canBreakthrough(dantianQi: number, dantianCapacity: number): boolean {
  return dantianQi >= dantianCapacity
}

export function calculateTotalQiToCap(capCount: number): number {
  const n = Math.max(0, Math.floor(capCount))
  if (n <= 0) return 0
  // Geometric series: 1000 * (1.1^n - 1) / 0.1  (matches legacy floor-per-step within rounding)
  let total = 0
  let cap = 1000
  for (let i = 0; i < n; i++) {
    total += cap
    cap = Math.floor(cap * 1.1)
  }
  return total
}

export function calculateTreeStage(cycleQi: number, currentCap: number): TreeStage {
  const totalNeeded = calculateTotalQiToCap(currentCap)
  if (totalNeeded <= 0) return 0
  const pct = cycleQi / totalNeeded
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
  const safeRealm = Math.max(1, Math.min(70, Math.floor(highestRealm)))
  const realmFactor = safeRealm / 70
  const countFactor = Math.max(1, Math.floor(rebirthCount))
  const safeBonus = Math.max(0, Number.isFinite(rebirthEssenceBonus) ? rebirthEssenceBonus : 0)
  return Math.max(1, Math.floor(base * realmFactor * countFactor * (1 + safeBonus)))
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
