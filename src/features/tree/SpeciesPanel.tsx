import { useMemo, useState } from 'react'
import { useFruitStore } from '../../state/fruitStore'
import { useTreeGrowthStore } from '../../state/treeGrowthStore'
import { speciesName, speciesStatuses, unlockContextFrom } from '../../domain/species-unlocks'

interface SpeciesPanelProps {
  /** Species the next season will plant (controlled by TreeDisplay). */
  nextSpecies: string
  onNextSpeciesChange: (species: string) => void
}

/**
 * Milestone-unlocked species: lets the player choose next season's tree
 * among unlocked species and shows progress toward the locked ones.
 * (Unlocks are recorded and announced app-wide by UnlockWatcher.)
 */
export function SpeciesPanel({ nextSpecies, onNextSpeciesChange }: SpeciesPanelProps) {
  const fruits = useFruitStore((s) => s.fruits)
  const archive = useTreeGrowthStore((s) => s.archive)
  const generation = useTreeGrowthStore((s) => s.generation)
  const stage = useTreeGrowthStore((s) => s.tree?.growthStage ?? 0)
  const currentSpecies = useTreeGrowthStore((s) => s.tree?.species ?? 'grove')
  const unlockedSpecies = useTreeGrowthStore((s) => s.unlockedSpecies)
  const [open, setOpen] = useState(false)

  const ctx = useMemo(
    () => unlockContextFrom(archive, generation, { stage, fruits }),
    [archive, generation, stage, fruits],
  )
  const unlockedSet = useMemo(() => new Set(unlockedSpecies), [unlockedSpecies])
  const statuses = useMemo(() => speciesStatuses(ctx, unlockedSet), [ctx, unlockedSet])

  const unlockedCount = statuses.filter((s) => s.unlocked).length

  return (
    <div className="mt-2 text-xs text-stone-400">
      <div className="flex flex-wrap items-center justify-center gap-2">
        <span>
          This season: <span className="text-stone-200">{speciesName(currentSpecies)}</span>
        </span>
        <label className="inline-flex items-center gap-1">
          Next season:
          <select
            value={unlockedSet.has(nextSpecies) ? nextSpecies : 'grove'}
            onChange={(e) => onNextSpeciesChange(e.target.value)}
            className="bg-stone-800 border border-stone-700 rounded px-1.5 py-1 text-stone-200"
            aria-label="Species to plant next season"
          >
            {statuses
              .filter((s) => s.unlocked)
              .map((s) => (
                <option key={s.species} value={s.species}>
                  {s.name}
                </option>
              ))}
          </select>
        </label>
        <button
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-controls="species-list"
          className="px-2 py-1 rounded border border-stone-700 bg-stone-800 hover:bg-stone-700 text-stone-300"
        >
          Species {unlockedCount}/{statuses.length} {open ? '▴' : '▾'}
        </button>
      </div>
      {open && (
        <ul id="species-list" className="mt-2 mx-auto max-w-md grid grid-cols-1 sm:grid-cols-2 gap-1.5" aria-label="Species and their milestones">
          {statuses.map((s) => (
            <li
              key={s.species}
              className={`rounded border px-2 py-1.5 ${s.unlocked ? 'border-emerald-800 bg-emerald-950/40 text-stone-200' : 'border-stone-800 bg-stone-900/60 text-stone-500'}`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium">{s.unlocked ? s.name : `🔒 ${s.name}`}</span>
                {!s.unlocked && s.goal > 0 && (
                  <span className="tabular-nums" aria-label={`progress ${s.value} of ${s.goal}`}>
                    {s.value}/{s.goal}
                  </span>
                )}
              </div>
              <div className="text-[11px] leading-snug">{s.milestone}</div>
              {!s.unlocked && s.goal > 0 && (
                <div className="mt-1 h-1 rounded bg-stone-800" aria-hidden="true">
                  <div className="h-1 rounded bg-amber-500/70" style={{ width: `${(s.value / s.goal) * 100}%` }} />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
