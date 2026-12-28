import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { TaskFruit } from '../domain/types'
import { carryOver, clampCarry, growthPointsFor, MAX_TREE_STAGE, pointsForStage, stageForPoints } from '../engine/fruits'
import { GROVE_SPECIES, isKnownSpecies } from '../engine/pixel/recipes'
import { makeSeed } from '../engine/rng'
import { cleanReflection, sanitizeReflections } from '../domain/weekly'
import { sanitizeSeasonGoal, type SeasonGoal } from '../domain/season-goal'
import { sanitizeFruits } from '../domain/sanitize'
import { sanitizeUnlocked } from '../domain/species-unlocks'
import { DEFAULT_SCENE_ID, sanitizeScene, sanitizeSceneUnlocks } from '../domain/scene-unlocks'
import { STORE_SCHEMA_VERSION, asRecord, isNewerPersistedVersion, localStorageJSON, toFiniteNumber } from './persist'

/** Growth points of a finished World Tree; the tree is fully drawn there. */
const FULL_POINTS = pointsForStage(MAX_TREE_STAGE)

/**
 * The live tree (v13). Species and seed fix its whole shape; `grownPoints` is
 * how far it has grown (0–100). It rises only, so un-completing a task takes its
 * fruit but never the branches; the one exception is `shrinkBy`.
 */
export interface TreeState {
  species: string
  seed: number
  grownPoints: number
}

/**
 * Any known id (live or legacy) stays valid so pre-pivot saves and
 * archives still render. Live growth keeps the season's species; new
 * seasons plant grove or a milestone-unlocked species (domain/species-unlocks).
 */
function sanitizeSpecies(id: unknown): string {
  return isKnownSpecies(id) ? id : GROVE_SPECIES
}

// Seasons the Grove always draws; older ones on request.
const MAX_ARCHIVE = 12
/** Seasons kept after they leave the Grove (each is tiny besides its fruits). */
const MAX_PAST_SEASONS = 1000

const clampPoints = (v: unknown) => Math.max(0, Math.min(FULL_POINTS, toFiniteNumber(v, 0)))
const clampStage = (v: unknown) => Math.min(MAX_TREE_STAGE, Math.max(0, Math.floor(toFiniteNumber(v, 0))))
const clampSeed = (v: unknown) => Math.floor(toFiniteNumber(v, 0)) >>> 0

function plant(species: string): TreeState {
  return { species: sanitizeSpecies(species), seed: makeSeed(), grownPoints: 0 }
}

/**
 * Repair a saved live tree. Before v13 it held a node skeleton and a stage;
 * the stage's threshold says how far it had grown (its fruits, in their own
 * store, add the rest the next time it grows).
 */
export function sanitizeTree(raw: unknown): TreeState | null {
  const r = asRecord(raw)
  if (typeof r.seed !== 'number' || !Number.isFinite(r.seed)) return null
  return {
    species: sanitizeSpecies(r.species),
    seed: clampSeed(r.seed),
    grownPoints: Math.max(clampPoints(r.grownPoints), pointsForStage(clampStage(r.growthStage))),
  }
}

function sanitizeSeason(r: Record<string, unknown>, archivedAt: number): PastSeason {
  return {
    generation: Math.max(0, Math.floor(toFiniteNumber(r.generation, 0))),
    species: sanitizeSpecies(r.species),
    fruits: sanitizeFruits(r.fruits),
    finalGrowthStage: clampStage(r.finalGrowthStage),
    archivedAt: toFiniteNumber(r.archivedAt, archivedAt),
    goal: sanitizeSeasonGoal(r.goal),
  }
}

/** What is needed to draw a season's tree again. */
function sanitizeSeasonTree(r: Record<string, unknown>, season: PastSeason): Pick<ArchivedTree, TreeField> {
  const carry = clampCarry(r.carry)
  return {
    seed: clampSeed(r.seed),
    // Before v13: what its fruits earned, at least its final stage's points.
    finalPoints: Math.max(clampPoints(r.finalPoints), clampPoints(growthPointsFor(season.fruits, carry)), pointsForStage(season.finalGrowthStage)),
    carry,
    scene: sanitizeScene(r.scene),
  }
}

function sanitizeArchive(raw: unknown): ArchivedTree[] {
  if (!Array.isArray(raw)) return []
  const out: ArchivedTree[] = []
  for (const e of raw.slice(0, MAX_ARCHIVE)) {
    const r = asRecord(e)
    if (typeof r.seed !== 'number' && !Array.isArray(r.nodes)) continue
    const season = sanitizeSeason(r, Date.now())
    out.push({ ...season, ...sanitizeSeasonTree(r, season) })
  }
  return out
}

export interface ArchivedTree {
  seed: number
  generation: number
  species: string
  /** Season's completed-task fruits (empty for pre-pivot archives). */
  fruits: TaskFruit[]
  /** v13: how far the tree had grown (0–100). */
  finalPoints: number
  /** v13: head start the season began with (0 when unknown); fruits hang by it. */
  carry: number
  finalGrowthStage: number
  archivedAt: number
  /** v14: the background the season ended in. */
  scene: string
  /** v12: the season's goal (name, end day), if it had one. */
  goal?: SeasonGoal | null
}

type TreeField = 'seed' | 'finalPoints' | 'carry' | 'scene'

/**
 * A season that has left the Grove's newest 12: it stays forever, so
 * statistics and achievements never lose history (review I-D5, schema v8).
 * Since v16 it keeps its tree too; seasons that left before have none.
 * Newest first, like the archive.
 */
export type PastSeason = Omit<ArchivedTree, TreeField> & Partial<Pick<ArchivedTree, TreeField>>

/** Whether a past season can still be drawn (it left the Grove in v16 or later). */
export const hasTree = (season: PastSeason): season is ArchivedTree => season.seed !== undefined

/** Keep the Grove at MAX_ARCHIVE; overflow moves to pastSeasons, tree included. */
function retireOverflow(archive: ArchivedTree[], pastSeasons: PastSeason[]): { archive: ArchivedTree[]; pastSeasons: PastSeason[] } {
  if (archive.length <= MAX_ARCHIVE) return { archive, pastSeasons }
  return { archive: archive.slice(0, MAX_ARCHIVE), pastSeasons: [...archive.slice(MAX_ARCHIVE), ...pastSeasons].slice(0, MAX_PAST_SEASONS) }
}

function sanitizePastSeasons(raw: unknown): PastSeason[] {
  if (!Array.isArray(raw)) return []
  const out: PastSeason[] = []
  for (const e of raw.slice(0, MAX_PAST_SEASONS)) {
    const r = asRecord(e)
    const season = sanitizeSeason(r, 0)
    // v16: the tree, when the season still had one. Never invent a seed.
    const drawable = typeof r.seed === 'number' && Number.isFinite(r.seed)
    out.push(drawable ? { ...season, ...sanitizeSeasonTree(r, season) } : season)
  }
  return out
}

interface TreeGrowthStore {
  tree: TreeState | null
  archive: ArchivedTree[]
  /** Seasons older than the Grove's 12 (with their tree since v16). */
  pastSeasons: PastSeason[]
  generation: number
  /** Species earned through milestones (monotonic; grove always). */
  unlockedSpecies: string[]
  /** v14: the background behind the live tree (always an unlocked one). */
  scene: string
  /** v14: backgrounds earned through milestones (monotonic; the meadow always). */
  unlockedScenes: string[]
  /** v10: head start carried from the last season's overflow (0–CARRY_CAP). */
  carryPoints: number
  /** v11: one-line weekly reflections, keyed by the week's Monday. */
  reflections: Record<string, string>
  /** v12: the current season's goal (moves into the archive with it). */
  seasonGoal: SeasonGoal | null
  setSeasonGoal: (goal: SeasonGoal | null) => void
  /** Name a past season, wherever it is kept; '' takes the name off. */
  renameSeason: (season: Pick<PastSeason, 'generation' | 'archivedAt'>, name: string) => void
  setReflection: (weekKey: string, text: string) => void
  /** Manual season rollover: archive the grown tree + its fruits, plant fresh. */
  archiveAndReset: (newSpecies?: string, fruits?: TaskFruit[]) => void
  /**
   * Grow the current season's tree to `points` (planting a grove first if
   * there is none). Never shrinks; no-op when already there.
   */
  grow: (points: number) => void
  /** The user deleted finished work together with its growth: the only way a tree gets smaller. */
  shrinkBy: (points: number) => void
  /** Record milestone unlocks; returns the ids that are newly unlocked. */
  unlockSpecies: (ids: readonly string[]) => string[]
  /** Record background unlocks; returns the ids that are newly unlocked. */
  unlockScenes: (ids: readonly string[]) => string[]
  /** Show another background; ignored while it is locked. */
  setScene: (scene: string) => void
  /**
   * Seasonal rollover. `nextSpecies` must already be unlocked, otherwise the
   * new seed is a grove. `points` is what the season earned (its fruits, unless given).
   */
  startNewSeason: (fruits?: TaskFruit[], nextSpecies?: string, points?: number) => void
  clear: () => void
}

/** The saved trees, repaired (on every load, whatever version wrote them). */
function readSaved(persisted: unknown) {
  const r = asRecord(persisted)
  const unlockedScenes = sanitizeSceneUnlocks(r.unlockedScenes)
  const scene = sanitizeScene(r.scene)
  return {
    tree: r.tree ? sanitizeTree(r.tree) : null,
    archive: sanitizeArchive(r.archive),
    // v8: seasons beyond the Grove keep their fruits (none before); v16: and their tree.
    pastSeasons: sanitizePastSeasons(r.pastSeasons),
    generation: Math.max(0, Math.floor(toFiniteNumber(r.generation, 0))),
    unlockedSpecies: sanitizeUnlocked(r.unlockedSpecies),
    // v14: backgrounds (the meadow before; UnlockWatcher adds what history has earned).
    scene: unlockedScenes.includes(scene) ? scene : DEFAULT_SCENE_ID,
    unlockedScenes,
    // v10: overflow carry (none before).
    carryPoints: clampCarry(r.carryPoints),
    // v11: weekly reflections (none before).
    reflections: sanitizeReflections(r.reflections),
    // v12: season goals (none before; archive entries sanitize theirs).
    seasonGoal: sanitizeSeasonGoal(r.seasonGoal),
  }
}

export const useTreeGrowthStore = create<TreeGrowthStore>()(
  persist(
    (set, get) => ({
      tree: null,
      archive: [],
      pastSeasons: [],
      generation: 0,
      unlockedSpecies: [GROVE_SPECIES],
      scene: DEFAULT_SCENE_ID,
      unlockedScenes: [DEFAULT_SCENE_ID],
      carryPoints: 0,
      reflections: {},
      seasonGoal: null,

      setSeasonGoal: (goal) => set({ seasonGoal: sanitizeSeasonGoal(goal) }),

      renameSeason: ({ generation, archivedAt }, name) => {
        const named = <T extends PastSeason>(s: T): T =>
          s.generation === generation && s.archivedAt === archivedAt ? { ...s, goal: sanitizeSeasonGoal({ name, endDay: s.goal?.endDay ?? null }) } : s
        set({ archive: get().archive.map(named), pastSeasons: get().pastSeasons.map(named) })
      },

      setReflection: (weekKey, text) => {
        const next = { ...get().reflections }
        const clean = cleanReflection(text)
        if (clean) next[weekKey] = clean
        else delete next[weekKey]
        set({ reflections: sanitizeReflections(next) })
      },

      grow: (points) => {
        const tree = get().tree
        const base = tree ?? plant(GROVE_SPECIES)
        const grownPoints = Math.max(base.grownPoints, clampPoints(points))
        if (tree && grownPoints === tree.grownPoints) return
        set({ tree: { ...base, grownPoints } })
      },

      shrinkBy: (points) => {
        const tree = get().tree
        if (tree && points > 0) set({ tree: { ...tree, grownPoints: clampPoints(tree.grownPoints - points) } })
      },

      unlockSpecies: (ids) => {
        const current = get().unlockedSpecies
        const next = sanitizeUnlocked([...current, ...ids])
        const added = next.filter((id) => !current.includes(id))
        if (added.length > 0) set({ unlockedSpecies: next })
        return added
      },

      unlockScenes: (ids) => {
        const current = get().unlockedScenes
        const next = sanitizeSceneUnlocks([...current, ...ids])
        const added = next.filter((id) => !current.includes(id))
        if (added.length > 0) set({ unlockedScenes: next })
        return added
      },

      setScene: (scene) => {
        if (get().unlockedScenes.includes(scene)) set({ scene })
      },

      archiveAndReset: (newSpecies = GROVE_SPECIES, fruits = []) => {
        const { tree, archive, pastSeasons, generation, carryPoints, seasonGoal, scene } = get()
        const finalPoints = tree ? Math.max(tree.grownPoints, clampPoints(growthPointsFor(fruits, carryPoints))) : 0
        // A seed that never sprouted is replanted, not archived: otherwise
        // rollovers would inflate season numbers with no archive.
        if (!tree || finalPoints < 1) {
          set({ tree: plant(newSpecies) })
          return
        }
        const entry: ArchivedTree = {
          seed: tree.seed,
          generation,
          species: tree.species,
          fruits: sanitizeFruits(fruits),
          finalPoints,
          carry: carryPoints,
          finalGrowthStage: stageForPoints(finalPoints),
          archivedAt: Date.now(),
          scene,
          goal: seasonGoal,
        }
        set({
          tree: plant(newSpecies),
          ...retireOverflow([entry, ...archive], pastSeasons),
          generation: generation + 1,
          // The goal went with the archived season; a new season starts without one.
          seasonGoal: null,
        })
      },

      startNewSeason: (fruits = [], nextSpecies = GROVE_SPECIES, points = growthPointsFor(fruits, get().carryPoints)) => {
        const species = get().unlockedSpecies.includes(nextSpecies) ? nextSpecies : GROVE_SPECIES
        // Overflow past World Tree becomes the next season's head start.
        const carry = carryOver(points)
        get().archiveAndReset(species, fruits)
        set({ carryPoints: carry })
      },

      clear: () => set({ tree: null, archive: [], pastSeasons: [], generation: 0, unlockedSpecies: [GROVE_SPECIES], scene: DEFAULT_SCENE_ID, unlockedScenes: [DEFAULT_SCENE_ID], carryPoints: 0, reflections: {}, seasonGoal: null }),
    }),
    {
      name: 'tree-growth-store',
      storage: localStorageJSON(),
      version: STORE_SCHEMA_VERSION,
      partialize: (s) => ({ tree: s.tree, archive: s.archive, pastSeasons: s.pastSeasons, generation: s.generation, unlockedSpecies: s.unlockedSpecies, scene: s.scene, unlockedScenes: s.unlockedScenes, carryPoints: s.carryPoints, reflections: s.reflections, seasonGoal: s.seasonGoal }),
      migrate: (persisted, version) => {
        // Newer backup into older app: refuse instead of parsing unknowns.
        if (isNewerPersistedVersion(version)) return { tree: null, archive: [], pastSeasons: [], generation: 0, unlockedSpecies: [GROVE_SPECIES], scene: DEFAULT_SCENE_ID, unlockedScenes: [DEFAULT_SCENE_ID], carryPoints: 0, reflections: {}, seasonGoal: null } as unknown as TreeGrowthStore
        return readSaved(persisted) as unknown as TreeGrowthStore
      },
      merge: (persisted, current) => (persisted === undefined ? current : { ...current, ...readSaved(persisted) }),
    },
  ),
)