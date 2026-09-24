import { useMemo, useRef, useState } from 'react'
import { useQiStore } from '../../store/qiStore'
import { useCultivationStore } from '../../store/cultivationStore'
import { getQiGainMultiplier } from '../../store/enlightenmentStore'
import { QI_TYPES } from '../../lib/qi-types'
import type { QiTypeRarity } from '../../types'

const QI_BY_NAME = new Map(QI_TYPES.map((q) => [q.name, q]))

const RELEASE_VALUES: Record<QiTypeRarity, number> = {
  common: 50,
  uncommon: 100,
  rare: 200,
  very_rare: 400,
  transcendent: 800,
  absolute: 1600,
}

const RARITY_COLORS: Record<QiTypeRarity, string> = {
  common: 'text-stone-400',
  uncommon: 'text-green-400',
  rare: 'text-sky-400',
  very_rare: 'text-purple-400',
  transcendent: 'text-amber-400',
  absolute: 'text-red-400',
}

const RARITY_BG: Record<QiTypeRarity, string> = {
  common: 'bg-stone-800/40 border-stone-700',
  uncommon: 'bg-green-950/30 border-green-800/40',
  rare: 'bg-sky-950/30 border-sky-800/40',
  very_rare: 'bg-purple-950/30 border-purple-800/40',
  transcendent: 'bg-amber-950/30 border-amber-800/40',
  absolute: 'bg-red-950/30 border-red-800/40',
}

export function QiReleasePanel() {
  const inventory = useQiStore((s) => s.inventory)
  const releaseQi = useQiStore((s) => s.releaseQi)
  const releaseAll = useQiStore((s) => s.releaseAll)
  const addQi = useCultivationStore((s) => s.addQi)
  const [lastReleased, setLastReleased] = useState<string | null>(null)
  const timerRef = useRef<number | null>(null)

  const collected = useMemo(
    () =>
      Object.entries(inventory)
        .filter(([, count]) => count > 0)
        .sort(([, a], [, b]) => b - a),
    [inventory],
  )

  const flash = (msg: string) => {
    setLastReleased(msg)
    if (timerRef.current) window.clearTimeout(timerRef.current)
    timerRef.current = window.setTimeout(() => setLastReleased(null), 2000)
  }

  const handleRelease = (name: string) => {
    const type = QI_BY_NAME.get(name)
    if (!type) return
    if ((useQiStore.getState().inventory[name] ?? 0) < 1) return

    const value = Math.floor(RELEASE_VALUES[type.rarity] * getQiGainMultiplier())
    releaseQi(name, 1)
    addQi(value)
    flash(name)
  }

  const handleReleaseAll = () => {
    let totalQi = 0
    for (const [name, count] of collected) {
      const type = QI_BY_NAME.get(name)
      if (!type) continue
      totalQi += count * RELEASE_VALUES[type.rarity]
    }
    if (totalQi <= 0) return
    releaseAll()
    addQi(Math.floor(totalQi * getQiGainMultiplier()))
    flash('all')
  }

  if (collected.length === 0) {
    return (
      <div className="bg-stone-800/20 border border-stone-700/50 rounded-lg p-4 text-center text-stone-500 text-sm">
        No elemental Qi collected yet. Complete tasks for a chance to discover new Qi types.
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-stone-300">Elemental Qi Inventory</h3>
        <button
          onClick={handleReleaseAll}
          aria-label={`Release all ${collected.length} Qi types`}
          className="text-xs px-3 py-1.5 bg-stone-700 rounded hover:bg-stone-600 text-stone-300 transition-colors"
        >
          Release All
        </button>
      </div>

      {lastReleased && (
        <div role="status" className="text-xs text-emerald-400 animate-pulse">
          {lastReleased === 'all'
            ? 'All elemental Qi released into your dantian!'
            : `${lastReleased} released into your dantian!`}
        </div>
      )}

      <div className="space-y-1.5">
        {collected
          .map(([name, count]) => {
            const type = QI_BY_NAME.get(name)
            if (!type) return null
            const color = RARITY_COLORS[type.rarity]
            const bg = RARITY_BG[type.rarity]
            const releaseValue = Math.floor(RELEASE_VALUES[type.rarity] * getQiGainMultiplier())

            return (
              <div
                key={name}
                className={`flex items-center justify-between px-3 py-2 rounded border ${bg}`}
              >
                <div className="flex items-center gap-2">
                  <span className={`text-sm font-medium ${color}`}>{name}</span>
                  <span className="text-xs text-stone-500">×{count}</span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-xs text-stone-500">+{releaseValue} Qi each</span>
                  <button
                    onClick={() => handleRelease(name)}
                    aria-label={`Release one ${name} Qi for ${releaseValue} energy`}
                    className="text-xs px-2 py-1 bg-emerald-800/60 rounded hover:bg-emerald-700 text-emerald-200 transition-colors"
                  >
                    Release
                  </button>
                </div>
              </div>
            )
          })}
      </div>
    </div>
  )
}
