import { useShallow } from 'zustand/react/shallow'
import { GROVE_SPECIES } from '../engine/tree-growth'
import { useFruitStore } from './fruitStore'
import { useTreeGrowthStore } from './treeGrowthStore'

/**
 * Everything history-based views need (stats, achievements, species
 * unlocks): the season's fruits plus the Grove. One selector so the four
 * views read the same fields the same way (review I-C5).
 */
export function useHistory() {
  const fruits = useFruitStore((s) => s.fruits)
  const tree = useTreeGrowthStore(
    useShallow((s) => ({
      archive: s.archive,
      generation: s.generation,
      stage: s.tree?.growthStage ?? 0,
      species: s.tree?.species ?? GROVE_SPECIES,
      unlockedSpecies: s.unlockedSpecies,
    })),
  )
  return { fruits, ...tree }
}
