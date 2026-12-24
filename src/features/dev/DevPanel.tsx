import { useState } from 'react'
import { useTaskStore } from '../../state/taskStore'
import { useFruitStore } from '../../state/fruitStore'
import { addAndCompleteTask, startSeason } from '../../state/actions'
import { useTreeGrowthStore } from '../../state/treeGrowthStore'
import { GROVE_SPECIES } from '../../engine/pixel/recipes'
import { addDays, dayKeyOf, isDayKey } from '../../domain/dates'
import { growthPointsFor, pointsForStage, targetStageForFruits } from '../../engine/fruits'
import { spectrumFor } from '../../domain/difficulty-spectrum'
import type { Difficulty } from '../../domain/types'
import { PixelTreeLab } from './PixelTreeLab'

function DevSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <details open className="bg-red-950/20 border border-red-800/40 rounded-lg">
      <summary className="cursor-pointer px-4 py-2 text-sm font-semibold text-red-300">{title}</summary>
      <div className="px-4 pb-4 flex flex-wrap gap-2">{children}</div>
    </details>
  )
}

function DevButton({ onClick, children, label }: { onClick: () => void; children: React.ReactNode; label: string }) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      className="text-xs px-3 py-1.5 rounded bg-stone-800 hover:bg-stone-700 text-stone-200 border border-stone-700 transition-colors"
    >
      {children}
    </button>
  )
}

/** Simulated completion through the real action (same as ticking a task). */
function simulateTaskCompletion(difficulty: number): string {
  addAndCompleteTask({
    name: `Dev task D${difficulty}`,
    description: '',
    category: '',
    difficulty: difficulty as Difficulty,
    estimatedTime: 10,
    dueDate: null,
    reminder: null,
    repeatType: 'none',
    repeatInterval: 0,
    subtasks: [],
  })
  const fruits = useFruitStore.getState().fruits
  return `Rooted D${difficulty} (+${spectrumFor(difficulty).growth} pts, total ${growthPointsFor(fruits)} pts, stage ${targetStageForFruits(fruits)})`
}

export function DevPanel() {
  const tree = useTreeGrowthStore((s) => s.tree)
  const generation = useTreeGrowthStore((s) => s.generation)
  const fruits = useFruitStore((s) => s.fruits)
  const [log, setLog] = useState<string[]>([])
  const [targetStage, setTargetStage] = useState(8)
  const [species, setSpecies] = useState(GROVE_SPECIES)

  /** Grow the live tree; another species archives it and plants that one. */
  const growTo = (stage: number) => {
    const id = species.trim() === '' ? GROVE_SPECIES : species
    const store = useTreeGrowthStore.getState()
    if (store.tree?.species !== id) store.archiveAndReset(id)
    store.grow(pointsForStage(stage))
    const now = useTreeGrowthStore.getState().tree
    say(`Tree (${now?.species}) at ${now?.grownPoints} points`)
  }

  const say = (msg: string) => setLog((prev) => [`${new Date().toLocaleTimeString()}: ${msg}`, ...prev].slice(0, 8))

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold text-red-300">Developer Mode</h2>
      <p className="text-xs text-stone-400">
        Every button below calls the real store actions (same pipeline as gameplay, including tree growth
        and seasons). State here is tainted for testing — wipe before real play.
      </p>

      <div className="bg-stone-800/40 border border-stone-700 rounded-lg p-4 text-xs text-stone-400 font-mono space-y-1">
        <div>fruits {fruits.length} · points {growthPointsFor(fruits)} · {tree ? `${tree.species} grown to ${tree.grownPoints}` : 'no tree'} · season {generation + 1}</div>
      </div>

      <DevSection title="Pixel tree lab">
        <PixelTreeLab />
      </DevSection>

      <DevSection title="Tasks">
        {[1, 5, 10].map((d) => (
          <DevButton key={d} label={`Complete a simulated D${d} task`} onClick={() => say(simulateTaskCompletion(d))}>
            Complete D{d}
          </DevButton>
        ))}
        <DevButton
          label="Backdate completions by one day"
          onClick={() => {
            const day = (iso: string | null) => {
              if (!iso) return iso
              return new Date(new Date(iso).getTime() - 86400000).toISOString()
            }
            const dayKey = (key: string | null) => (key && isDayKey(key) ? addDays(key, -1) : dayKeyOf(day(key)))
            useTaskStore.setState((s) => ({
              // Shift both timestamps so streak-continuation testing matches
              // the real path (toggleTask reads lastStreakDay, not just
              // completedAt). Fruits keep their dates (garden history).
              tasks: s.tasks.map((t) => ({
                ...t,
                completedAt: day(t.completedAt),
                lastStreakDay: dayKey(t.lastStreakDay ?? t.completedAt),
              })),
            }))
            say('Completions backdated 1 day (streak-continuation testing)')
          }}
        >
          −1 day completions
        </DevButton>
      </DevSection>

      <DevSection title="Tree">
        <label className="text-xs text-stone-400 flex items-center gap-2">
          Stage
          <input
            type="number"
            min={0}
            max={10}
            value={targetStage}
            onChange={(e) => setTargetStage(Math.min(10, Math.max(0, Math.floor(Number(e.target.value) || 0))))}
            aria-label="Target tree stage"
            className="w-16 px-2 py-1 rounded bg-stone-800 border border-stone-700 text-stone-200"
          />
        </label>
        <label className="text-xs text-stone-400 flex items-center gap-2">
          Species
          <input
            type="text"
            value={species}
            onChange={(e) => setSpecies(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 24))}
            aria-label="Tree species id"
            className="w-28 px-2 py-1 rounded bg-stone-800 border border-stone-700 text-stone-200"
          />
        </label>
        <DevButton
          label={`Grow ${species} to stage ${targetStage}`}
          onClick={() => growTo(targetStage)}
        >
          Grow to stage
        </DevButton>
        <DevButton
          label="Grow to fully grown"
          onClick={() => growTo(10)}
        >
          Max tree
        </DevButton>
        <DevButton
          label="Start new season"
          onClick={() => {
            const planted = startSeason(useTreeGrowthStore.getState().tree?.species ?? GROVE_SPECIES)
            say(`New season started (${planted})`)
          }}
        >
          New season
        </DevButton>
      </DevSection>

      {log.length > 0 && (
        <div className="bg-stone-800/40 border border-stone-700 rounded-lg p-4 space-y-1" aria-live="polite">
          {log.map((line, i) => (
            <div key={`${i}-${line}`} className="text-xs text-stone-400 font-mono">{line}</div>
          ))}
        </div>
      )}
    </div>
  )
}
