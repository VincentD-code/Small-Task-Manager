import { useEffect } from 'react'
import { useCultivationStore } from '../../store/cultivationStore'
import { useQiStore } from '../../store/qiStore'
import { useEventStore } from '../../store/eventStore'
import { EVENT_POOL } from '../../lib/events'

export function DailyEventPanel() {
  const currentEvent = useEventStore((s) => s.currentEvent)
  const checkDailyEvent = useEventStore((s) => s.checkDailyEvent)
  const resolveEvent = useEventStore((s) => s.resolveEvent)
  const addQi = useCultivationStore((s) => s.addQi)
  const addQiType = useQiStore((s) => s.addQiType)

  useEffect(() => {
    checkDailyEvent()
  }, [checkDailyEvent])

  if (!currentEvent || currentEvent.resolved) return null

  const template = EVENT_POOL.find((e) => e.id === currentEvent.id)
  if (!template) return null

  const handleClaim = () => {
    switch (template.effectType) {
      case 'qi_grant':
        addQi(template.effectValue)
        break
      case 'free_qi_types':
        for (let i = 0; i < template.effectValue; i++) {
          const qiNames = Object.entries(useQiStore.getState().inventory)
            .filter(([, v]) => v === 0)
            .map(([n]) => n)
          if (qiNames.length === 0) break
          addQiType(qiNames[Math.floor(Math.random() * qiNames.length)])
        }
        break
    }
    resolveEvent()
  }

  return (
    <div className="bg-gradient-to-r from-amber-900/30 to-purple-900/30 border border-amber-600/30 rounded-lg p-4 space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-amber-300">Daily Event</h3>
        <span className="text-xs text-stone-500">
          {new Date(currentEvent.triggeredAt).toLocaleDateString()}
        </span>
      </div>
      <p className="text-base font-medium text-stone-100">{template.name}</p>
      <p className="text-sm text-stone-400">{template.description}</p>
      <button
        onClick={handleClaim}
        aria-label={`Claim daily event reward: ${template.name}`}
        className="px-4 py-2 rounded font-medium bg-amber-700 hover:bg-amber-600 text-white text-sm transition-colors"
      >
        Claim Reward
      </button>
    </div>
  )
}
