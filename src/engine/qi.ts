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

function clampDifficulty(difficulty: number): Difficulty {
  if (!Number.isFinite(difficulty)) return 1
  const d = Math.floor(difficulty)
  if (d < 1) return 1
  if (d > 10) return 10
  return d as Difficulty
}

export function calculateQiReward(
  difficulty: Difficulty,
  streak: number,
  realmBonus: number,
  currentCap: number,
  qiAbsorption: number,
  rng: () => number = Math.random,
): number {
  const safeDifficulty = clampDifficulty(difficulty)
  const [min, max] = BASE_QI_RANGES[safeDifficulty] ?? BASE_QI_RANGES[1]
  const baseRoll = Math.floor(rng() * (max - min + 1)) + min

  const safeStreak = Math.max(0, Math.floor(streak))
  const streakMultiplier = 1 + (safeStreak >= 100 ? 1.5 : safeStreak >= 30 ? 0.5 : safeStreak >= 15 ? 0.3 : safeStreak >= 5 ? 0.1 : 0)
  const capRatio = currentCap > 0 ? currentCap / 70 : 0.01
  const safeAbsorption = Math.max(0.1, Number.isFinite(qiAbsorption) ? qiAbsorption : 1)
  const safeRealmBonus = Math.max(0, Number.isFinite(realmBonus) ? realmBonus : 1)

  return Math.floor(baseRoll * safeDifficulty * streakMultiplier * safeRealmBonus * capRatio * safeAbsorption)
}

export function calculateDropChance(difficulty: Difficulty, streak: number): number {
  const safeDifficulty = clampDifficulty(difficulty)
  const safeStreak = Math.max(0, Math.floor(streak))
  const base = 0.35
  const difficultyBonus = safeDifficulty * 0.04
  const streakBonus = safeStreak >= 30 ? 0.15 : safeStreak >= 15 ? 0.1 : safeStreak >= 5 ? 0.05 : 0
  return Math.min(base + difficultyBonus + streakBonus, 0.95)
}

export function rollQiType(
  difficulty: Difficulty,
  streak: number,
  rng: () => number = Math.random,
): QiTypeInfo | null {
  if (rng() > calculateDropChance(difficulty, streak)) return null

  const safeDifficulty = clampDifficulty(difficulty)
  const safeStreak = Math.max(0, Math.floor(streak))
  const rarityBonus = safeDifficulty >= 8 ? 5 : safeDifficulty >= 5 ? 2 : 0
  const streakBonus = safeStreak >= 30 ? 3 : safeStreak >= 15 ? 1 : 0

  const weights: Record<string, number> = {}
  for (const [rarity, base] of Object.entries(RARITY_WEIGHTS)) {
    weights[rarity] =
      base +
      (rarity === 'rare' || rarity === 'very_rare' ? rarityBonus : 0) +
      (rarity === 'transcendent' ? streakBonus + Math.floor(rarityBonus / 2) : 0) +
      (rarity === 'absolute' ? Math.floor(rarityBonus / 2) + (safeStreak >= 30 ? 1 : 0) : 0)
  }

  const totalWeight = Object.values(weights).reduce((a, b) => a + b, 0)
  let roll = rng() * totalWeight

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

  return candidates[Math.floor(rng() * candidates.length)]
}

function utcDayNumber(d: Date): number {
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) / 86400000
}

export function calculateStreakOrStreakBreak(
  lastCompletedDate: Date | null,
  now: Date,
  streakDays: number,
  graceDays: number,
): { streakDays: number; broke: boolean } {
  const safeStreak = Math.max(0, Math.floor(streakDays))
  if (lastCompletedDate === null) return { streakDays: safeStreak, broke: false }

  const safeGrace = Math.max(0, Math.floor(graceDays))
  const diffDays = utcDayNumber(now) - utcDayNumber(lastCompletedDate)

  if (diffDays <= 0) return { streakDays: safeStreak, broke: false }
  if (diffDays <= 1) return { streakDays: safeStreak, broke: false }
  if (diffDays <= 1 + safeGrace) return { streakDays: safeStreak, broke: false }
  return { streakDays: 0, broke: true }
}
