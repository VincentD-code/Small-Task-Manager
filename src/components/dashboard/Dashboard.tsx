import { useCultivationStore } from '../../store/cultivationStore'
import { useQiStore } from '../../store/qiStore'
import { useTaskStore } from '../../store/taskStore'
import { useRebirthStore } from '../../store/rebirthStore'
import { getRealmInfo } from '../../lib/realms'
import { getTreeStageName, calculateTreeStage } from '../../engine/cultivation'
import { RebirthPanel } from '../rebirth/RebirthPanel'
import { DailyEventPanel } from '../events/DailyEventPanel'
import { EnlightenmentPanel } from '../enlightenment/EnlightenmentPanel'
import { QiReleasePanel } from '../qi/QiReleasePanel'

export function Dashboard() {
  const cycleQi = useCultivationStore((s) => s.progress.cycleQi)
  const currentCap = useCultivationStore((s) => s.progress.currentCap)
  const realmRank = useCultivationStore((s) => s.progress.realmRank)
  const inventory = useQiStore((s) => s.inventory)
  const tasks = useTaskStore((s) => s.tasks)
  const count = useRebirthStore((s) => s.count)
  const spiritEssence = useRebirthStore((s) => s.spiritEssence)

  const treeStage = calculateTreeStage(cycleQi, currentCap)
  const realmInfo = getRealmInfo(realmRank)
  // UTC-day standard, shared with task streaks and daily events: "today" ticks
  // at UTC midnight for every player, keeping streaks comparable and stable.
  const completedToday = tasks.filter((t) => {
    if (!t.completedAt) return false
    return new Date(t.completedAt).toISOString().slice(0, 10) === new Date().toISOString().slice(0, 10)
  }).length
  const activeTasks = tasks.filter((t) => !t.isCompleted).length
  const totalQiTypes = Object.values(inventory).filter((v) => v > 0).length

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
          <div className="text-xs text-stone-500">Cap: {currentCap}</div>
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

      <QiReleasePanel />

      <RebirthPanel />
      <EnlightenmentPanel />
    </div>
  )
}
