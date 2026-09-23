export type Difficulty = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10

export type RepeatType = 'none' | 'daily' | 'weekly' | 'monthly' | 'every_x_days'

export interface Task {
  id: string
  name: string
  description: string
  category: string
  difficulty: Difficulty
  estimatedTime: number
  /** ISO date string or null. Canonical due date. */
  dueDate: string | null
  /**
   * @deprecated Legacy duplicate of dueDate. Kept optional for persisted-data
   * migration only. New code must use dueDate.
   */
  deadline?: string | null
  /** ISO datetime string or null. */
  reminder: string | null
  repeatType: RepeatType
  repeatInterval: number
  subtasks: Subtask[]
  isCompleted: boolean
  completedAt: string | null
  /**
   * Consecutive-day completion streak (UTC calendar days). Incremented only
   * when completing on a new day after the previous streak day; reset to 1
   * after a gap longer than 1 + grace days. Un-completing never changes it.
   */
  streakCount: number
  /** UTC day key (YYYY-MM-DD) of the last completion that counted toward the streak. */
  lastStreakDay: string | null
  createdAt: string
}

/** Safe update payload — id/createdAt are immutable. */
export type TaskUpdate = Partial<Omit<Task, 'id' | 'createdAt'>>

export interface Subtask {
  id: string
  name: string
  isCompleted: boolean
}

export type QiTypeRarity = 'common' | 'uncommon' | 'rare' | 'very_rare' | 'transcendent' | 'absolute'

/**
 * Qi type name. Kept as string (not a 54-member union) to avoid churn when
 * lib/qi-types.ts grows; validate at runtime with KNOWN_QI_TYPES / isKnownQiType.
 */
export type QiTypeName = string

export interface QiTypeInfo {
  name: QiTypeName
  rarity: QiTypeRarity
}

export const MAX_REALM_RANK = 70 as const

/** Branded realm rank 0..70. Build via toRealmRank(), read via fromRealmRank(). */
export type RealmRank = number & { readonly __realmRankBrand: unique symbol }

export function toRealmRank(n: number): RealmRank {
  const v = Math.max(0, Math.min(MAX_REALM_RANK, Math.floor(n)))
  return v as RealmRank
}

export function fromRealmRank(r: RealmRank): number {
  return r as number
}

export function isRealmRank(n: number): n is RealmRank {
  return Number.isInteger(n) && n >= 0 && n <= MAX_REALM_RANK
}

export interface CultivationProgress {
  realmRank: RealmRank
  subLevel: number
  dantianQi: number
  dantianCapacity: number
  currentCap: number
  cycleQi: number
}

export interface TreeStats {
  realmCap: number
  qiAbsorption: number
  streakGrace: number
  subRealmGain: number
  mutationWeight: number
  insightRate: number
  luck: number
  rebirthEssence: number
  difficultyBonus: number
}

export interface TreeData {
  species: string
  currentMutations: string[]
  stats: TreeStats
  currentCap: number
}

export type MutationTier = 'common' | 'uncommon' | 'rare' | 'legendary' | 'mythic'

export type MutationId =
  | 'thorned_bark'
  | 'frost_bloom'
  | 'ember_core'
  | 'void_canopy'
  | 'crystal_bark'
  | 'ironwood'
  | 'moon_blossom'
  | 'lightning_crown'
  | 'shadow_root'
  | 'solar_flare'
  | 'silver_leaf'
  | 'bloodwood'
  | 'starfall'
  | 'whisperwind'
  | 'timber_giant'

export interface Mutation {
  id: MutationId | (string & {})
  name: string
  tier: MutationTier
  description: string
}

export type TreeStage = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10

export interface RebirthData {
  count: number
  spiritEssence: number
  statUpgrades: Record<keyof TreeStats, number>
}

export type EventEffectType =
  | 'qi_grant'
  | 'double_drop'
  | 'bonus_essence'
  | 'streak_protect'
  | 'free_qi_types'

export const EVENT_EFFECT_TYPES: ReadonlySet<string> = new Set([
  'qi_grant',
  'double_drop',
  'bonus_essence',
  'streak_protect',
  'free_qi_types',
])

export interface EventEffect {
  type: EventEffectType | (string & {})
  value: number
}

export function parseEventEffect(effect: string): EventEffect | null {
  const [type, valueStr] = effect.split(':')
  const value = Number(valueStr)
  if (!type || !Number.isFinite(value)) return null
  return { type: type as EventEffectType, value }
}

export interface DailyEvent {
  id: string
  name: string
  description: string
  /** Legacy "type:value" encoding. Prefer parseEventEffect(). */
  effect: string
  triggeredAt: string
  resolved: boolean
}

export type CollectionCategory = 'species' | 'mutations' | 'flowers' | 'leaves' | 'fruits' | 'relics' | 'titles' | 'achievements' | 'qi_types'

export interface CollectionEntry {
  category: CollectionCategory
  itemId: string
  unlockedAt: string
}
