import { MAX_REALM_RANK, toRealmRank, type RealmRank, type TreeStage } from '../types'

export const SUB_LEVELS_PER_REALM = 10
export const DANTIAN_BASE_CAPACITY = 1000
export const DANTIAN_GROWTH_FACTOR = 1.1
export const MAX_TREE_STAGE = 10 as const

/** Upper-bound pct for stages 1..9; >= last threshold => stage 10. */
const TREE_STAGE_THRESHOLDS: readonly number[] = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9]

export function canBreakthrough(dantianQi: number, dantianCapacity: number): boolean {
  return dantianQi >= dantianCapacity
}

export function calculateTotalQiToCap(capCount: number): number {
  if (!Number.isFinite(capCount)) return 0
  const n = Math.min(MAX_REALM_RANK, Math.max(0, Math.floor(capCount)))
  if (n <= 0) return 0
  let total = 0
  let cap = DANTIAN_BASE_CAPACITY
  for (let i = 0; i < n; i++) {
    total += cap
    cap = Math.floor(cap * DANTIAN_GROWTH_FACTOR)
  }
  return total
}

export function calculateTreeStage(cycleQi: number, currentCap: number): TreeStage {
  const totalNeeded = calculateTotalQiToCap(currentCap)
  if (totalNeeded <= 0) return 0
  const pct = cycleQi / totalNeeded
  if (!(pct > 0)) return 0
  for (let i = 0; i < TREE_STAGE_THRESHOLDS.length; i++) {
    if (pct <= TREE_STAGE_THRESHOLDS[i]) return (i + 1) as TreeStage
  }
  return MAX_TREE_STAGE
}

export function calculateSpiritEssence(
  highestRealm: RealmRank | number,
  rebirthCount: number,
  rebirthEssenceBonus: number,
): number {
  const base = 12
  const safeRealm = Number.isFinite(highestRealm)
    ? Math.max(1, Math.min(MAX_REALM_RANK, Math.floor(highestRealm)))
    : 1
  const realmFactor = safeRealm / MAX_REALM_RANK
  const countFactor = Number.isFinite(rebirthCount) ? Math.max(1, Math.floor(rebirthCount)) : 1
  const safeBonus = Math.max(0, Number.isFinite(rebirthEssenceBonus) ? rebirthEssenceBonus : 0)
  // Floor so the first rebirth (rank 1-5) yields spendable essence instead of 1.
  return Math.max(3, Math.floor(base * realmFactor * countFactor * (1 + safeBonus)))
}

/**
 * Cap increase granted per rebirth: base rank scaling + subRealmGain levels
 * + realmCap levels (+1 max rank per level, per docs/rebirth-system.md).
 */
export function calculateCapIncreaseForRebirth(realmRank: number, subRealmGainLevel: number, realmCapLevel = 0): number {
  const safeRank = Number.isFinite(realmRank) ? Math.max(0, realmRank) : 0
  const safeGain = Number.isFinite(subRealmGainLevel) ? Math.max(0, Math.floor(subRealmGainLevel)) : 0
  const safeCap = Number.isFinite(realmCapLevel) ? Math.max(0, Math.floor(realmCapLevel)) : 0
  return Math.max(1, Math.floor(safeRank / 5)) + safeGain + safeCap
}

export { toRealmRank }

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
  return STAGE_NAMES[stage] ?? 'Unknown Stage'
}
