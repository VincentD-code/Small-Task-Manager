import { useEffect } from 'react'
import { useCultivationStore } from '../../store/cultivationStore'
import { useQiStore } from '../../store/qiStore'
import { useCollectionStore } from '../../store/collectionStore'
import { useEventStore } from '../../store/eventStore'
import { useRebirthStore } from '../../store/rebirthStore'
import { getQiGainMultiplier } from '../../store/enlightenmentStore'
import { EVENT_POOL } from '../../lib/events'

export function DailyEventPanel() {
  const currentEvent = useEventStore((s) => s.currentEvent)
  const checkDailyEvent = useEventStore((s) => s.checkDailyEvent)
  const resolveEvent = useEventStore((s) => s.resolveEvent)
  const addBonusGrace = useEventStore((s) => s.addBonusGrace)
  const addQi = useCultivationStore((s) => s.addQi)
  const addQiType = useQiStore((s) => s.addQiType)
  const unlock = useCollectionStore((s) => s.unlock)
  const addSpiritEssence = useRebirthStore((s) => s.addSpiritEssence)

  useEffect(() => {
    checkDailyEvent()
  }, [checkDailyEvent])

  if (!currentEvent) return null

  const template = EVENT_POOL.find((e) => e.id === currentEvent.id)
  if (!template) return null

  if (currentEvent.resolved) {
    if (template.effectType !== 'double_drop') return null
    return (
      <div className="bg-gradient-to-r from-amber-900/30 to-purple-900/30 border border-amber-600/30 rounded-lg p-4 space-y-1">
        <h3 className="text-sm font-semibold text-amber-300">Daily Event</h3>
        <p className="text-sm text-stone-300">{template.name} is active — double elemental Qi drops today.</p>
      </div>
    )
  }

  const handleClaim = () => {
    switch (template.effectType) {
      case 'qi_grant':
        addQi(Math.floor(template.effectValue * getQiGainMultiplier()))
        break
      case 'free_qi_types': {
        const granted: string[] = []
        for (let i = 0; i < template.effectValue; i++) {
          const qiNames = Object.entries(useQiStore.getState().inventory)
            .filter(([, v]) => v === 0)
            .map(([n]) => n)
          if (qiNames.length === 0) break
          const name = qiNames[Math.floor(Math.random() * qiNames.length)]
          addQiType(name)
          unlock('qi_types', name)
          granted.push(name)
        }
        if (granted.length === 0) {
          // All types owned: fall back to raw Qi so the day never fizzles.
          addQi(Math.floor(200 * getQiGainMultiplier()))
        }
        break
      }
      case 'bonus_essence':
        addSpiritEssence(template.effectValue)
        break
      case 'streak_protect':
        addBonusGrace(template.effectValue)
        break
      case 'double_drop':
        // Passive while unresolved: TaskList rolls twice. Claiming banks it.
        break
    }
    resolveEvent()
  }

  return (
    <div className="bg-gradient-to-r from-amber-900/30 to-purple-900/30 border border-amber-600/30 rounded-lg p-4 space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-amber-300">Daily Event</h3>
        <span className="text-xs text-stone-500" title="Daily rotation ticks at UTC midnight">
          {new Date(currentEvent.triggeredAt).toISOString().slice(0, 10)} (UTC)
        </span>
      </div>
      <p className="text-base font-medium text-stone-100">{template.name}</p>
      <p className="text-sm text-stone-400">{template.description}</p>
      <p className="text-xs text-amber-200/80">
        {template.effectType === 'qi_grant' && `Reward: ~${Math.floor(template.effectValue * getQiGainMultiplier())} Qi`}
        {template.effectType === 'double_drop' && 'Reward: double elemental Qi drops all day (already active)'}
        {template.effectType === 'bonus_essence' && `Reward: +${template.effectValue} Spirit Essence`}
        {template.effectType === 'streak_protect' && `Reward: +${template.effectValue} streak grace days`}
        {template.effectType === 'free_qi_types' && `Reward: ${template.effectValue} new elemental Qi types`}
      </p>
      <button
        onClick={handleClaim}
        aria-label={template.effectType === 'double_drop' ? `Acknowledge daily event: ${template.name}` : `Claim daily event reward: ${template.name}`}
        className="px-4 py-2 rounded font-medium bg-amber-700 hover:bg-amber-600 text-white text-sm transition-colors"
      >
        {template.effectType === 'double_drop' ? 'Acknowledge' : 'Claim Reward'}
      </button>
    </div>
  )
}
