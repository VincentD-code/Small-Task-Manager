import { useCultivationStore } from '../../store/cultivationStore'
import { useQiStore } from '../../store/qiStore'
import { calculateTreeStage, getTreeStageName } from '../../engine/cultivation'

const STAGE_COLORS: Record<number, string> = {
  0: 'bg-stone-700',
  1: 'bg-stone-600',
  2: 'bg-stone-500',
  3: 'bg-amber-800',
  4: 'bg-amber-700',
  5: 'bg-emerald-800',
  6: 'bg-emerald-700',
  7: 'bg-emerald-600',
  8: 'bg-cyan-700',
  9: 'bg-purple-700',
  10: 'bg-amber-500',
}

const STAGE_GLOW: Record<number, string> = {
  0: '',
  1: '',
  2: '',
  3: '',
  4: '',
  5: 'shadow-emerald-500/20',
  6: 'shadow-emerald-400/30',
  7: 'shadow-emerald-300/40',
  8: 'shadow-cyan-400/40',
  9: 'shadow-purple-400/50',
  10: 'shadow-amber-400/60',
}

export function TreeDisplay() {
  const { progress } = useCultivationStore()
  const { getTopTypes } = useQiStore()
  const stage = calculateTreeStage(progress.realmRank, progress.currentCap)
  const topQi = getTopTypes(3)
  const color = STAGE_COLORS[stage] ?? 'bg-stone-700'
  const glow = STAGE_GLOW[stage] ?? ''

  return (
    <div className={`flex flex-col items-center justify-center p-8 rounded-lg border border-stone-700 bg-stone-900/50 ${glow} shadow-lg`}>
      <div className="text-6xl mb-2">
        {stage === 0 && '🌰'}
        {stage === 1 && '🌱'}
        {stage === 2 && '🌿'}
        {stage === 3 && '🌲'}
        {stage >= 4 && stage <= 7 && '🌳'}
        {stage === 8 && '🌳'}
        {stage === 9 && '🌳'}
        {stage === 10 && '🌳'}
      </div>

      <div className={`w-32 h-32 rounded-full ${color} opacity-60 flex items-center justify-center`}>
        <div className={`w-24 h-24 rounded-full ${color} opacity-80`}>
          <div className={`w-16 h-16 rounded-full ${color} mx-auto mt-4`} />
        </div>
      </div>

      <p className="mt-3 text-lg font-semibold text-stone-200">{getTreeStageName(stage)}</p>
      <p className="text-sm text-stone-500">
        {Math.round((progress.realmRank / Math.max(1, progress.currentCap)) * 100)}% of max cap
      </p>

      {topQi.length > 0 && (
        <div className="mt-3 flex gap-2">
          {topQi.map(([type]) => (
            <span key={type} className="text-xs px-2 py-0.5 rounded-full bg-stone-700 text-stone-300">
              {type}
            </span>
          ))}
        </div>
      )}
    </div>
  )
}
