import { useEffect, useMemo, useRef, useState } from 'react'
import { useFruitStore } from '../state/fruitStore'
import { useTreeGrowthStore } from '../state/treeGrowthStore'
import { useTaskStore } from '../state/taskStore'
import { useAchievementStore } from '../state/achievementStore'
import { achievementContextFrom, achievementName, evaluateAchievements } from '../domain/achievements'
import { fanfareNotes, play } from '../platform/sound'
import { evaluateUnlocks, SPECIES_LADDER, speciesName, unlockContextFrom } from '../domain/species-unlocks'

interface Toast {
  id: number
  kind: 'achievement' | 'species'
  text: string
}

const TOAST_MS = 6000

function listText(names: string[]): string {
  return names.length <= 3 ? names.join(', ') : `${names.slice(0, 3).join(', ')} and ${names.length - 3} more`
}

/**
 * App-wide unlock bookkeeping (mounted once in App, independent of the
 * active tab): records milestone species unlocks and achievements as
 * history changes, and announces new ones in a polite live-region toast.
 */
export function UnlockWatcher() {
  const fruits = useFruitStore((s) => s.fruits)
  const archive = useTreeGrowthStore((s) => s.archive)
  const generation = useTreeGrowthStore((s) => s.generation)
  const stage = useTreeGrowthStore((s) => s.tree?.growthStage ?? 0)
  const unlockedSpecies = useTreeGrowthStore((s) => s.unlockedSpecies)
  const tasks = useTaskStore((s) => s.tasks)
  const [toasts, setToasts] = useState<Toast[]>([])
  const nextId = useRef(0)
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>())

  const dismiss = (id: number) => {
    setToasts((ts) => ts.filter((t) => t.id !== id))
    const timer = timers.current.get(id)
    if (timer) clearTimeout(timer)
    timers.current.delete(id)
  }

  const push = (kind: Toast['kind'], text: string) => {
    const id = nextId.current++
    setToasts((ts) => [...ts.slice(-2), { id, kind, text }])
    play(fanfareNotes())
    timers.current.set(id, setTimeout(() => dismiss(id), TOAST_MS))
  }

  const speciesCtx = useMemo(() => unlockContextFrom(archive, generation, { stage, fruits }), [archive, generation, stage, fruits])

  useEffect(() => {
    const added = useTreeGrowthStore.getState().unlockSpecies(evaluateUnlocks(speciesCtx))
    if (added.length > 0) push('species', `New tree species: ${listText(added.map(speciesName))}. Plant it next season.`)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [speciesCtx])

  useEffect(() => {
    const ctx = achievementContextFrom({
      currentFruits: fruits,
      archive,
      generation,
      currentStage: stage,
      tasks,
      speciesUnlocked: unlockedSpecies.length,
      speciesTotal: SPECIES_LADDER.length,
    })
    const added = useAchievementStore.getState().record(evaluateAchievements(ctx))
    if (added.length > 0) {
      push('achievement', `${added.length > 1 ? `${added.length} achievements unlocked` : 'Achievement unlocked'}: ${listText(added.map(achievementName))}`)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fruits, archive, generation, stage, tasks, unlockedSpecies])

  useEffect(() => {
    const map = timers.current
    return () => {
      for (const t of map.values()) clearTimeout(t)
      map.clear()
    }
  }, [])

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex flex-col items-center gap-2 px-4" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`pointer-events-auto flex max-w-md items-start gap-2 rounded-lg border px-3 py-2 text-sm shadow-lg ${
            t.kind === 'achievement' ? 'border-amber-700 bg-stone-900 text-amber-100' : 'border-emerald-700 bg-stone-900 text-emerald-100'
          }`}
        >
          <span aria-hidden="true">{t.kind === 'achievement' ? '🏆' : '🌱'}</span>
          <span className="flex-1">{t.text}</span>
          <button onClick={() => dismiss(t.id)} aria-label="Dismiss notification" className="text-stone-400 hover:text-stone-200">
            ✕
          </button>
        </div>
      ))}
    </div>
  )
}
