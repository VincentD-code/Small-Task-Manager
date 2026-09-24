import { MAX_REALM_RANK, toRealmRank, type RealmRank, type TreeStage } from '../types'
import { sublevelsForRank } from '../lib/realms'

export const SUB_LEVELS_PER_REALM = 10
export const DANTIAN_BASE_CAPACITY = 1000
export const DANTIAN_GROWTH_FACTOR = 1.1
export const MAX_TREE_STAGE = 10 as const

/** Upper-bound pct for stages 1..9; >= last threshold => stage 10. */
const TREE_STAGE_THRESHOLDS: readonly number[] = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9]

export function canBreakthrough(dantianQi: number, dantianCapacity: number): boolean {
  return dantianQi >= dantianCapacity
}

/**
 * Single source of truth for the dantian capacity trajectory: capacity after
 * `rank` breakthroughs from a fresh life (base 1000, ×1.1 floored each rank).
 * The store's breakthrough uses this instead of an ad-hoc multiply so the
 * tree denominator (totalToCap) can never diverge from actual dantians.
 */
export function capacityAtRank(rank: number): number {
  const safeRank = Number.isFinite(rank) ? Math.max(0, Math.floor(rank)) : 0
  let cap = DANTIAN_BASE_CAPACITY
  for (let i = 0; i < Math.min(safeRank, MAX_REALM_RANK); i++) {
    cap = Math.floor(cap * DANTIAN_GROWTH_FACTOR)
  }
  return Math.min(cap, 100_000_000)
}

export function calculateTotalQiToCap(capCount: number): number {
  if (!Number.isFinite(capCount)) return 0
  const n = Math.min(MAX_REALM_RANK, Math.max(0, Math.floor(capCount)))
  if (n <= 0) return 0
  // Lifetime dantian sum with sublevels: each rank takes sublevelsForRank(r)
  // breakthroughs, capacity compounding per breakthrough. Cap 1 is unchanged
  // (rank 0 takes 1); higher caps cost more than the old 1-per-rank sum.
  let total = 0
  let cap = DANTIAN_BASE_CAPACITY
  let rank = 0
  let sub = 0
  while (rank < n) {
    total += cap
    cap = Math.floor(cap * DANTIAN_GROWTH_FACTOR)
    sub++
    if (sub >= sublevelsForRank(rank)) {
      rank++
      sub = 0
    }
  }
  return total
}

/**
 * Fractional rank value including sublevel progress (rank + sub/required).
 * Lets essence and previews credit partial climbs instead of quantizing to
 * whole ranks.
 */
export function effectiveRealmValue(realmRank: number, subLevel: number): number {
  const rank = Number.isFinite(realmRank) ? Math.max(0, Math.floor(realmRank)) : 0
  const req = sublevelsForRank(rank)
  const sub = Number.isFinite(subLevel) ? Math.min(req, Math.max(0, Math.floor(subLevel))) : 0
  return rank + sub / req
}

/**
 * Diminishing credit for tree progress as Attunement fills: 1.0 at 0% down to
 * 0.4 at 100%+. Reaching World Tree takes ~1.5x the nominal Qi instead of
 * exactly 1x — no more free World Tree on the first breakthrough, uniformly
 * across caps. Dantian gains are unaffected (only cycleQi is scaled).
 */
export function cycleQiFactor(cycleQi: number, currentCap: number): number {
  const totalNeeded = calculateTotalQiToCap(currentCap)
  if (!(totalNeeded > 0) || !(cycleQi >= 0)) return 1
  const pct = Math.min(1, cycleQi / totalNeeded)
  return 1 - 0.6 * pct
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
  // Fractional ranks credit partial climbs (see effectiveRealmValue).
  const safeRealm = Number.isFinite(highestRealm)
    ? Math.max(1, Math.min(MAX_REALM_RANK, highestRealm))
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
