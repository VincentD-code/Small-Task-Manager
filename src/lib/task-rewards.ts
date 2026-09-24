import { calculateQiReward } from '../engine/qi'
import type { Difficulty } from '../types'

export interface TaskRewardInput {
  difficulty: Difficulty
  /** Post-completion streak (use previewNextStreak), not the stored count. */
  streak: number
  realmRank: number
  currentCap: number
  /** Effective levels: upgrades + species bonus (may be negative, floored inside). */
  qiAbsorptionLevel: number
  difficultyBonusLevel: number
  flowMult: number
}

/**
 * Single shared task→Qi computation for both the completion handler and the
 * per-card preview. One formula, one RNG call site per invocation — the toast
 * can never disagree with a same-roll preview.
 */
export function computeTaskReward(input: TaskRewardInput, rng: () => number = Math.random): number {
  const absorption = Math.max(0.1, 1 + 0.05 * input.qiAbsorptionLevel)
  const diffBonus = input.difficulty >= 8
    ? 1 + 0.03 * Math.max(0, input.difficultyBonusLevel)
    : 1
  const realmBonus = 1 + input.realmRank * 0.02
  return Math.floor(
    calculateQiReward(input.difficulty, input.streak, realmBonus, input.currentCap, absorption, rng) *
    diffBonus *
    input.flowMult,
  )
}
