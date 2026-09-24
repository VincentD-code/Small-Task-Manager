import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { EVENT_EFFECT_TYPES, parseEventEffect, type DailyEvent, type EventEffect } from '../types'
import { rollDailyEvent, createDailyEvent } from '../lib/events'
import { STORE_SCHEMA_VERSION, asRecord, clampInt, isNewerPersistedVersion, localStorageJSON } from './persist'

export function sanitizeEvent(raw: unknown): DailyEvent | null {
  const r = asRecord(raw)
  if (typeof r.id !== 'string' || typeof r.effect !== 'string') return null
  const effect = parseEventEffect(r.effect)
  if (!effect || !EVENT_EFFECT_TYPES.has(effect.type)) return null
  const triggeredAt = typeof r.triggeredAt === 'string' && !Number.isNaN(Date.parse(r.triggeredAt))
    ? r.triggeredAt
    : new Date().toISOString()
  return {
    id: r.id,
    name: typeof r.name === 'string' ? r.name : r.id,
    description: typeof r.description === 'string' ? r.description : '',
    effect: r.effect,
    triggeredAt,
    resolved: r.resolved === true,
  }
}

function sanitizeDate(raw: unknown): string | null {
  if (typeof raw !== 'string' || Number.isNaN(Date.parse(raw))) return null
  return raw
}

// resolvedEvents feeds rollDailyEvent's exclusion list; the pool falls back
// to the full list once exhausted, so history older than the pool is pure
// bloat — keep only the most recent cycle plus the current one.
const MAX_RESOLVED_HISTORY = 20

function sanitizeResolved(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const out: string[] = []
  for (const id of raw) {
    if (typeof id !== 'string' || !id || seen.has(id)) continue
    seen.add(id)
    out.push(id)
  }
  return out.slice(-MAX_RESOLVED_HISTORY)
}

interface EventStore {
  currentEvent: DailyEvent | null
  lastEventDate: string | null
  resolvedEvents: string[]
  /** Stored grace days from streak_protect events; one is burned per late completion. */
  bonusGraceDays: number
  checkDailyEvent: () => void
  resolveEvent: () => void
  addBonusGrace: (days: number) => void
  consumeBonusGrace: () => boolean
  getActiveBoost: () => EventEffect | null
}

export const useEventStore = create<EventStore>()(
  persist(
    (set, get) => ({
      currentEvent: null,
      lastEventDate: null,
      resolvedEvents: [],
      bonusGraceDays: 0,

      checkDailyEvent: () => {
        const today = new Date().toISOString().slice(0, 10)
        const lastDate = sanitizeDate(get().lastEventDate)
        const lastDay = lastDate ? new Date(lastDate).toISOString().slice(0, 10) : null

        if (lastDay === today) return

        const { currentEvent } = get()
        if (currentEvent && !currentEvent.resolved) {
          // Carry the unclaimed event instead of destroying its reward.
          set({ lastEventDate: new Date().toISOString() })
          return
        }

        const template = rollDailyEvent(get().resolvedEvents)
        if (!template) return
        const event = createDailyEvent(template)
        set({ currentEvent: event, lastEventDate: new Date().toISOString() })
      },

      resolveEvent: () => {
        const { currentEvent } = get()
        if (!currentEvent || currentEvent.resolved) return
        set((state) => ({
          currentEvent: {
            ...currentEvent,
            resolved: true,
          },
          resolvedEvents: sanitizeResolved([...state.resolvedEvents, currentEvent.id]),
        }))
      },

      addBonusGrace: (days) => {
        if (!Number.isInteger(days) || days <= 0) return
        set((state) => ({ bonusGraceDays: Math.min(365, state.bonusGraceDays + days) }))
      },

      consumeBonusGrace: () => {
        if (get().bonusGraceDays <= 0) return false
        set((state) => ({ bonusGraceDays: Math.max(0, state.bonusGraceDays - 1) }))
        return true
      },

      getActiveBoost: () => {
        // Day-long passive (currently only double_drop is consumed passively
        // by task completion), so it applies whether or not it was claimed.
        const { currentEvent } = get()
        if (!currentEvent) return null
        const effect = parseEventEffect(currentEvent.effect)
        if (!effect || !EVENT_EFFECT_TYPES.has(effect.type)) return null
        return effect
      },
    }),
    {
      name: 'event-store',
      storage: localStorageJSON(),
      version: STORE_SCHEMA_VERSION,
      partialize: (s) => ({
        currentEvent: s.currentEvent,
        lastEventDate: s.lastEventDate,
        resolvedEvents: s.resolvedEvents,
        bonusGraceDays: s.bonusGraceDays,
      }),
      migrate: (persisted, version) => {
        if (isNewerPersistedVersion(version)) {
          return { currentEvent: null, lastEventDate: null, resolvedEvents: [], bonusGraceDays: 0 } as EventStore
        }
        const r = asRecord(persisted)
        return {
          currentEvent: r.currentEvent ? sanitizeEvent(r.currentEvent) : null,
          lastEventDate: sanitizeDate(r.lastEventDate),
          resolvedEvents: sanitizeResolved(r.resolvedEvents),
          bonusGraceDays: clampInt(r.bonusGraceDays, 0, 365, 0),
        } as EventStore
      },
    },
  ),
)
