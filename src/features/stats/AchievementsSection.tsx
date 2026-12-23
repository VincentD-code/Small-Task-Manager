import { useMemo } from 'react'
import { useFruitStore } from '../../state/fruitStore'
import { useTreeGrowthStore } from '../../state/treeGrowthStore'
import { useTaskStore } from '../../state/taskStore'
import { useAchievementStore } from '../../state/achievementStore'
import { achievementContextFrom, achievementStatuses } from '../../domain/achievements'
import { SPECIES_LADDER } from '../../domain/species-unlocks'

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })

/** Achievement grid: unlocked first (with dates), then locked with progress. */
export function AchievementsSection() {
  const fruits = useFruitStore((s) => s.fruits)
  const archive = useTreeGrowthStore((s) => s.archive)
  const generation = useTreeGrowthStore((s) => s.generation)
  const stage = useTreeGrowthStore((s) => s.tree?.growthStage ?? 0)
  const unlockedSpecies = useTreeGrowthStore((s) => s.unlockedSpecies)
  const tasks = useTaskStore((s) => s.tasks)
  const unlocked = useAchievementStore((s) => s.unlocked)

  const statuses = useMemo(() => {
    const ctx = achievementContextFrom({
      currentFruits: fruits,
      archive,
      generation,
      currentStage: stage,
      tasks,
      speciesUnlocked: unlockedSpecies.length,
      speciesTotal: SPECIES_LADDER.length,
    })
    const all = achievementStatuses(ctx, unlocked)
    return [...all.filter((a) => a.unlockedAt), ...all.filter((a) => !a.unlockedAt)]
  }, [fruits, archive, generation, stage, tasks, unlockedSpecies, unlocked])

  const done = statuses.filter((a) => a.unlockedAt).length

  return (
    <section aria-labelledby="achievements-heading">
      <h3 id="achievements-heading" className="text-sm font-semibold text-stone-300 mb-2">
        Achievements <span className="text-stone-500 font-normal tabular-nums">{done}/{statuses.length}</span>
      </h3>
      <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
        {statuses.map((a) => (
          <li
            key={a.id}
            className={`rounded border px-2.5 py-1.5 text-xs ${
              a.unlockedAt ? 'border-amber-800/70 bg-amber-950/30 text-stone-200' : 'border-stone-800 bg-stone-900/60 text-stone-500'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium">
                <span aria-hidden="true">{a.unlockedAt ? '🏆 ' : '🔒 '}</span>
                {a.name}
                <span className="sr-only">{a.unlockedAt ? ' (unlocked)' : ' (locked)'}</span>
              </span>
              {a.unlockedAt ? (
                <span className="text-[10px] text-stone-400">{fmtDate(a.unlockedAt)}</span>
              ) : (
                a.goal > 1 && <span className="tabular-nums text-[10px]">{a.value}/{a.goal}</span>
              )}
            </div>
            <div className="text-[11px] leading-snug">{a.description}</div>
            {!a.unlockedAt && a.goal > 1 && (
              <div className="mt-1 h-1 rounded bg-stone-800" aria-hidden="true">
                <div className="h-1 rounded bg-amber-500/70" style={{ width: `${(a.value / a.goal) * 100}%` }} />
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
