import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import {
  advanceTreeToStage,
  createNewTree,
  MAX_GROWTH_STAGE,
  SCA_STEPS_PER_GROWTH,
  type TreeGrowthState,
} from '../engine/tree-growth'
import { useRebirthStore } from './rebirthStore'
import { isValidSpeciesId } from '../lib/species'
import { asRecord, localStorageJSON, toFiniteNumber } from './persist'

function sanitizeSpecies(id: unknown): string {
  return typeof id === 'string' && isValidSpeciesId(id) ? id : 'oak'
}

// Well above the largest legit canopy (yggdrasil: 380 crown + trunk guides).
const MAX_POINTS = 2000

export function sanitizeTree(raw: unknown): TreeGrowthState | null {
  const r = asRecord(raw)
  if (!Array.isArray(r.nodes) || !Array.isArray(r.points)) return null
  const species = sanitizeSpecies(r.species)
  const nodes = (r.nodes as unknown[])
    .map((n) => {
      const nr = asRecord(n)
      const id = Math.floor(toFiniteNumber(nr.id, NaN))
      if (!Number.isInteger(id) || id < 0) return null
      const parentRaw = nr.parentId
      const parentId = parentRaw === null ? null : Math.floor(toFiniteNumber(parentRaw, NaN))
      if (parentId !== null && (!Number.isInteger(parentId) || parentId < 0)) return null
      return {
        id,
        parentId,
        x: toFiniteNumber(nr.x, 50),
        y: toFiniteNumber(nr.y, 88),
        area: Math.max(0, toFiniteNumber(nr.area, 1)),
        thickness: Math.max(0.1, toFiniteNumber(nr.thickness, 1)),
        isTip: nr.isTip === true,
      }
    })
    .filter((n): n is TreeGrowthState['nodes'][number] => n !== null)
  if (nodes.length === 0) return null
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
  // would softlock growth forever via growTree's early return.
  const aliveCount = points.filter((p) => p.alive).length
  const isFullyGrown = growthStage >= MAX_GROWTH_STAGE || (aliveCount === 0 && nodes.length > 1)
  return {
    version: 1,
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
    const nodes = (r.nodes as unknown[])
      .map((n, idx) => {
        const nr = asRecord(n)
        const id = Number.isInteger(nr.id) ? (nr.id as number) : idx
        const parentRaw = nr.parentId
        const parentId = parentRaw === null ? null : Number.isInteger(parentRaw) ? (parentRaw as number) : idx > 0 ? idx - 1 : null
        return {
          id: Math.max(0, Math.floor(id)),
          parentId: parentId === null ? null : Math.max(0, Math.floor(parentId)),
          x: toFiniteNumber(nr.x, 50),
          y: toFiniteNumber(nr.y, 88),
          thickness: Math.max(0.1, toFiniteNumber(nr.thickness, 1)),
        }
      })
      .filter((n) => Number.isFinite(n.x) && Number.isFinite(n.y))
    if (nodes.length === 0) continue
    out.push({
      seed: Math.floor(toFiniteNumber(r.seed, 0)) >>> 0,
      generation: Math.max(0, Math.floor(toFiniteNumber(r.generation, 0))),
      species: sanitizeSpecies(r.species),
      mutations: Array.isArray(r.mutations) ? r.mutations.filter((m): m is string => typeof m === 'string') : [],
      nodes,
      finalGrowthStage: Math.min(MAX_GROWTH_STAGE, Math.max(0, Math.floor(toFiniteNumber(r.finalGrowthStage, 0)))),
      archivedAt: toFiniteNumber(r.archivedAt, Date.now()),
    })
  }
  return out
}

export interface ArchivedTree {
  seed: number
  generation: number
  species: string
  mutations: string[]
  nodes: { id: number; parentId: number | null; x: number; y: number; thickness: number }[]
  finalGrowthStage: number
  archivedAt: number
}

interface TreeGrowthStore {
  tree: TreeGrowthState | null
  archive: ArchivedTree[]
  generation: number
  advance: (species: string, targetStage: number, stepsPerStage?: number) => void
  archiveAndReset: (newSpecies: string) => void
  clear: () => void
}

const MAX_ARCHIVE = 12

export const useTreeGrowthStore = create<TreeGrowthStore>()(
  persist(
    (set, get) => ({
      tree: null,
      archive: [],
      generation: 0,

      advance: (species, targetStage, stepsPerStage = SCA_STEPS_PER_GROWTH) => {
        const safeSpecies = sanitizeSpecies(species)
        const safeTarget = Math.max(0, Math.min(10, Math.floor(targetStage)))
        const { tree } = get()
        const base = tree && tree.species === safeSpecies ? tree : createNewTree(safeSpecies)
        const grown = advanceTreeToStage(base, safeTarget, stepsPerStage)
        set({ tree: grown.state })
      },

      archiveAndReset: (newSpecies) => {
        const safeSpecies = sanitizeSpecies(newSpecies)
        const { tree, archive, generation } = get()
        const nextArchive = [...archive]

        if (tree && tree.nodes.length > 1) {
          const mutations = useRebirthStore.getState().currentMutations
          nextArchive.unshift({
            seed: tree.seed,
            generation,
            species: sanitizeSpecies(tree.species),
            mutations: mutations.map((m) => `${m.id}:${m.tier}`),
            nodes: tree.nodes.map((n) => ({
              id: n.id,
              parentId: n.parentId,
              x: n.x,
              y: n.y,
              thickness: n.thickness,
            })),
            finalGrowthStage: tree.growthStage,
            archivedAt: Date.now(),
          })
          if (nextArchive.length > MAX_ARCHIVE) nextArchive.length = MAX_ARCHIVE
        }

        set({ tree: createNewTree(safeSpecies), archive: nextArchive, generation: generation + 1 })
      },

      clear: () => set({ tree: null, archive: [], generation: 0 }),
    }),
    {
      name: 'tree-growth-store',
      storage: localStorageJSON(),
      version: 2,
      // Full tree (nodes + attraction points with alive flags) is required to
      // continue SCA growth deterministically; archive entries are already slim
      // (nodes only, no points) and capped at MAX_ARCHIVE.
      partialize: (s) => ({ tree: s.tree, archive: s.archive, generation: s.generation }),
      migrate: (persisted) => {
        const r = asRecord(persisted)
        return {
          tree: r.tree ? sanitizeTree(r.tree) : null,
          archive: sanitizeArchive(r.archive),
          generation: Math.max(0, Math.floor(toFiniteNumber(r.generation, 0))),
        } as TreeGrowthStore
      },
    },
  ),
)