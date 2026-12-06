/**
 * Species unlocked through milestones (decision 2026-12-06: unlock, not free
 * pick). Pure: progress is derived from season history, and the tree store
 * keeps the union of everything ever unlocked (the Grove archive is capped
 * at 12 seasons, so an earned species must never be lost when an old
 * season ages out).
 *
 * Every species here has a full row in SPECIES_CANOPY (engine) — `oak`,
 * `bamboo`, `bonsai`, `ginseng` and `lotus` stay render-only legacy ids.
 */

export interface SeasonSummary {
  /** Final (archived) or current canopy stage, 0–10. */
  stage: number
  fruits: readonly { difficulty: number }[]
}

export interface UnlockContext {
  /** Monotonic season counter (tree store `generation`). */
  seasonsArchived: number
  /** Archived seasons plus the current one. */
  seasons: readonly SeasonSummary[]
}

export interface SpeciesMilestone {
  species: string
  name: string
  /** Human-readable goal, shown on locked species. */
  milestone: string
  goal: number
  progress: (ctx: UnlockContext) => number
}

const WORLD_TREE_STAGE = 10
const maxOf = (xs: number[]): number => xs.reduce((m, x) => Math.max(m, x), 0)
const fruitsPerSeason = (ctx: UnlockContext) => ctx.seasons.map((s) => s.fruits.length)
const stages = (ctx: UnlockContext) => ctx.seasons.map((s) => s.stage)

/** Ordered roughly by difficulty — this is also the picker order. */
export const SPECIES_LADDER: readonly SpeciesMilestone[] = [
  { species: 'grove', name: 'Grove', milestone: 'Your first tree', goal: 0, progress: () => 0 },
  { species: 'maple', name: 'Maple', milestone: 'Archive your first season', goal: 1, progress: (c) => c.seasonsArchived },
  { species: 'willow', name: 'Willow', milestone: 'Root 25 fruits in one season', goal: 25, progress: (c) => maxOf(fruitsPerSeason(c)) },
  { species: 'pine', name: 'Pine', milestone: 'Reach canopy stage 6', goal: 6, progress: (c) => maxOf(stages(c)) },
  {
    species: 'cherry_blossom',
    name: 'Cherry Blossom',
    milestone: 'Root 5 Violet or Radiant fruits (difficulty 9–10) in one season',
    goal: 5,
    progress: (c) => maxOf(c.seasons.map((s) => s.fruits.filter((f) => f.difficulty >= 9).length)),
  },
  { species: 'juniper', name: 'Juniper', milestone: 'Archive 3 seasons', goal: 3, progress: (c) => c.seasonsArchived },
  { species: 'redwood', name: 'Redwood', milestone: 'Grow a World Tree (stage 10)', goal: WORLD_TREE_STAGE, progress: (c) => maxOf(stages(c)) },
  {
    species: 'baobab',
    name: 'Baobab',
    milestone: 'Root 150 fruits across your seasons',
    goal: 150,
    progress: (c) => fruitsPerSeason(c).reduce((a, b) => a + b, 0),
  },
  {
    species: 'sakura',
    name: 'Sakura',
    milestone: 'Grow World Trees in 3 seasons',
    goal: 3,
    progress: (c) => stages(c).filter((s) => s >= WORLD_TREE_STAGE).length,
  },
  {
    species: 'yggdrasil',
    name: 'Yggdrasil',
    milestone: 'Grow World Trees in 6 seasons',
    goal: 6,
    progress: (c) => stages(c).filter((s) => s >= WORLD_TREE_STAGE).length,
  },
]

export const UNLOCKABLE_SPECIES: ReadonlySet<string> = new Set(SPECIES_LADDER.map((m) => m.species))

export function speciesName(id: string): string {
  return SPECIES_LADDER.find((m) => m.species === id)?.name ?? id.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase())
}

/** Species whose milestone is met by this history (grove always). */
export function evaluateUnlocks(ctx: UnlockContext): string[] {
  return SPECIES_LADDER.filter((m) => m.progress(ctx) >= m.goal).map((m) => m.species)
}

export interface SpeciesStatus {
  species: string
  name: string
  milestone: string
  unlocked: boolean
  /** Clamped to goal, for "3 / 25" displays. */
  value: number
  goal: number
}

export function speciesStatuses(ctx: UnlockContext, unlocked: ReadonlySet<string>): SpeciesStatus[] {
  return SPECIES_LADDER.map((m) => {
    const isUnlocked = unlocked.has(m.species) || m.progress(ctx) >= m.goal
    return {
      species: m.species,
      name: m.name,
      milestone: m.milestone,
      unlocked: isUnlocked,
      value: isUnlocked ? m.goal : Math.min(m.goal, Math.max(0, Math.floor(m.progress(ctx)))),
      goal: m.goal,
    }
  })
}

/** Sanitize a persisted unlock list: known ids only, deduped, grove always first. */
export function sanitizeUnlocked(raw: unknown): string[] {
  const ids = Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string' && UNLOCKABLE_SPECIES.has(x)) : []
  return SPECIES_LADDER.map((m) => m.species).filter((id) => id === 'grove' || ids.includes(id))
}

/** Build the unlock context from store state (archive + current season). */
export function unlockContextFrom(
  archive: readonly { finalGrowthStage: number; fruits?: readonly { difficulty: number }[] }[],
  generation: number,
  current: { stage: number; fruits: readonly { difficulty: number }[] } | null,
): UnlockContext {
  const seasons: SeasonSummary[] = archive.map((a) => ({ stage: a.finalGrowthStage, fruits: a.fruits ?? [] }))
  if (current) seasons.push(current)
  return { seasonsArchived: Math.max(generation, archive.length), seasons }
}
