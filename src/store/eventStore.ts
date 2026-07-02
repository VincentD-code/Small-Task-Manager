import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import type { DailyEvent } from '../types'
import { rollDailyEvent, createDailyEvent } from '../lib/events'

interface EventStore {
  currentEvent: DailyEvent | null
  lastEventDate: string | null
  resolvedEvents: string[]
  checkDailyEvent: () => void
  resolveEvent: () => void
  getActiveBoost: () => { type: string; value: number } | null
}

export const useEventStore = create<EventStore>()(
  persist(
    (set, get) => ({
      currentEvent: null,
      lastEventDate: null,
      resolvedEvents: [],

      checkDailyEvent: () => {
        const today = new Date().toDateString()
        const lastDate = get().lastEventDate

        if (lastDate === today) return

        const template = rollDailyEvent(get().resolvedEvents)
        const event = createDailyEvent(template)
        set({ currentEvent: event, lastEventDate: today })
      },

      resolveEvent: () => {
        const { currentEvent } = get()
        if (!currentEvent) return
        set((state) => ({
          currentEvent: {
            ...currentEvent,
            resolved: true,
          },
          resolvedEvents: [...state.resolvedEvents, currentEvent.id],
        }))
      },

      getActiveBoost: () => {
        const { currentEvent } = get()
        if (!currentEvent || currentEvent.resolved) return null
        const [type, valueStr] = currentEvent.effect.split(':')
        return { type, value: Number(valueStr) }
      },
    }),
    {
      name: 'event-store',
      storage: createJSONStorage(() => localStorage),
    },
  ),
)
