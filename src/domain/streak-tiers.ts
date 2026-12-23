/**
 * Streak tiers (review I-G4): names for how long a task's streak has run.
 * Cosmetic only: no points, no currencies.
 */
export interface StreakTier {
  name: string
  /** Days a streak needs for this tier. */
  min: number
}

export const STREAK_TIERS: readonly StreakTier[] = [
  { name: 'Fresh', min: 1 },
  { name: 'Warming up', min: 5 },
  { name: 'Committed', min: 15 },
  { name: 'Rooted', min: 30 },
  { name: 'Legendary', min: 100 },
]

/** The tier a streak has reached (null below 1). */
export function streakTier(count: number): StreakTier | null {
  let tier: StreakTier | null = null
  for (const t of STREAK_TIERS) if (count >= t.min) tier = t
  return tier
}

/** The next tier and the days still needed (null at Legendary). */
export function nextStreakTier(count: number): { tier: StreakTier; daysLeft: number } | null {
  const next = STREAK_TIERS.find((t) => t.min > count)
  return next ? { tier: next, daysLeft: next.min - Math.max(0, Math.floor(count)) } : null
}

/** "12 days · Warming up — 3 more for Committed" style tooltip text. */
export function streakTitle(count: number): string {
  const tier = streakTier(count)
  const next = nextStreakTier(count)
  const head = `${count}-day streak${tier ? ` · ${tier.name}` : ''}`
  return next ? `${head} — ${next.daysLeft} more ${next.daysLeft === 1 ? 'day' : 'days'} for ${next.tier.name}` : `${head} — the highest tier`
}
