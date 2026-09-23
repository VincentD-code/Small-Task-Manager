import type { TreeStats } from '../types'

export interface Species {
  id: string
  name: string
  description: string
  bonuses: Partial<Record<keyof TreeStats, number>>
}

export const SPECIES: Species[] = [
  {
    id: 'oak',
    name: 'Oak',
    description: 'A sturdy, well-rounded tree. No particular strengths or weaknesses.',
    bonuses: { realmCap: 2, qiAbsorption: 2, streakGrace: 2, luck: 2 },
  },
  {
    id: 'willow',
    name: 'Willow',
    description: 'Graceful and adaptable. Excels at absorbing Qi but has a fragile streak.',
    bonuses: { qiAbsorption: 5, luck: 2, streakGrace: -1, insightRate: 1 },
  },
  {
    id: 'cherry_blossom',
    name: 'Cherry Blossom',
    description: 'A beautiful tree blessed by fortune. High luck and enlightenment.',
    bonuses: { luck: 4, insightRate: 4, rebirthEssence: 2, realmCap: -1 },
  },
  {
    id: 'pine',
    name: 'Pine',
    description: 'Evergreen and resilient. Maintains streaks through harsh conditions.',
    bonuses: { streakGrace: 5, qiAbsorption: 2, subRealmGain: 2, mutationWeight: -1 },
  },
  {
    id: 'bamboo',
    name: 'Bamboo',
    description: 'Grows incredibly fast but has a lower natural ceiling.',
    bonuses: { qiAbsorption: 3, streakGrace: 2, difficultyBonus: 3, realmCap: -2 },
  },
  {
    id: 'maple',
    name: 'Maple',
    description: 'Rich in colorful mutations. Favors unique growth paths.',
    bonuses: { mutationWeight: 5, luck: 2, qiAbsorption: -1, subRealmGain: 2 },
  },
  {
    id: 'juniper',
    name: 'Juniper',
    description: 'Ancient and wise. Rebirths yield greater Spirit Essence.',
    bonuses: { rebirthEssence: 5, insightRate: 2, realmCap: 1, luck: -1 },
  },
  {
    id: 'redwood',
    name: 'Redwood',
    description: 'Towers above all others. Vast realm capacity at the cost of speed.',
    bonuses: { realmCap: 5, streakGrace: 2, qiAbsorption: -2, mutationWeight: 1 },
  },
  {
    id: 'bonsai',
    name: 'Bonsai',
    description: 'Small but perfectly formed. A true all-rounder with a knack for detail.',
    bonuses: { subRealmGain: 3, insightRate: 3, luck: 2, difficultyBonus: 2 },
  },
  {
    id: 'ginseng',
    name: 'Ginseng',
    description: 'A root-focused cultivator. Gains more from each sub-realm breakthrough.',
    bonuses: { subRealmGain: 5, qiAbsorption: 2, rebirthEssence: 1, streakGrace: -1 },
  },
  {
    id: 'lotus',
    name: 'Lotus',
    description: 'Enlightened and pure. Learns and adapts faster than any other.',
    bonuses: { insightRate: 5, difficultyBonus: 3, mutationWeight: 1, streakGrace: -1 },
  },
  {
    id: 'yggdrasil',
    name: 'Yggdrasil',
    description: 'The world tree. Slow to start but its potential knows no bounds.',
    bonuses: { realmCap: 4, qiAbsorption: 1, subRealmGain: 1, mutationWeight: 1, insightRate: 1, luck: 1, rebirthEssence: 1, difficultyBonus: 1 },
  },
  {
    id: 'baobab',
    name: 'Baobab',
    description: 'A massive reservoir. Stores vast amounts of Qi in its dantian.',
    bonuses: { qiAbsorption: 4, streakGrace: 3, subRealmGain: 2, mutationWeight: -1 },
  },
  {
    id: 'sakura',
    name: 'Sakura',
    description: 'Ephemeral and beautiful. Luck and mutation bloom briefly but brightly.',
    bonuses: { luck: 4, mutationWeight: 4, insightRate: 1, realmCap: -1 },
  },
]

export const DEFAULT_SPECIES_ID = 'oak'

const SPECIES_BY_ID = new Map(SPECIES.map(s => [s.id, s]))

export function getSpecies(id: string): Species {
  return SPECIES_BY_ID.get(id) ?? SPECIES_BY_ID.get(DEFAULT_SPECIES_ID)!
}

export function isValidSpeciesId(id: string): boolean {
  return SPECIES_BY_ID.has(id)
}

/** Raw species bonus for a stat (may be negative by design — tradeoff). */
export function getSpeciesBonus(speciesId: string, stat: keyof TreeStats): number {
  return getSpecies(speciesId).bonuses[stat] ?? 0
}

/**
 * Per-stat floors applied after summing base + species + upgrades.
 * Negative species tradeoffs are preserved down to these floors instead of
 * going unbounded-negative (which previously produced negative Qi rewards).
 */
export const STAT_FLOORS: Record<keyof TreeStats, number> = {
  realmCap: 1,
  qiAbsorption: 0.1,
  streakGrace: 0,
  subRealmGain: 0,
  mutationWeight: 0,
  insightRate: 0,
  luck: 0,
  rebirthEssence: 0,
  difficultyBonus: 0,
}

export function getEffectiveStat(
  stat: keyof TreeStats,
  opts: { base?: number; speciesId?: string; upgradeLevels?: number; perLevel?: number } = {},
): number {
  const { base = 0, speciesId, upgradeLevels = 0, perLevel = 1 } = opts
  const total = base + (speciesId ? getSpeciesBonus(speciesId, stat) : 0) + upgradeLevels * perLevel
  return Math.max(STAT_FLOORS[stat], total)
}
