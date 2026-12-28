import { useMemo } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { growthPointsFor, stageForPoints } from '../engine/fruits'
import { GROVE_SPECIES } from '../engine/pixel/recipes'
import { categoriesOf, type CategoryInfo } from '../domain/categories'
import { bankItems, type BankItem } from '../domain/task-bank'
import { growthOfSteps } from '../domain/growth'
import { useFruitStore } from './fruitStore'
import { useTaskStore } from './taskStore'
import { useTreeGrowthStore } from './treeGrowthStore'

/** The season's growth points: fruits, carry, and the finished steps of open tasks. */
export function useSeasonPoints(): { points: number; fromSteps: number } {
  const fruits = useFruitStore((s) => s.fruits)
  const carry = useTreeGrowthStore((s) => s.carryPoints)
  const fromSteps = useTaskStore((s) => growthOfSteps(s.tasks))
  return { points: growthPointsFor(fruits, carry) + fromSteps, fromSteps }
}

/** Every category: in use, or made by the user and still empty. */
export function useCategories(): CategoryInfo[] {
  const tasks = useTaskStore((s) => s.tasks)
  const kept = useTaskStore((s) => s.categories)
  return useMemo(() => categoriesOf(tasks, kept.map((c) => c.name)), [tasks, kept])
}

/**
 * Everything history-based views need (stats, achievements, species
 * unlocks): the season's fruits plus every past season, the Grove's 12 and
 * the older ones (`seasons`, newest first). One
 * selector so the four views read the same fields the same way (I-C5).
 */
export function useHistory() {
  const fruits = useFruitStore((s) => s.fruits)
  const tree = useTreeGrowthStore(
    useShallow((s) => ({
      archive: s.archive,
      pastSeasons: s.pastSeasons,
      generation: s.generation,
      stage: stageForPoints(s.tree?.grownPoints ?? 0),
      species: s.tree?.species ?? GROVE_SPECIES,
      unlockedSpecies: s.unlockedSpecies,
    })),
  )
  const { archive, pastSeasons, ...rest } = tree
  const seasons = useMemo(() => [...archive, ...pastSeasons], [archive, pastSeasons])
  return { fruits, seasons, ...rest }
}

/** Every task finished before, once per name, last done first. */
export function useTaskBank(): BankItem[] {
  const bank = useTaskStore((s) => s.bank)
  const { fruits, seasons } = useHistory()
  return useMemo(() => bankItems(bank, [...fruits, ...seasons.flatMap((s) => s.fruits)]), [bank, fruits, seasons])
}
