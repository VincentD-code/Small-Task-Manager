import { useEffect, useMemo, useState } from 'react'
import { getEffectiveGraceDays, previewNextStreak, useTaskStore } from '../../store/taskStore'
import { useCultivationStore } from '../../store/cultivationStore'
import { useQiStore } from '../../store/qiStore'
import { useCollectionStore } from '../../store/collectionStore'
import { useEnlightenmentStore, calculateEnlightenment, getQiGainMultiplier } from '../../store/enlightenmentStore'
import { useEventStore } from '../../store/eventStore'
import { useRebirthStore } from '../../store/rebirthStore'
import { calculateDropChance, rollQiType } from '../../engine/qi'
import { canBreakthrough } from '../../engine/cultivation'
import { getRealmName, sublevelsForRank } from '../../lib/realms'
import { getSpeciesBonus } from '../../lib/species'
import { computeTaskReward } from '../../lib/task-rewards'
import { TaskForm } from './TaskForm'
import { BreakthroughOverlay } from '../effects/BreakthroughOverlay'
import { dispatchBreakthroughBurst } from '../../engine/tree-particles'

export function TaskList() {
  const tasks = useTaskStore((s) => s.tasks)
  const addTask = useTaskStore((s) => s.addTask)
  const toggleTask = useTaskStore((s) => s.toggleTask)
  const removeTask = useTaskStore((s) => s.removeTask)
  const toggleSubtask = useTaskStore((s) => s.toggleSubtask)
  const progress = useCultivationStore((s) => s.progress)
  const addQi = useCultivationStore((s) => s.addQi)
  const breakthrough = useCultivationStore((s) => s.breakthrough)
  const addQiType = useQiStore((s) => s.addQiType)
  const unlock = useCollectionStore((s) => s.unlock)
  const addPoints = useEnlightenmentStore((s) => s.addPoints)
  const getStatLevel = useRebirthStore((s) => s.getStatLevel)
  const currentSpecies = useRebirthStore((s) => s.currentSpecies)
  const getActiveBoost = useEventStore((s) => s.getActiveBoost)
  const bonusGraceDays = useEventStore((s) => s.bonusGraceDays)
  const getPerkLevel = useEnlightenmentStore((s) => s.getPerkLevel)
  const showStreaks = getPerkLevel('streak_insight') > 0
  const showDropChance = getPerkLevel('qi_vision') > 0
  const [showForm, setShowForm] = useState(false)
  const [lastReward, setLastReward] = useState<{ qi: number; qiType?: string; cycled?: boolean } | null>(null)
  const [breakthroughRealm, setBreakthroughRealm] = useState<number | null>(null)
  const [breakthroughGain, setBreakthroughGain] = useState<number>(0)
  const checkRepeatingTasks = useTaskStore((s) => s.checkRepeatingTasks)

  useEffect(() => {
    checkRepeatingTasks()
  }, [checkRepeatingTasks])

  const addCycleQi = useCultivationStore((s) => s.addCycleQi)

  const handleComplete = (id: string) => {
    const task = tasks.find((t) => t.id === id)
    if (!task || task.isCompleted) return

    // Effective stat levels combine upgrades with the active species bonus.
    const luckBonus = 0.02 * Math.max(0, getStatLevel('luck') + getSpeciesBonus(currentSpecies, 'luck'))

    // Use post-completion streak so the first continuation pays its bonus.
    const todayKey = new Date().toISOString().slice(0, 10)
    const effectiveStreak = previewNextStreak(task, todayKey, getEffectiveGraceDays())
    // Single shared computation (also used by the card preview below).
    const qiGain = computeTaskReward({
      difficulty: task.difficulty,
      streak: effectiveStreak,
      realmRank: progress.realmRank,
      currentCap: progress.currentCap,
      qiAbsorptionLevel: getStatLevel('qiAbsorption') + getSpeciesBonus(currentSpecies, 'qiAbsorption'),
      difficultyBonusLevel: getStatLevel('difficultyBonus') + getSpeciesBonus(currentSpecies, 'difficultyBonus'),
      flowMult: getQiGainMultiplier(),
    })

    toggleTask(id)
    // Route like the passive tick: a full dantian cycles Qi to tree progress
    // instead of silently discarding the dantian half.
    const dantianFull = progress.dantianQi >= progress.dantianCapacity
    if (dantianFull) {
      addCycleQi(qiGain)
    } else {
      addQi(qiGain)
    }

    const doubleDrop = getActiveBoost()?.type === 'double_drop'
    const rolls = doubleDrop ? 2 : 1
    let firstQiType: string | undefined
    for (let i = 0; i < rolls; i++) {
      const qiType = rollQiType(task.difficulty, effectiveStreak, Math.random, luckBonus)
      if (qiType) {
        addQiType(qiType.name)
        unlock('qi_types', qiType.name)
        firstQiType ??= qiType.name
      }
    }

    const insightLevels = getStatLevel('insightRate') + getSpeciesBonus(currentSpecies, 'insightRate')
    const insightGain = calculateEnlightenment(task.difficulty, effectiveStreak, insightLevels)
    if (insightGain > 0) addPoints(insightGain)

    setLastReward({ qi: qiGain, qiType: firstQiType, cycled: dantianFull })
    setTimeout(() => setLastReward(null), 3000)
  }

  const handleBreakthrough = () => {
    const prevRank = progress.realmRank
    const prevCap = progress.dantianCapacity
    if (breakthrough()) {
      setBreakthroughRealm(prevRank + 1)
      setBreakthroughGain(useCultivationStore.getState().progress.dantianCapacity - prevCap)
      // Notify the tree particle layer (ambient listener on window).
      dispatchBreakthroughBurst()
    }
  }

  const activeTasks = useMemo(() => tasks.filter((t) => !t.isCompleted), [tasks])
  const completedTasks = useMemo(() => tasks.filter((t) => t.isCompleted), [tasks])

  const progressPct = progress.dantianCapacity > 0
    ? Math.round((progress.dantianQi / progress.dantianCapacity) * 100)
    : 0
  // Exact engine guard for the button; the rounded percent is display only.
  const canBreak = canBreakthrough(progress.dantianQi, progress.dantianCapacity)
    && progress.realmRank < progress.currentCap
  const qiRemaining = Math.max(0, Math.round((progress.dantianCapacity - progress.dantianQi) * 100) / 100)
  // Per-row preview inputs (post-completion streak) shared with the handler.
  const previewDay = new Date().toISOString().slice(0, 10)
  const previewGrace = getEffectiveGraceDays()
  const previewLuck = 0.02 * Math.max(0, getStatLevel('luck') + getSpeciesBonus(currentSpecies, 'luck'))

  return (
    <div className="space-y-6">
      {breakthroughRealm !== null && (
        <BreakthroughOverlay
          realmRank={progress.realmRank}
          subLevel={progress.subLevel}
          subTotal={sublevelsForRank(progress.realmRank)}
          rankedUp={progress.subLevel === 0}
          capacityGain={breakthroughGain}
          onDone={() => setBreakthroughRealm(null)}
        />
      )}

      {lastReward && (
        <div role="status" className="fixed top-4 right-4 bg-emerald-800 text-emerald-100 px-4 py-3 rounded-lg shadow-lg z-50 animate-pulse">
          +{lastReward.qi} Qi
          {lastReward.cycled && <div className="text-xs text-emerald-300">Dantian full → cycling to tree</div>}
          {lastReward.qiType && <div className="text-xs text-emerald-300">Elemental Qi: {lastReward.qiType}</div>}
        </div>
      )}

      <div className="bg-stone-800/50 border border-stone-700 rounded-lg p-4 space-y-2">
        <div className="flex justify-between items-center">
          <h2 className="text-lg font-semibold text-stone-100">
            Realm: {getRealmName(progress.realmRank)}
          </h2>
          <span className="text-sm text-stone-400" title={`${sublevelsForRank(progress.realmRank)} breakthroughs to leave this rank`}>Rank {progress.realmRank} · Layer {progress.subLevel + 1}/{sublevelsForRank(progress.realmRank)}</span>
          {bonusGraceDays > 0 && (
            <span className="text-xs px-2 py-0.5 rounded bg-sky-900/40 text-sky-300" title="Stored streak grace days from events; one burns per late completion">
              +{bonusGraceDays} grace
            </span>
          )}
        </div>

        <div className="w-full bg-stone-700 rounded-full h-4 overflow-hidden" role="progressbar" aria-valuenow={progressPct} aria-valuemin={0} aria-valuemax={100} aria-label="Cultivation progress">
          <div
            className="bg-emerald-600 h-full rounded-full transition-all duration-500"
            style={{ width: `${progressPct}%` }}
          />
        </div>
        <div className="flex justify-between text-sm text-stone-400">
          <span>Qi: {progress.dantianQi} / {progress.dantianCapacity}</span>
          <span>{progressPct}%{!canBreak && progress.realmRank < progress.currentCap && qiRemaining > 0 ? ` · need ${qiRemaining} more` : ''}</span>
        </div>

        <button
          onClick={handleBreakthrough}
          disabled={!canBreak}
          className="w-full mt-2 px-4 py-2 rounded font-medium disabled:opacity-30 disabled:cursor-not-allowed
            enabled:bg-amber-700 enabled:hover:bg-amber-600 text-white transition-colors"
        >
          {progress.realmRank >= progress.currentCap
            ? 'At Max Cap — Rebirth to continue'
            : 'Breakthrough'}
        </button>
      </div>

      <div className="flex justify-between items-center">
        <h2 className="text-xl font-semibold text-stone-100">Tasks</h2>
        <button
          onClick={() => setShowForm(!showForm)}
          className="px-4 py-2 bg-emerald-700 rounded hover:bg-emerald-600 text-white"
        >
          {showForm ? 'Cancel' : '+ New Task'}
        </button>
      </div>

      {showForm && (
        <TaskForm
          onSubmit={(task) => {
            addTask(task)
            setShowForm(false)
          }}
          onCancel={() => setShowForm(false)}
        />
      )}

      <div className="space-y-2">
        {activeTasks.map((task) => (
          <div
            key={task.id}
            className="flex items-start gap-3 p-3 bg-stone-800/30 border border-stone-700 rounded-lg group"
          >
            <button
              onClick={() => handleComplete(task.id)}
              aria-label={`Complete task: ${task.name}`}
              className="mt-0.5 w-5 h-5 border-2 border-stone-500 rounded flex-shrink-0 hover:border-emerald-500 focus-visible:border-emerald-500 focus-visible:outline-2 focus-visible:outline-emerald-500 transition-colors"
            />
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-medium text-stone-200">{task.name}</span>
                <span className="text-xs px-2 py-0.5 rounded bg-stone-700 text-stone-400">
                  D{task.difficulty}
                </span>
                {task.category && (
                  <span className="text-xs text-stone-500">{task.category}</span>
                )}
                {showStreaks && task.streakCount > 0 && (
                  <span className="text-xs px-2 py-0.5 rounded bg-amber-900/40 text-amber-300" title="Consecutive-day streak">
                    {task.streakCount} day streak
                  </span>
                )}
                {showDropChance && (
                  <span className="text-xs text-sky-400/80" title="Elemental Qi drop chance">
                    {Math.round(calculateDropChance(task.difficulty, previewNextStreak(task, previewDay, previewGrace), previewLuck) * 100)}% Qi
                  </span>
                )}
              </div>
              {task.description && (
                <p className="text-sm text-stone-400 mt-1">{task.description}</p>
              )}
              {task.subtasks.length > 0 && (
                <div className="mt-2 space-y-1">
                  {task.subtasks.map((s) => (
                    <label key={s.id} className="flex items-center gap-2 text-sm text-stone-400 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={s.isCompleted}
                        onChange={() => toggleSubtask(task.id, s.id)}
                        className="accent-emerald-600"
                      />
                      {s.name}
                    </label>
                  ))}
                </div>
              )}
              {task.repeatType !== 'none' && (
                <span className="text-xs text-stone-500 mt-1 block">
                  Repeats: {task.repeatType}
                </span>
              )}
              <span className="text-xs text-emerald-500/80 mt-1 block" title="Estimated Qi on completion (each completion rolls fresh)">
                ~+{computeTaskReward({
                  difficulty: task.difficulty,
                  streak: previewNextStreak(task, previewDay, previewGrace),
                  realmRank: progress.realmRank,
                  currentCap: progress.currentCap,
                  qiAbsorptionLevel: getStatLevel('qiAbsorption') + getSpeciesBonus(currentSpecies, 'qiAbsorption'),
                  difficultyBonusLevel: getStatLevel('difficultyBonus') + getSpeciesBonus(currentSpecies, 'difficultyBonus'),
                  flowMult: getQiGainMultiplier(),
                })} Qi
              </span>
            </div>
            <button
              onClick={() => removeTask(task.id)}
              aria-label={`Remove task: ${task.name}`}
              className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 text-red-500 hover:text-red-400 transition-all text-sm"
            >
              <span aria-hidden="true">✕</span>
            </button>
          </div>
        ))}

        {activeTasks.length === 0 && (
          <p className="text-center text-stone-500 py-8">No tasks yet. Create one to begin cultivating.</p>
        )}
      </div>

      {completedTasks.length > 0 && (
        <details className="text-stone-500">
          <summary className="cursor-pointer text-sm hover:text-stone-300">
            Completed ({completedTasks.length})
          </summary>
          <div className="mt-2 space-y-1">
            {completedTasks.map((task) => (
              <div key={task.id} className="flex items-center gap-2 p-2 text-sm text-stone-500">
                <span className="text-emerald-600">✓</span>
                <span className="line-through">{task.name}</span>
              </div>
            ))}
          </div>
        </details>
      )}
    </div>
  )
}
