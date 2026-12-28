import { usePlanningSignals } from '../../state/focus'
import { useMemo } from 'react'
import { useHistory } from '../../state/hooks'
import { useTaskStore } from '../../state/taskStore'
import { useAchievementStore } from '../../state/achievementStore'
import { achievementContextFrom, achievementStatuses } from '../../domain/achievements'
import { SPECIES_LADDER } from '../../domain/species-unlocks'
import { sectionHeading } from '../../ui/styles'

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })

const grid = 'grid grid-cols-1 sm:grid-cols-2 gap-1.5'

/** Achievement grid: unlocked first (with dates), then locked with progress. */
export function AchievementsSection() {
  const { fruits, seasons, generation, stage, unlockedSpecies } = useHistory()
  const tasks = useTaskStore((s) => s.tasks)
  const { today, fullFocusDone } = usePlanningSignals()
  const unlocked = useAchievementStore((s) => s.unlocked)

  const statuses = useMemo(() => {
    const ctx = achievementContextFrom({
      currentFruits: fruits,
      archive: seasons,
      generation,
      currentStage: stage,
      tasks,
      speciesUnlocked: unlockedSpecies.length,
      speciesTotal: SPECIES_LADDER.length,
      today,
      fullFocusDone,
    })
    const all = achievementStatuses(ctx, unlocked)
    return [...all.filter((a) => a.unlockedAt), ...all.filter((a) => !a.unlockedAt)]
  }, [fruits, seasons, generation, stage, tasks, unlockedSpecies, unlocked, today, fullFocusDone])

  const done = statuses.filter((a) => a.unlockedAt).length

  const item = (a: (typeof statuses)[number]) => (
    <li
      key={a.id}
      className={`rounded-xl border px-3 py-2 text-xs ${
        a.unlockedAt ? 'border-amber-800/70 bg-amber-950/30 text-stone-200' : 'border-stone-800 bg-stone-900/60 text-stone-400'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-medium">
          <span aria-hidden="true">{a.unlockedAt ? '🏆 ' : '🔒 '}</span>
          {a.name}
          <span className="sr-only">{a.unlockedAt ? ' (unlocked)' : ' (locked)'}</span>
        </span>
        {a.unlockedAt ? (
          <span className="text-xs text-stone-400">{fmtDate(a.unlockedAt)}</span>
        ) : (
          a.goal > 1 && <span className="tabular-nums text-xs">{a.value}/{a.goal}</span>
        )}
      </div>
      <div className="text-xs leading-snug">{a.description}</div>
      {!a.unlockedAt && a.goal > 1 && (
        <div className="mt-1 h-1 rounded bg-stone-800" aria-hidden="true">
          <div className="h-1 rounded bg-amber-500/70" style={{ width: `${(a.value / a.goal) * 100}%` }} />
        </div>
      )}
    </li>
  )

  return (
    <section aria-labelledby="achievements-heading">
      <h3 id="achievements-heading" className={sectionHeading}>
        Achievements <span className="text-stone-400 font-normal tabular-nums">{done}/{statuses.length}</span>
      </h3>
      {done > 0 && <ul className={grid}>{statuses.slice(0, done).map(item)}</ul>}
      {done < statuses.length && (
        <details className="mt-3">
          <summary className="cursor-pointer text-sm text-stone-400 hover:text-stone-200">Still to grow ({statuses.length - done})</summary>
          <ul className={`${grid} mt-2`}>{statuses.slice(done).map(item)}</ul>
        </details>
      )}
    </section>
  )
}
