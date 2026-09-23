import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { parseEventEffect, type DailyEvent, type EventEffect } from '../types'
import { rollDailyEvent, createDailyEvent } from '../lib/events'
import { asRecord, localStorageJSON } from './persist'

function sanitizeEvent(raw: unknown): DailyEvent | null {
  const r = asRecord(raw)
  if (typeof r.id !== 'string' || typeof r.effect !== 'string') return null
  if (!parseEventEffect(r.effect)) return null
  return {
    id: r.id,
    name: typeof r.name === 'string' ? r.name : r.id,
    description: typeof r.description === 'string' ? r.description : '',
    effect: r.effect,
    triggeredAt: typeof r.triggeredAt === 'string' ? r.triggeredAt : new Date().toISOString(),
    resolved: r.resolved === true,
  }
}

interface EventStore {
  currentEvent: DailyEvent | null
  lastEventDate: string | null
  resolvedEvents: string[]
  checkDailyEvent: () => void
  resolveEvent: () => void
  getActiveBoost: () => EventEffect | null
}

export const useEventStore = create<EventStore>()(
  persist(
    (set, get) => ({
      currentEvent: null,
      lastEventDate: null,
      resolvedEvents: [],

      checkDailyEvent: () => {
        const today = new Date().toISOString().slice(0, 10)
        const lastDate = get().lastEventDate
        const lastDay = lastDate ? new Date(lastDate).toISOString().slice(0, 10) : null

        if (lastDay === today) return

        const template = rollDailyEvent(get().resolvedEvents)
        if (!template) return
        const event = createDailyEvent(template)
        set({ currentEvent: event, lastEventDate: new Date().toISOString() })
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
        return parseEventEffect(currentEvent.effect)
      },
    }),
    {
      name: 'event-store',
      storage: localStorageJSON(),
      version: 2,
      partialize: (s) => ({
        currentEvent: s.currentEvent,
        lastEventDate: s.lastEventDate,
        resolvedEvents: s.resolvedEvents,
      }),
      migrate: (persisted) => {
        const r = asRecord(persisted)
        return {
          currentEvent: r.currentEvent ? sanitizeEvent(r.currentEvent) : null,
          lastEventDate: typeof r.lastEventDate === 'string' ? r.lastEventDate : null,
          resolvedEvents: Array.isArray(r.resolvedEvents)
            ? r.resolvedEvents.filter((id): id is string => typeof id === 'string')
            : [],
        } as EventStore
      },
    },
  ),
)
