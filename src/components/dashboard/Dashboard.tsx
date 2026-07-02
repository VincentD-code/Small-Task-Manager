import { useCultivationStore } from '../../store/cultivationStore'
import { useQiStore } from '../../store/qiStore'
import { useTaskStore } from '../../store/taskStore'
import { useRebirthStore } from '../../store/rebirthStore'
import { getRealmInfo } from '../../lib/realms'
import { getTreeStageName, calculateTreeStage } from '../../engine/cultivation'

export function Dashboard() {
  const { progress } = useCultivationStore()
  const { getTotalQiTypes, getTopTypes } = useQiStore()
  const { tasks, getCompletedToday } = useTaskStore()
  const { count, spiritEssence, statUpgrades } = useRebirthStore()

  const treeStage = calculateTreeStage(progress.realmRank, progress.currentCap)
  const realmInfo = getRealmInfo(progress.realmRank)
  const completedToday = getCompletedToday()
  const activeTasks = tasks.filter((t) => !t.isCompleted).length
  const topQiTypes = getTopTypes(3)
  const totalQiTypes = getTotalQiTypes()

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold text-stone-100">Dashboard</h2>

      <div className="grid grid-cols-2 gap-3">
        <div className="bg-stone-800/40 border border-stone-700 rounded-lg p-3">
          <div className="text-2xl font-bold text-emerald-400">Stage {treeStage}</div>
          <div className="text-sm text-stone-400">{getTreeStageName(treeStage)}</div>
        </div>

        <div className="bg-stone-800/40 border border-stone-700 rounded-lg p-3">
          <div className="text-2xl font-bold text-amber-400">{progress.realmRank}</div>
          <div className="text-sm text-stone-400">
            {realmInfo?.name.split('/')[0]?.trim() ?? 'Mortal'}
          </div>
          <div className="text-xs text-stone-500">Cap: {progress.currentCap}</div>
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

      {topQiTypes.length > 0 && (
        <div className="bg-stone-800/40 border border-stone-700 rounded-lg p-3">
          <h3 className="text-sm font-medium text-stone-300 mb-2">Top Elemental Qi</h3>
          <div className="space-y-1">
            {topQiTypes.map(([type, amount]) => (
              <div key={type} className="flex justify-between text-sm">
                <span className="text-stone-400">{type}</span>
                <span className="text-stone-300">{amount}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="bg-stone-800/40 border border-stone-700 rounded-lg p-3">
        <h3 className="text-sm font-medium text-stone-300 mb-2">Stat Upgrades</h3>
        <div className="grid grid-cols-3 gap-2 text-xs">
          {(Object.entries(statUpgrades) as [string, number][]).map(([stat, level]) => (
            <div key={stat} className="text-stone-400">
              <span className="text-stone-500">{stat}:</span> {level}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
