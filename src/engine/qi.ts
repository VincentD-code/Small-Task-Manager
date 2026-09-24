import { MAX_REALM_RANK, type Difficulty, type QiTypeInfo } from '../types'
import { QI_TYPES } from '../lib/qi-types'

// Ceiling for a single reward: legit late-game peaks are in the hundreds of
// thousands; this only stops overflow from absurd inputs.
const MAX_QI_REWARD = 10_000_000

/** Non-negative int, 0 on non-finite input (Math.max(0, NaN) is NaN). */
function safeCount(n: number): number {
  return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0
}

/**
 * Unit roll in [0, 1). Real RNGs never leave that range; custom/test RNGs
 * that return 1/NaN/Infinity are clamped so selections can't go out of bounds.
 */
function rollUnit(rng: () => number): number {
  const v = rng()
  if (!Number.isFinite(v)) return 0.5
  return Math.min(0.999999999999, Math.max(0, v))
}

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

/** Streak cutoffs (days) for reward multiplier tiers. */
export const STREAK_TIERS = [
  { min: 100, mult: 1.5 },
  { min: 30, mult: 0.5 },
  { min: 15, mult: 0.3 },
  { min: 5, mult: 0.1 },
] as const

export const DROP_BASE_CHANCE = 0.35
export const DROP_DIFFICULTY_STEP = 0.04
export const DROP_MAX_CHANCE = 0.95
export const DROP_STREAK_BONUS = [
  { min: 30, bonus: 0.15 },
  { min: 15, bonus: 0.1 },
  { min: 5, bonus: 0.05 },
] as const

function streakMultiplier(streak: number): number {
  for (const t of STREAK_TIERS) if (streak >= t.min) return 1 + t.mult
  return 1
}

function dropStreakBonus(streak: number): number {
  for (const t of DROP_STREAK_BONUS) if (streak >= t.min) return t.bonus
  return 0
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
  const baseRoll = Math.floor(rollUnit(rng) * (max - min + 1)) + min

  const safeStreak = safeCount(streak)
  const mult = streakMultiplier(safeStreak)
  // Early-game curve: linear 1/70th made the first 1000-Qi dantian take dozens
  // of tasks, and a flat floor paid caps 1-10 identically (ten rebirths with
  // zero pay growth). Sqrt scaling lifts the early game while preserving the
  // late-game slope: cap 1 ≈ 0.25x, cap 10 ≈ 0.38x, cap 35 ≈ 0.71x, cap 70 = 1x.
  const rawRatio = Number.isFinite(currentCap) && currentCap > 0 ? currentCap / MAX_REALM_RANK : 0.01
  const capRatio = Math.max(0.25, Math.sqrt(Math.max(0, rawRatio)))
  const safeAbsorption = Math.max(0.1, Number.isFinite(qiAbsorption) ? qiAbsorption : 1)
  const safeRealmBonus = Math.max(0, Number.isFinite(realmBonus) ? realmBonus : 1)

  // Floor at 1: a completed task must always pay something (D1 min rolls
  // previously rounded to 0, consuming the task for nothing).
  return Math.max(1, Math.min(MAX_QI_REWARD, Math.floor(baseRoll * safeDifficulty * mult * safeRealmBonus * capRatio * safeAbsorption)))
}

export function calculateDropChance(difficulty: Difficulty, streak: number, luckBonus = 0): number {
  const safeDifficulty = clampDifficulty(difficulty)
  const safeStreak = safeCount(streak)
  const safeLuck = Math.max(0, Number.isFinite(luckBonus) ? luckBonus : 0)
  const difficultyBonus = safeDifficulty * DROP_DIFFICULTY_STEP
  return Math.min(DROP_BASE_CHANCE + difficultyBonus + dropStreakBonus(safeStreak) + safeLuck, DROP_MAX_CHANCE)
}

export function rollQiType(
  difficulty: Difficulty,
  streak: number,
  rng: () => number = Math.random,
  luckBonus = 0,
): QiTypeInfo | null {
  if (rollUnit(rng) > calculateDropChance(difficulty, streak, luckBonus)) return null

  const safeDifficulty = clampDifficulty(difficulty)
  const safeStreak = safeCount(streak)
  const rarityBonus = safeDifficulty >= 8 ? 5 : safeDifficulty >= 5 ? 2 : 0
  const streakBonus = safeStreak >= 100 ? 5 : safeStreak >= 30 ? 3 : safeStreak >= 15 ? 1 : 0

  const weights: Record<string, number> = {}
  for (const [rarity, base] of Object.entries(RARITY_WEIGHTS)) {
    weights[rarity] =
      base +
      (rarity === 'rare' || rarity === 'very_rare' ? rarityBonus : 0) +
      (rarity === 'transcendent' ? streakBonus + Math.floor(rarityBonus / 2) : 0) +
      (rarity === 'absolute' ? Math.floor(rarityBonus / 2) + (safeStreak >= 100 ? 2 : safeStreak >= 30 ? 1 : 0) : 0)
  }

  const totalWeight = Object.values(weights).reduce((a, b) => a + b, 0)
  let roll = rollUnit(rng) * totalWeight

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

  return candidates[Math.floor(rollUnit(rng) * candidates.length)]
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
  const safeStreak = safeCount(streakDays)
  if (lastCompletedDate === null) return { streakDays: safeStreak, broke: false }

  const safeGrace = safeCount(graceDays)
  const diffDays = utcDayNumber(now) - utcDayNumber(lastCompletedDate)

  if (diffDays <= 1) return { streakDays: safeStreak, broke: false }
  if (diffDays <= 1 + safeGrace) return { streakDays: safeStreak, broke: false }
  return { streakDays: 0, broke: true }
}
