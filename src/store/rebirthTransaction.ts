import { calculateCapIncreaseForRebirth, calculateSpiritEssence, effectiveRealmValue } from '../engine/cultivation'
import { rollMutations } from '../engine/mutations'
import { QI_TYPES } from '../lib/qi-types'
import { releaseValueFor } from '../lib/qi-release'
import { isValidSpeciesId } from '../lib/species'
import type { Mutation } from '../types'
import { useCollectionStore } from './collectionStore'
import { useCultivationStore } from './cultivationStore'
import { useQiStore } from './qiStore'
import { useRebirthStore } from './rebirthStore'
import { useTreeGrowthStore } from './treeGrowthStore'
import { getQiGainMultiplier } from './enlightenmentStore'

export interface RebirthPreview {
  atCap: boolean
  essenceGain: number
  capIncrease: number
  newCap: number
  /** Unreleased elemental Qi copies that will be destroyed (no compensation). */
  forfeitedCopies: number
  /** Effective Qi value of the forfeited inventory (with flow multiplier). */
  forfeitedQiValue: number
  /** @deprecated Use forfeitedCopies (counts copies, not distinct types). */
  forfeitedTypes: number
}

export function estimateForfeitedQi(): { copies: number; value: number } {
  const { inventory } = useQiStore.getState()
  const byName = new Map(QI_TYPES.map((q) => [q.name, q.rarity]))
  const mult = getQiGainMultiplier()
  let copies = 0
  let value = 0
  for (const [name, count] of Object.entries(inventory)) {
    if (!(count > 0)) continue
    copies += count
    value += count * releaseValueFor(byName.get(name) ?? 'common')
  }
  return { copies, value: Math.floor(value * mult) }
}

export function previewRebirth(): RebirthPreview {
  const { progress } = useCultivationStore.getState()
  const { count, getStatLevel } = useRebirthStore.getState()
  const atCap = progress.realmRank >= progress.currentCap
  const rebirthEssenceBonus = getStatLevel('rebirthEssence') * 0.1
  // Fractional rank credits partial climbs (sublevel progress counts).
  // count + 1: must match what performRebirth credits (it counts this rebirth).
  const essenceGain = atCap ? calculateSpiritEssence(effectiveRealmValue(progress.realmRank, progress.subLevel), count + 1, rebirthEssenceBonus) : 0
  const capIncrease = calculateCapIncreaseForRebirth(
    progress.realmRank,
    getStatLevel('subRealmGain'),
    getStatLevel('realmCap'),
  )
  const forfeited = estimateForfeitedQi()
  return { atCap, essenceGain, capIncrease, newCap: progress.currentCap + capIncrease, forfeitedCopies: forfeited.copies, forfeitedQiValue: forfeited.value, forfeitedTypes: forfeited.copies }
}

export interface RebirthResult {
  essenceGain: number
  newCap: number
  species: string
  mutations: Mutation[]
}

/**
 * Single atomic-feeling rebirth orchestration.
 * Order matters: archive the OLD tree with OLD mutations first, then install
 * the new species/mutations, then reset cultivation + clear qi inventory.
 * Throws on invalid species or when not at cap.
 */
export function performRebirthTransaction(speciesId: string): RebirthResult {
  const rebirth = useRebirthStore.getState()
  const cultivation = useCultivationStore.getState()
  const qi = useQiStore.getState()
  const trees = useTreeGrowthStore.getState()
  const collections = useCollectionStore.getState()

  if (!isValidSpeciesId(speciesId)) throw new Error(`Unknown species: ${speciesId}`)

  const { progress } = cultivation
  if (progress.realmRank < progress.currentCap) throw new Error('Rebirth requires reaching cultivation cap')

  const preview = previewRebirth()
  const qiHistory = qi.getQiHistory()
  const rolled = rollMutations(qiHistory, rebirth.getStatLevel('mutationWeight'))

  // 1. Species + collections for the new life
  rebirth.setSpecies(speciesId)
  collections.unlock('species', speciesId)

  // 2. Archive old tree (reads pre-mutation currentMutations), plant new seed
  trees.archiveAndReset(speciesId)

  // 3. Install new mutations + unlock
  rebirth.setMutations(rolled)
  for (const m of rolled) collections.unlock('mutations', m.id)

  // 4. Essence + cap reset + qi clear (fractional rank matches the preview)
  rebirth.performRebirth(effectiveRealmValue(progress.realmRank, progress.subLevel), rebirth.getStatLevel('rebirthEssence') * 0.1)
  cultivation.resetCultivation(preview.newCap)
  qi.releaseAll()

  return { essenceGain: preview.essenceGain, newCap: preview.newCap, species: speciesId, mutations: rolled }
}
