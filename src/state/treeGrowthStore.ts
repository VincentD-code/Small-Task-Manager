import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import {
  advanceTreeToStage,
  createNewTree,
  GROVE_SPECIES,
  MAX_GROWTH_STAGE,
  SCA_STEPS_PER_GROWTH,
  type TreeGrowthState,
} from '../engine/tree-growth'
import type { TaskFruit } from '../engine/fruits'
import { carryOver, clampCarry, growthPointsFor } from '../engine/fruits'
import { cleanReflection, sanitizeReflections } from '../domain/weekly'
import { sanitizeSeasonGoal, type SeasonGoal } from '../domain/season-goal'
import { isKnownSpecies } from '../engine/tree-growth'
import { sanitizeFruits } from '../domain/sanitize'
import { sanitizeUnlocked } from '../domain/species-unlocks'
import { STORE_SCHEMA_VERSION, asRecord, isNewerPersistedVersion, localStorageJSON, toFiniteNumber } from './persist'

/** Inner tree payload schema (distinct from the zustand persist version). */
export const TREE_SCHEMA_VERSION = 1

/**
 * Any registry id (live or legacy) stays valid so pre-pivot saves and
 * archives still render. Live growth keeps the season's species; new
 * seasons plant grove or a milestone-unlocked species (domain/species-unlocks).
 */
function sanitizeSpecies(id: unknown): string {
  if (id === GROVE_SPECIES) return GROVE_SPECIES
  if (isKnownSpecies(id)) return id
  return GROVE_SPECIES
}

// Well above the largest legit pool (yggdrasil: 380 crown + trunk guides +
// per-iteration drip across 10 stages of 8 steps).
const MAX_POINTS = 4000
// Legit grown trees hold hundreds of nodes; cap tampered saves before the
// O(nodes × points) growth loop.
const MAX_NODES = 5000
// Past seasons kept in the Grove.
const MAX_ARCHIVE = 12
/** Seasons kept after they leave the Grove (fruits only; tiny). */
const MAX_PAST_SEASONS = 1000

/**
 * Fill NaN `order` fields by BFS depth from the roots, capped at 3 the same
 * way live growth assigns them. Mutates and returns `nodes`. Shared by the
 * live-tree and Grove-archive sanitizers (archives predating v5 lack order).
 */
export function deriveMissingOrders<T extends { id: number; parentId: number | null; order: number }>(nodes: T[]): T[] {
  if (!nodes.some((n) => Number.isNaN(n.order))) return nodes
  const idSet = new Set(nodes.map((n) => n.id))
  const children = new Map<number, number[]>()
  for (const n of nodes) {
    if (n.parentId !== null && idSet.has(n.parentId)) {
      const list = children.get(n.parentId)
      if (list) list.push(n.id)
      else children.set(n.parentId, [n.id])
    }
  }
  const depth = new Map<number, number>()
  const queue: number[] = []
  for (const n of nodes) {
    if (n.parentId === null) {
      depth.set(n.id, 0)
      queue.push(n.id)
    }
  }
  for (let qi = 0; qi < queue.length; qi++) {
    const id = queue[qi]
    const d = depth.get(id) ?? 0
    for (const child of children.get(id) ?? []) {
      if (!depth.has(child)) {
        depth.set(child, d + 1)
        queue.push(child)
      }
    }
  }
  for (const n of nodes) {
    if (Number.isNaN(n.order)) n.order = Math.min(3, depth.get(n.id) ?? 3)
  }
  return nodes
}

/** Slim node snapshot for the Grove (no points, no area). */
function snapshotNodes(tree: TreeGrowthState): ArchivedTree['nodes'] {
  return tree.nodes.map((n) => ({ id: n.id, parentId: n.parentId, x: n.x, y: n.y, thickness: n.thickness, order: n.order }))
}

export function sanitizeTree(raw: unknown): TreeGrowthState | null {
  const r = asRecord(raw)
  if (!Array.isArray(r.nodes) || !Array.isArray(r.points)) return null
  // Refuse payloads from a newer inner-tree schema instead of misreading them.
  if (typeof r.version === 'number' && r.version > TREE_SCHEMA_VERSION) return null
  const species = sanitizeSpecies(r.species)
  const seenIds = new Set<number>()
  const rawNodes = (r.nodes as unknown[])
    .slice(0, MAX_NODES)
    .map((n) => {
      const nr = asRecord(n)
      const id = Math.floor(toFiniteNumber(nr.id, NaN))
      if (!Number.isInteger(id) || id < 0 || seenIds.has(id)) return null
      seenIds.add(id)
      const parentRaw = nr.parentId
      const parentId = parentRaw === null ? null : Math.floor(toFiniteNumber(parentRaw, NaN))
      if (parentId !== null && (!Number.isInteger(parentId) || parentId < 0)) return null
      const orderRaw = Math.floor(toFiniteNumber(nr.order, NaN))
      return {
        id,
        parentId,
        x: toFiniteNumber(nr.x, 50),
        y: toFiniteNumber(nr.y, 88),
        area: Math.max(0, toFiniteNumber(nr.area, 1)),
        thickness: Math.max(0.1, toFiniteNumber(nr.thickness, 1)),
        isTip: nr.isTip === true,
        // NaN marks legacy (pre-order) nodes for depth derivation below.
        order: Number.isInteger(orderRaw) ? Math.min(3, Math.max(0, orderRaw)) : NaN,
      }
    })
    .filter((n): n is TreeGrowthState['nodes'][number] => n !== null)
  if (rawNodes.length === 0) return null
  // Repair dangling parents (point to missing id or self) by re-rooting;
  // break parent cycles so updateThickness terminates with sane areas.
  const idSet = new Set(rawNodes.map((n) => n.id))
  for (const n of rawNodes) {
    if (n.parentId !== null && (!idSet.has(n.parentId) || n.parentId === n.id)) {
      n.parentId = null
    }
  }
  const byIdRep = new Map(rawNodes.map((n) => [n.id, n]))
  for (const n of rawNodes) {
    const seen = new Set<number>([n.id])
    let cur = n
    while (cur.parentId !== null) {
      if (seen.has(cur.parentId)) {
        n.parentId = null // break cycle at the start node
        break
      }
      seen.add(cur.parentId)
      const parent = byIdRep.get(cur.parentId)
      if (!parent) break
      cur = parent
    }
  }
  // Recompute tips from children so a tampered isTip flag can't hide leaves.
  const hasChild = new Set<number>()
  for (const n of rawNodes) {
    if (n.parentId !== null && idSet.has(n.parentId)) hasChild.add(n.parentId)
  }
  for (const n of rawNodes) n.isTip = !hasChild.has(n.id)
  // Legacy (pre-order) saves: derive branch orders from BFS depth.
  deriveMissingOrders(rawNodes)
  const nodes = rawNodes
  // Cap: legit trees hold a few hundred points; oversized arrays (tampered
  // saves) would freeze the O(nodes × points) growth loop.
  const points = (r.points as unknown[])
    .slice(0, MAX_POINTS)
    .map((p) => {
      const pr = asRecord(p)
      return {
        x: toFiniteNumber(pr.x, 50),
        y: toFiniteNumber(pr.y, 30),
        alive: pr.alive !== false,
        type: pr.type === 'trunk' ? 'trunk' as const : 'crown' as const,
      }
    })
    .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y))
  const growthStage = Math.min(MAX_GROWTH_STAGE, Math.max(0, Math.floor(toFiniteNumber(r.growthStage, 0))))
  // Recompute instead of trusting the flag: a stuck "grown" tree with stage 0
  // would softlock growth forever via growTree's early return. Grown means
  // stage-capped only — an empty pool is transient under the drip supply.
  const isFullyGrown = growthStage >= MAX_GROWTH_STAGE
  return {
    version: TREE_SCHEMA_VERSION,
    species,
    seed: Math.floor(toFiniteNumber(r.seed, 0)) >>> 0,
    rngCursor: Math.floor(toFiniteNumber(r.rngCursor, 0)) >>> 0,
    growthStage,
    maxGrowthStage: MAX_GROWTH_STAGE,
    isFullyGrown,
    nodes,
    points,
  }
}

function sanitizeArchive(raw: unknown): ArchivedTree[] {
  if (!Array.isArray(raw)) return []
  const out: ArchivedTree[] = []
  for (const e of raw.slice(0, MAX_ARCHIVE)) {
    const r = asRecord(e)
    if (!Array.isArray(r.nodes)) continue
    // Reindex sequentially so duplicate/missing ids can't collapse the
    // thumbnail's byId map; remap parent links by position.
    const rawList = (r.nodes as unknown[]).slice(0, MAX_NODES)
    const nodes = rawList
      .map((n, idx) => {
        const nr = asRecord(n)
        const parentRaw = nr.parentId
        const parentIdx =
          parentRaw === null
            ? null
            : Number.isInteger(parentRaw)
              ? Math.max(0, Math.min(rawList.length - 1, Math.floor(parentRaw as number)))
              : idx > 0
                ? idx - 1
                : null
        return {
          id: idx,
          parentId: parentIdx === null || parentIdx === idx ? (idx === 0 ? null : idx - 1) : parentIdx,
          x: toFiniteNumber(nr.x, 50),
          y: toFiniteNumber(nr.y, 88),
          thickness: Math.max(0.1, toFiniteNumber(nr.thickness, 1)),
          order: Number.isInteger(nr.order) ? Math.min(3, Math.max(0, nr.order as number)) : NaN,
        }
      })
      .filter((n) => Number.isFinite(n.x) && Number.isFinite(n.y))
    if (nodes.length === 0) continue
    // Ensure a single root: first node has no parent.
    nodes[0].parentId = null
    deriveMissingOrders(nodes)
    out.push({
      seed: Math.floor(toFiniteNumber(r.seed, 0)) >>> 0,
      generation: Math.max(0, Math.floor(toFiniteNumber(r.generation, 0))),
      species: sanitizeSpecies(r.species),
      fruits: sanitizeFruits(r.fruits),
      nodes,
      finalGrowthStage: Math.min(MAX_GROWTH_STAGE, Math.max(0, Math.floor(toFiniteNumber(r.finalGrowthStage, 0)))),
      archivedAt: toFiniteNumber(r.archivedAt, Date.now()),
      goal: sanitizeSeasonGoal(r.goal),
    })
  }
  return out
}

export interface ArchivedTree {
  seed: number
  generation: number
  species: string
  /** Season's completed-task fruits (empty for pre-pivot archives). */
  fruits: TaskFruit[]
  /** `order` = branch order 0–3 (persisted since schema v5; derived for older archives). */
  nodes: { id: number; parentId: number | null; x: number; y: number; thickness: number; order: number }[]
  finalGrowthStage: number
  archivedAt: number
  /** v12: the season's goal (name, end day), if it had one. */
  goal?: SeasonGoal | null
}

/**
 * A season that has left the Grove (only 12 are drawn): its fruits and
 * summary stay forever so statistics and achievements never lose history
 * (review I-D5, schema v8). Newest first, like the archive.
 */
export type PastSeason = Omit<ArchivedTree, 'seed' | 'nodes'>

/** Keep the Grove at MAX_ARCHIVE; overflow moves to pastSeasons without its branches. */
function retireOverflow(archive: ArchivedTree[], pastSeasons: PastSeason[]): { archive: ArchivedTree[]; pastSeasons: PastSeason[] } {
  if (archive.length <= MAX_ARCHIVE) return { archive, pastSeasons }
  const retired = archive.slice(MAX_ARCHIVE).map(({ generation, species, fruits, finalGrowthStage, archivedAt, goal }) => ({
    generation,
    species,
    fruits,
    finalGrowthStage,
    archivedAt,
    goal,
  }))
  return { archive: archive.slice(0, MAX_ARCHIVE), pastSeasons: [...retired, ...pastSeasons].slice(0, MAX_PAST_SEASONS) }
}

function sanitizePastSeasons(raw: unknown): PastSeason[] {
  if (!Array.isArray(raw)) return []
  const out: PastSeason[] = []
  for (const e of raw.slice(0, MAX_PAST_SEASONS)) {
    const r = asRecord(e)
    out.push({
      generation: Math.max(0, Math.floor(toFiniteNumber(r.generation, 0))),
      species: sanitizeSpecies(typeof r.species === 'string' ? r.species : GROVE_SPECIES),
      fruits: sanitizeFruits(r.fruits),
      finalGrowthStage: Math.min(MAX_GROWTH_STAGE, Math.max(0, Math.floor(toFiniteNumber(r.finalGrowthStage, 0)))),
      archivedAt: toFiniteNumber(r.archivedAt, 0),
      goal: sanitizeSeasonGoal(r.goal),
    })
  }
  return out
}

interface TreeGrowthStore {
  tree: TreeGrowthState | null
  archive: ArchivedTree[]
  /** Seasons older than the Grove's 12 (fruits + summary, no branches). */
  pastSeasons: PastSeason[]
  generation: number
  /** Species earned through milestones (monotonic; grove always). */
  unlockedSpecies: string[]
  /** v10: head start carried from the last season's overflow (0–CARRY_CAP). */
  carryPoints: number
  /** v11: one-line weekly reflections, keyed by the week's Monday. */
  reflections: Record<string, string>
  /** v12: the current season's goal (moves into the archive with it). */
  seasonGoal: SeasonGoal | null
  setSeasonGoal: (goal: SeasonGoal | null) => void
  setReflection: (weekKey: string, text: string) => void
  advance: (species: string, targetStage: number, stepsPerStage?: number) => void
  /** Manual season rollover: archive the grown tree + its fruits, plant fresh. */
  archiveAndReset: (newSpecies?: string, fruits?: TaskFruit[]) => void
  /**
   * Live growth path: grow the current season's tree (whatever species it
   * is) up to `targetStage`. No-op when already there.
   */
  grow: (targetStage: number, stepsPerStage?: number) => void
  /** Record milestone unlocks; returns the ids that are newly unlocked. */
  unlockSpecies: (ids: readonly string[]) => string[]
  /**
   * Seasonal rollover. `nextSpecies` must already be unlocked, otherwise the
   * new seed is a grove.
   */
  startNewSeason: (fruits?: TaskFruit[], nextSpecies?: string) => void
  clear: () => void
}

export const useTreeGrowthStore = create<TreeGrowthStore>()(
  persist(
    (set, get) => ({
      tree: null,
      archive: [],
      pastSeasons: [],
      generation: 0,
      unlockedSpecies: [GROVE_SPECIES],
      carryPoints: 0,
      reflections: {},
      seasonGoal: null,

      setSeasonGoal: (goal) => set({ seasonGoal: sanitizeSeasonGoal(goal) }),

      setReflection: (weekKey, text) => {
        const next = { ...get().reflections }
        const clean = cleanReflection(text)
        if (clean) next[weekKey] = clean
        else delete next[weekKey]
        set({ reflections: sanitizeReflections(next) })
      },

      grow: (targetStage, stepsPerStage = SCA_STEPS_PER_GROWTH) => {
        const { tree, advance } = get()
        if (tree && tree.growthStage >= targetStage) return
        advance(tree?.species ?? GROVE_SPECIES, targetStage, stepsPerStage)
      },

      unlockSpecies: (ids) => {
        const current = get().unlockedSpecies
        const next = sanitizeUnlocked([...current, ...ids])
        const added = next.filter((id) => !current.includes(id))
        if (added.length > 0) set({ unlockedSpecies: next })
        return added
      },

      advance: (species, targetStage, stepsPerStage = SCA_STEPS_PER_GROWTH) => {
        const safeSpecies = sanitizeSpecies(species)
        const safeTarget = Math.max(0, Math.min(MAX_GROWTH_STAGE, Math.floor(Number.isFinite(targetStage) ? targetStage : 0)))
        const { tree, archive, pastSeasons, generation } = get()
        // Species switch must not silently drop a grown tree: archive it so it
        // reaches the Grove instead of being dropped. No fruit snapshot here
        // (legacy/dev-only path — live growth never switches species);
        // seasons via archiveAndReset are the fruit-preserving path.
        if (tree && tree.species !== safeSpecies && tree.nodes.length > 1) {
          const nextArchive = [
            {
              seed: tree.seed,
              generation,
              species: sanitizeSpecies(tree.species),
              fruits: [] as TaskFruit[],
              nodes: snapshotNodes(tree),
              finalGrowthStage: tree.growthStage,
              archivedAt: Date.now(),
            },
            ...archive,
          ]
          const base = createNewTree(safeSpecies)
          const grown = advanceTreeToStage(base, safeTarget, stepsPerStage)
          set({ tree: grown.state, ...retireOverflow(nextArchive, pastSeasons), generation: generation + 1 })
          return
        }
        const base = tree && tree.species === safeSpecies ? tree : createNewTree(safeSpecies)
        const grown = advanceTreeToStage(base, safeTarget, stepsPerStage)
        set({ tree: grown.state })
      },

      archiveAndReset: (newSpecies = GROVE_SPECIES, fruits = []) => {
        const safeSpecies = sanitizeSpecies(newSpecies)
        const { tree, archive, pastSeasons, generation } = get()
        const nextArchive = [...archive]
        let archived = false

        if (tree && tree.nodes.length > 1) {
          nextArchive.unshift({
            seed: tree.seed,
            generation,
            species: sanitizeSpecies(tree.species),
            fruits: sanitizeFruits(fruits),
            nodes: snapshotNodes(tree),
            finalGrowthStage: tree.growthStage,
            archivedAt: Date.now(),
            goal: get().seasonGoal,
          })
          archived = true
        }

        // Only bump generation when something was actually archived; otherwise
        // seed-stage rollovers would inflate season numbers with no archive.
        set({
          tree: createNewTree(safeSpecies),
          ...retireOverflow(nextArchive, pastSeasons),
          generation: archived ? generation + 1 : generation,
          // The goal went with the archived season; a new season starts without one.
          seasonGoal: archived ? null : get().seasonGoal,
        })
      },

      startNewSeason: (fruits = [], nextSpecies = GROVE_SPECIES) => {
        const species = get().unlockedSpecies.includes(nextSpecies) ? nextSpecies : GROVE_SPECIES
        // Overflow past World Tree becomes the next season's head start.
        const carry = carryOver(growthPointsFor(fruits, get().carryPoints))
        get().archiveAndReset(species, fruits)
        set({ carryPoints: carry })
      },

      clear: () => set({ tree: null, archive: [], pastSeasons: [], generation: 0, unlockedSpecies: [GROVE_SPECIES], carryPoints: 0, reflections: {}, seasonGoal: null }),
    }),
    {
      name: 'tree-growth-store',
      storage: localStorageJSON(),
      version: STORE_SCHEMA_VERSION,
      // Full tree (nodes + attraction points with alive flags) is required to
      // continue SCA growth deterministically; archive entries are already slim
      // (nodes only, no points) and capped at MAX_ARCHIVE.
      partialize: (s) => ({ tree: s.tree, archive: s.archive, pastSeasons: s.pastSeasons, generation: s.generation, unlockedSpecies: s.unlockedSpecies, carryPoints: s.carryPoints, reflections: s.reflections, seasonGoal: s.seasonGoal }),
      migrate: (persisted, version) => {
        // Newer backup into older app: refuse instead of parsing unknowns.
        if (isNewerPersistedVersion(version)) return { tree: null, archive: [], pastSeasons: [], generation: 0, unlockedSpecies: [GROVE_SPECIES], carryPoints: 0, reflections: {}, seasonGoal: null } as unknown as TreeGrowthStore
        const r = asRecord(persisted)
        return {
          tree: r.tree ? sanitizeTree(r.tree) : null,
          archive: sanitizeArchive(r.archive),
          // v8: seasons beyond the Grove keep their fruits (none before).
          pastSeasons: sanitizePastSeasons(r.pastSeasons),
          generation: Math.max(0, Math.floor(toFiniteNumber(r.generation, 0))),
          unlockedSpecies: sanitizeUnlocked(r.unlockedSpecies),
          // v10: overflow carry (none before).
          carryPoints: clampCarry(r.carryPoints),
          // v11: weekly reflections (none before).
          reflections: sanitizeReflections(r.reflections),
          // v12: season goals (none before; archive entries sanitize theirs).
          seasonGoal: sanitizeSeasonGoal(r.seasonGoal),
        } as unknown as TreeGrowthStore
      },
    },
  ),
)