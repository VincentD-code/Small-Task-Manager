import type { Difficulty, QiTypeInfo } from '../types'
import { QI_TYPES } from '../lib/qi-types'

const RARITY_WEIGHTS: Record<string, number> = {
  common: 50,
  uncommon: 25,
  rare: 12,
  very_rare: 7,
  transcendent: 4,
  absolute: 2,
}

const BASE_QI_RANGES: Record<number, [number, number]> = {
  1: [5, 10],
  2: [10, 20],
  3: [15, 25],
  4: [20, 35],
  5: [40, 60],
  6: [60, 90],
  7: [80, 120],
  8: [100, 160],
  9: [150, 250],
  10: [200, 400],
}

export function calculateQiReward(
  difficulty: Difficulty,
  streak: number,
  realmBonus: number,
  currentCap: number,
  qiAbsorption: number,
): number {
  const [min, max] = BASE_QI_RANGES[difficulty]
  const baseRoll = Math.floor(Math.random() * (max - min + 1)) + min

  const streakMultiplier = 1 + (streak >= 100 ? 1.5 : streak >= 30 ? 0.5 : streak >= 15 ? 0.3 : streak >= 5 ? 0.1 : 0)
  const capRatio = currentCap > 0 ? currentCap / 70 : 0.01

  return Math.floor(baseRoll * difficulty * streakMultiplier * realmBonus * capRatio * qiAbsorption)
}

export function calculateDropChance(difficulty: Difficulty, streak: number): number {
  const base = 0.35
  const difficultyBonus = difficulty * 0.04
  const streakBonus = streak >= 30 ? 0.15 : streak >= 15 ? 0.1 : streak >= 5 ? 0.05 : 0
  return Math.min(base + difficultyBonus + streakBonus, 0.95)
}

export function rollQiType(difficulty: Difficulty, streak: number): QiTypeInfo | null {
  if (Math.random() > calculateDropChance(difficulty, streak)) return null

  const rarityBonus = difficulty >= 8 ? 5 : difficulty >= 5 ? 2 : 0
  const streakBonus = streak >= 30 ? 3 : streak >= 15 ? 1 : 0

  const weights: Record<string, number> = {}
  for (const [rarity, base] of Object.entries(RARITY_WEIGHTS)) {
    weights[rarity] = base + (rarity === 'rare' || rarity === 'very_rare' ? rarityBonus : 0) + (rarity === 'transcendent' ? streakBonus : 0)
  }

  const totalWeight = Object.values(weights).reduce((a, b) => a + b, 0)
  let roll = Math.random() * totalWeight

  let selectedRarity = 'common'
  for (const [rarity, weight] of Object.entries(weights)) {
    roll -= weight
    if (roll <= 0) {
      selectedRarity = rarity
      break
    }
  }

  const candidates = QI_TYPES.filter(q => q.rarity === selectedRarity)
  if (candidates.length === 0) return null

  return candidates[Math.floor(Math.random() * candidates.length)]
}

export function calculateStreakOrStreakBreak(
  lastCompletedDate: Date | null,
  now: Date,
  streakDays: number,
  graceDays: number,
): { streakDays: number; broke: boolean } {
  if (lastCompletedDate === null) return { streakDays: 0, broke: false }

  const diffMs = now.getTime() - lastCompletedDate.getTime()
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24))

  if (diffDays <= 1) return { streakDays, broke: false }
  if (diffDays <= 1 + graceDays) return { streakDays, broke: false }
  return { streakDays: 0, broke: true }
}
