import { dayDiff, isDayKey } from './dates'

/**
 * A season tied to a goal (review I-G3): a name ("Exam block GEE") and an
 * optional end day. Labels only; nothing ends a season automatically.
 */
export interface SeasonGoal {
  name: string
  /** Local day key, or null for no end date. */
  endDay: string | null
}

export const MAX_GOAL_NAME = 60

/** A clean goal, or null when there is nothing to keep. */
export function sanitizeSeasonGoal(raw: unknown): SeasonGoal | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const name = typeof r.name === 'string' ? r.name.replace(/\s+/g, ' ').trim().slice(0, MAX_GOAL_NAME) : ''
  const endDay = isDayKey(r.endDay) ? r.endDay : null
  return name || endDay ? { name, endDay } : null
}

/** "Season 3 · Exam block GEE" (or just "Season 3"). */
export function seasonTitle(generation: number, goal: SeasonGoal | null | undefined): string {
  const base = `Season ${generation + 1}`
  return goal?.name ? `${base} · ${goal.name}` : base
}

/** "ends in 5 days" / "ends today" / "ended 2 days ago" (null without an end day). */
export function goalCountdown(goal: SeasonGoal | null | undefined, today: string): string | null {
  if (!goal?.endDay) return null
  const d = dayDiff(today, goal.endDay)
  if (d === 0) return 'ends today'
  if (d === 1) return 'ends tomorrow'
  if (d > 1) return `ends in ${d} days`
  return d === -1 ? 'ended yesterday' : `ended ${-d} days ago`
}
