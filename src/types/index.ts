export type Difficulty = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10

export type RepeatType = 'none' | 'daily' | 'weekly' | 'monthly' | 'every_x_days'

export interface Task {
  id: string
  name: string
  description: string
  category: string
  difficulty: Difficulty
  estimatedTime: number
  dueDate: string | null
  deadline: string | null
  reminder: string | null
  repeatType: RepeatType
  repeatInterval: number
  subtasks: Subtask[]
  isCompleted: boolean
  completedAt: string | null
  streakCount: number
  createdAt: string
}

export interface Subtask {
  id: string
  name: string
  isCompleted: boolean
}

export type QiTypeRarity = 'common' | 'uncommon' | 'rare' | 'very_rare' | 'transcendent' | 'absolute'

export interface QiTypeInfo {
  name: string
  rarity: QiTypeRarity
}

export type RealmRank = number // 0-70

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

export interface Mutation {
  id: string
  name: string
  tier: 'common' | 'uncommon' | 'rare' | 'legendary' | 'mythic'
  description: string
}

export type TreeStage = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10

export interface RebirthData {
  count: number
  spiritEssence: number
  statUpgrades: Partial<Record<keyof TreeStats, number>>
}

export interface DailyEvent {
  id: string
  name: string
  description: string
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
