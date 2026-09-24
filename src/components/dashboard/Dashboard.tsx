import { useCultivationStore } from '../../store/cultivationStore'
import { useQiStore } from '../../store/qiStore'
import { useTaskStore } from '../../store/taskStore'
import { useRebirthStore } from '../../store/rebirthStore'
import { getRealmInfo, sublevelsForRank } from '../../lib/realms'
import { canBreakthrough, getTreeStageName, calculateTreeStage, capacityAtRank } from '../../engine/cultivation'
import { dispatchBreakthroughBurst } from '../../engine/tree-particles'
import { RebirthPanel } from '../rebirth/RebirthPanel'
import { DailyEventPanel } from '../events/DailyEventPanel'
import { EnlightenmentPanel } from '../enlightenment/EnlightenmentPanel'
import { QiReleasePanel } from '../qi/QiReleasePanel'

export function Dashboard() {
  const progress = useCultivationStore((s) => s.progress)
  const breakthrough = useCultivationStore((s) => s.breakthrough)
  const { cycleQi, currentCap, realmRank } = progress
  const tasks = useTaskStore((s) => s.tasks)
  const count = useRebirthStore((s) => s.count)
  const spiritEssence = useRebirthStore((s) => s.spiritEssence)

  const treeStage = calculateTreeStage(cycleQi, currentCap)
  const realmInfo = getRealmInfo(realmRank)
  const getCompletedToday = useTaskStore((s) => s.getCompletedToday)
  const completedToday = getCompletedToday()
  const activeTasks = tasks.filter((t) => !t.isCompleted).length
  const capPct = currentCap > 0 ? Math.min(100, Math.round((realmRank / currentCap) * 100)) : 0
  const getTotalQiTypes = useQiStore((s) => s.getTotalQiTypes)
  const totalQiTypes = getTotalQiTypes()
  const canBreak = canBreakthrough(progress.dantianQi, progress.dantianCapacity) && realmRank < currentCap
  const nextCapacity = capacityAtRank(Math.min(realmRank + 1, currentCap))
  const capacityDelta = Math.max(0, nextCapacity - progress.dantianCapacity)

  const handleBreakthrough = () => {
    if (breakthrough()) dispatchBreakthroughBurst()
  }

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold text-stone-100">Dashboard</h2>

      <DailyEventPanel />

      <div className="grid grid-cols-2 gap-3">
        <div className="bg-stone-800/40 border border-stone-700 rounded-lg p-3">
          <div className="text-2xl font-bold text-emerald-400">Stage {treeStage}</div>
          <div className="text-sm text-stone-400">{getTreeStageName(treeStage)}</div>
        </div>

        <div className="bg-stone-800/40 border border-stone-700 rounded-lg p-3">
          <div className="text-2xl font-bold text-amber-400">{realmRank}</div>
          <div className="text-sm text-stone-400">
            {realmInfo?.name.split('/')[0]?.trim() ?? 'Mortal'}
          </div>
          <div className="text-xs text-stone-500">Cap: {currentCap} · {capPct}% · Layer {progress.subLevel + 1}/{sublevelsForRank(realmRank)}</div>
          <div className="mt-2 h-1.5 rounded bg-stone-700/60" role="progressbar" aria-valuenow={capPct} aria-valuemin={0} aria-valuemax={100} aria-label="Progress to realm cap">
            <div className="h-full rounded bg-amber-500/80" style={{ width: `${capPct}%` }} />
          </div>
          <button
            onClick={handleBreakthrough}
            disabled={!canBreak}
            aria-label={canBreak ? `Break through to rank ${realmRank + 1}` : 'Breakthrough (dantian not full)'}
            className="mt-2 w-full px-3 py-1.5 rounded text-xs font-medium transition-colors disabled:opacity-30 disabled:cursor-not-allowed enabled:bg-amber-700 enabled:hover:bg-amber-600 text-white"
          >
            {realmRank >= currentCap ? 'At cap — rebirth' : 'Breakthrough'}
          </button>
          {canBreak && (
            <p className="mt-1 text-[11px] text-stone-500">+{capacityDelta} capacity · task Qi +2%</p>
          )}
        </div>

        <div className="bg-stone-800/40 border border-stone-700 rounded-lg p-3">
          <div className="text-2xl font-bold text-sky-400">{completedToday}</div>
          <div className="text-sm text-stone-400">Done today</div>
        </div>

        <div className="bg-stone-800/40 border border-stone-700 rounded-lg p-3">
          <div className="text-2xl font-bold text-stone-300">{activeTasks}</div>
          <div className="text-sm text-stone-400">Active tasks</div>
        </div>

        <div className="bg-stone-800/40 border border-stone-700 rounded-lg p-3">
          <div className="text-2xl font-bold text-purple-400">{spiritEssence}</div>
          <div className="text-sm text-stone-400">Spirit Essence</div>
          <div className="text-xs text-stone-500">Rebirths: {count}</div>
        </div>

        <div className="bg-stone-800/40 border border-stone-700 rounded-lg p-3">
          <div className="text-2xl font-bold text-teal-400">{totalQiTypes}</div>
          <div className="text-sm text-stone-400">Qi types collected</div>
        </div>
      </div>

      <details open className="bg-stone-900/40 border border-stone-800 rounded-lg">
        <summary className="cursor-pointer px-4 py-2 text-sm font-semibold text-stone-300">Elemental Qi</summary>
        <div className="px-4 pb-4"><QiReleasePanel /></div>
      </details>

      <details open className="bg-stone-900/40 border border-stone-800 rounded-lg">
        <summary className="cursor-pointer px-4 py-2 text-sm font-semibold text-stone-300">Rebirth</summary>
        <div className="px-4 pb-4"><RebirthPanel /></div>
      </details>

      <details className="bg-stone-900/40 border border-stone-800 rounded-lg">
        <summary className="cursor-pointer px-4 py-2 text-sm font-semibold text-stone-300">Enlightenment</summary>
        <div className="px-4 pb-4"><EnlightenmentPanel /></div>
      </details>
    </div>
  )
}
