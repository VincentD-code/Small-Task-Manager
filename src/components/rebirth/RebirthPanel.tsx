import { useState } from 'react'
import { useRebirthStore } from '../../store/rebirthStore'
import { useCultivationStore } from '../../store/cultivationStore'
import { useQiStore } from '../../store/qiStore'
import { useCollectionStore } from '../../store/collectionStore'
import { useTreeGrowthStore } from '../../store/treeGrowthStore'
import { calculateSpiritEssence } from '../../engine/cultivation'
import { rollMutations } from '../../engine/mutations'
import { SPECIES } from '../../lib/species'
import type { TreeStats, Mutation } from '../../types'

const STAT_LABELS: Record<keyof TreeStats, string> = {
  realmCap: 'Realm Cap',
  qiAbsorption: 'Qi Absorption',
  streakGrace: 'Streak Grace',
  subRealmGain: 'Sub-realm Gain',
  mutationWeight: 'Mutation Weight',
  insightRate: 'Insight Rate',
  luck: 'Luck',
  rebirthEssence: 'Rebirth Essence',
  difficultyBonus: 'Difficulty Bonus',
}

const STAT_DESCRIPTIONS: Record<keyof TreeStats, string> = {
  realmCap: 'Increases max realm per rebirth',
  qiAbsorption: 'More Qi from tasks',
  streakGrace: 'Extra grace days before streak breaks',
  subRealmGain: 'More cap increase per rebirth',
  mutationWeight: 'Better mutation roll weights',
  insightRate: 'Faster enlightenment gain',
  luck: 'Higher elemental Qi drop chance',
  rebirthEssence: 'More Spirit Essence per rebirth',
  difficultyBonus: 'Higher difficulty tasks give more Qi',
}

export function RebirthPanel() {
  const {
    count, spiritEssence, currentSpecies, statUpgrades,
    performRebirth, setSpecies, setMutations, upgradeStat, getStatLevel,
  } = useRebirthStore()
  const { progress, resetCultivation } = useCultivationStore()
  const { getQiHistory } = useQiStore()
  const { unlock } = useCollectionStore()
  const { archiveAndReset } = useTreeGrowthStore()
  const [rebirthMsg, setRebirthMsg] = useState<string | null>(null)
  const [showSpeciesPicker, setShowSpeciesPicker] = useState(false)
  const [selectedSpecies, setSelectedSpecies] = useState<string | null>(null)
  const [newMutations, setNewMutations] = useState<Mutation[] | null>(null)

  const atCap = progress.realmRank >= progress.currentCap
  const rebirthEssenceBonus = getStatLevel('rebirthEssence') * 0.1
  const essenceGain = atCap
    ? calculateSpiritEssence(progress.realmRank, count, rebirthEssenceBonus)
    : 0

  const capIncrease = Math.max(1, Math.floor(progress.realmRank / 5)) + getStatLevel('subRealmGain')
  const newCap = progress.currentCap + capIncrease

  const currentSpeciesData = SPECIES.find((s) => s.id === currentSpecies) ?? SPECIES[0]

  const handleRebirthClick = () => {
    setShowSpeciesPicker(true)
    setSelectedSpecies(currentSpecies)
  }

  const confirmRebirth = () => {
    const species = selectedSpecies ?? currentSpecies
    const qiHistory = getQiHistory()
    const mutationWeight = getStatLevel('mutationWeight')
    const rolled = rollMutations(qiHistory, mutationWeight)

    setSpecies(species)
    unlock('species', species)
    archiveAndReset(species)
    setMutations(rolled)
    rolled.forEach((m) => unlock('mutations', m.id))
    performRebirth(progress.realmRank, rebirthEssenceBonus)
    resetCultivation(newCap)
    setShowSpeciesPicker(false)
    setNewMutations(rolled)

    const speciesName = SPECIES.find((s) => s.id === species)?.name ?? species
    setRebirthMsg(
      `Rebirth successful! +${essenceGain} Spirit Essence. Cap increased to ${newCap}. Species: ${speciesName}.`,
    )
    setTimeout(() => {
      setRebirthMsg(null)
      setNewMutations(null)
    }, 6000)
  }

  const getUpgradeCost = (stat: keyof TreeStats): number => {
    const level = statUpgrades[stat]
    return 10 * (level + 1)
  }

  const handleUpgrade = (stat: keyof TreeStats) => {
    const cost = getUpgradeCost(stat)
    upgradeStat(stat, cost)
  }

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold text-stone-100">Rebirth</h2>

      {rebirthMsg && (
        <div className="bg-amber-900/50 border border-amber-700/50 rounded-lg px-4 py-3 text-sm text-amber-200 animate-pulse">
          {rebirthMsg}
        </div>
      )}

      {newMutations && newMutations.length > 0 && (
        <div className="bg-purple-900/40 border border-purple-700/50 rounded-lg p-4 space-y-2">
          <h3 className="text-sm font-semibold text-purple-300">New Mutation{newMutations.length > 1 ? 's' : ''} Acquired!</h3>
          {newMutations.map((m) => (
            <div key={m.id} className="flex items-center gap-2 text-sm">
              <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${
                m.tier === 'mythic' ? 'bg-red-900/60 text-red-300' :
                m.tier === 'legendary' ? 'bg-amber-900/60 text-amber-300' :
                m.tier === 'rare' ? 'bg-sky-900/60 text-sky-300' :
                m.tier === 'uncommon' ? 'bg-green-900/60 text-green-300' :
                'bg-stone-700 text-stone-300'
              }`}>
                {m.tier}
              </span>
              <span className="text-stone-200 font-medium">{m.name}</span>
              <span className="text-stone-500 text-xs">{m.description}</span>
            </div>
          ))}
        </div>
      )}

      <div className="bg-stone-800/40 border border-stone-700 rounded-lg p-4">
        {atCap ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm text-stone-400">
                Current species: <span className="text-stone-200 font-medium">{currentSpeciesData.name}</span>
              </span>
            </div>

            <div className="text-sm text-stone-400">
              You have reached the peak of your current cultivation. Rebirth to begin anew, stronger than before.
            </div>

            <div className="grid grid-cols-2 gap-3 text-sm">
              <div className="bg-stone-800/60 rounded p-2">
                <span className="text-stone-500">Spirit Essence</span>
                <div className="text-amber-400 font-semibold">+{essenceGain}</div>
              </div>
              <div className="bg-stone-800/60 rounded p-2">
                <span className="text-stone-500">New Cap</span>
                <div className="text-emerald-400 font-semibold">{newCap} (+{capIncrease})</div>
              </div>
            </div>

            <button
              onClick={handleRebirthClick}
              className="w-full px-4 py-3 rounded font-semibold bg-amber-700 hover:bg-amber-600 text-white transition-colors"
            >
              Rebirth Now
            </button>
          </div>
        ) : (
          <div className="text-center text-sm text-stone-500">
            Reach your cultivation cap (Rank {progress.currentCap}) to unlock rebirth.
            <div className="mt-1 text-xs text-stone-600">
              Current progress: {progress.realmRank} / {progress.currentCap}
            </div>
          </div>
        )}
      </div>

      {showSpeciesPicker && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4">
          <div className="bg-stone-900 border border-stone-700 rounded-xl max-w-2xl w-full max-h-[85vh] overflow-y-auto p-6 space-y-4">
            <h3 className="text-lg font-semibold text-stone-100">Choose Your Species</h3>
            <p className="text-sm text-stone-400">
              Each species grants different stat bonuses. You can change species on each rebirth.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {SPECIES.map((species) => {
                const isSelected = selectedSpecies === species.id
                const bonusEntries = Object.entries(species.bonuses).filter(
                  ([, v]) => v !== 0,
                ) as [keyof TreeStats, number][]

                return (
                  <button
                    key={species.id}
                    onClick={() => setSelectedSpecies(species.id)}
                    className={`text-left p-3 rounded-lg border transition-all ${
                      isSelected
                        ? 'bg-amber-900/30 border-amber-600'
                        : 'bg-stone-800/40 border-stone-700 hover:border-stone-500'
                    }`}
                  >
                    <div className="font-medium text-stone-200">{species.name}</div>
                    <p className="text-xs text-stone-500 mt-1 leading-relaxed">{species.description}</p>
                    {bonusEntries.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-0.5 text-xs">
                        {bonusEntries.map(([stat, val]) => (
                          <span key={stat} className={val > 0 ? 'text-emerald-400' : 'text-red-400'}>
                            {STAT_LABELS[stat]} {val > 0 ? `+${val}` : val}
                          </span>
                        ))}
                      </div>
                    )}
                  </button>
                )
              })}
            </div>

            <div className="flex gap-3">
              <button
                onClick={() => setShowSpeciesPicker(false)}
                className="flex-1 px-4 py-2.5 rounded font-medium bg-stone-700 hover:bg-stone-600 text-stone-300 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={confirmRebirth}
                disabled={!selectedSpecies}
                className="flex-1 px-4 py-2.5 rounded font-semibold bg-amber-700 hover:bg-amber-600 disabled:opacity-30 disabled:cursor-not-allowed text-white transition-colors"
              >
                Confirm & Rebirth
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="bg-stone-800/40 border border-stone-700 rounded-lg p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-stone-300">Stat Upgrades</h3>
          <span className="text-xs text-amber-400">{spiritEssence} ✦ available</span>
        </div>

        <div className="space-y-1.5">
          {(Object.entries(STAT_LABELS) as [keyof TreeStats, string][]).map(([stat, label]) => {
            const level = statUpgrades[stat]
            const maxLevel = stat === 'streakGrace' ? 10 : stat === 'rebirthEssence' ? 10 : stat === 'subRealmGain' ? 15 : stat === 'mutationWeight' ? 15 : stat === 'luck' ? 15 : stat === 'difficultyBonus' ? 15 : 20
            const cost = getUpgradeCost(stat)
            const affordable = spiritEssence >= cost
            const maxed = level >= maxLevel

            return (
              <div
                key={stat}
                className={`flex items-center justify-between px-3 py-2 rounded border ${
                  maxed
                    ? 'bg-stone-800/20 border-stone-700/30 opacity-50'
                    : 'bg-stone-800/40 border-stone-700'
                }`}
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm text-stone-200">{label}</span>
                    <span className="text-xs text-stone-500">Lv.{level}/{maxLevel}</span>
                  </div>
                  <p className="text-xs text-stone-500 truncate">{STAT_DESCRIPTIONS[stat]}</p>
                </div>
                <button
                  onClick={() => handleUpgrade(stat)}
                  disabled={!affordable || maxed}
                  className="ml-3 flex-shrink-0 text-xs px-2.5 py-1.5 rounded font-medium transition-colors disabled:opacity-30 disabled:cursor-not-allowed enabled:bg-emerald-800 enabled:hover:bg-emerald-700 text-emerald-200"
                >
                  {maxed ? 'Max' : `${cost} ✦`}
                </button>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
