/**
 * Gentle wilt (review I-G7): overdue tasks make the live tree's leaves
 * droop a little; finishing or rescheduling them brings it back. Never
 * punishes: no points lost, nothing removed, the tree never shrinks.
 * Five or more overdue tasks is the most it gets.
 */
export const FULL_WILT_AT = 5

export function wiltLevel(overdueCount: number): number {
  if (!Number.isFinite(overdueCount) || overdueCount <= 0) return 0
  return Math.min(1, overdueCount / FULL_WILT_AT)
}
