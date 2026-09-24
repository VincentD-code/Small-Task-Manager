import { useState } from 'react'
import { useEnlightenmentStore, ENLIGHTENMENT_PERKS } from '../../store/enlightenmentStore'

export function EnlightenmentPanel() {
  const points = useEnlightenmentStore((s) => s.points)
  const perkLevels = useEnlightenmentStore((s) => s.perkLevels)
  const purchasePerk = useEnlightenmentStore((s) => s.purchasePerk)
  const [deniedId, setDeniedId] = useState<string | null>(null)

  const handlePurchase = (perkId: string) => {
    if (!purchasePerk(perkId)) {
      setDeniedId(perkId)
      setTimeout(() => setDeniedId((cur) => (cur === perkId ? null : cur)), 2500)
    }
  }

  return (
    <div className="bg-stone-800/40 border border-stone-700 rounded-lg p-4 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-stone-300">Enlightenment</h3>
        <span className="text-xs text-stone-400">{points} ◎ available</span>
      </div>

      <div className="text-xs text-stone-500">
        Earn ~1–4 ◎ per task (more for harder tasks and long streaks). Spend it on insights and improvements.
      </div>

      <div className="space-y-1.5">
        {ENLIGHTENMENT_PERKS.map((perk) => {
          const level = perkLevels[perk.id] ?? 0
          const cost = perk.costPerLevel * (level + 1)
          const maxed = level >= perk.maxLevel
          const affordable = points >= cost

          return (
            <div
              key={perk.id}
              className={`flex items-center justify-between px-3 py-2 rounded border ${
                maxed
                  ? 'bg-stone-800/20 border-stone-700/30 opacity-50'
                  : 'bg-stone-800/40 border-stone-700'
              }`}
            >
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm text-stone-200">{perk.name}</span>
                  <span className="text-xs text-stone-500">
                    {perk.maxLevel > 1 ? `Lv.${level}/${perk.maxLevel}` : ''}
                    {level > 0 ? ' ✓' : ''}
                  </span>
                </div>
                <p className="text-xs text-stone-500" title={perk.description}>{perk.description}</p>
                {deniedId === perk.id && (
                  <p role="alert" className="text-xs text-red-400">Not enough ◎ yet — complete more tasks.</p>
                )}
              </div>
              <button
                onClick={() => handlePurchase(perk.id)}
                disabled={!affordable || maxed}
                aria-label={maxed ? `${perk.name} learned` : `Learn ${perk.name} for ${cost} enlightenment`}
                className="ml-3 flex-shrink-0 text-xs px-2.5 py-1.5 rounded font-medium transition-colors disabled:opacity-30 disabled:cursor-not-allowed enabled:bg-indigo-700 enabled:hover:bg-indigo-600 text-indigo-200"
              >
                {maxed ? 'Learned' : `${cost} ◎`}
              </button>
            </div>
          )
        })}
      </div>
    </div>
  )
}
