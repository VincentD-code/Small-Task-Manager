/**
 * Keeps several open windows or tabs of the app on the same data. Each one
 * holds the stores in memory and saves them whole, so without this the last
 * window to save would silently undo what another had just done.
 *
 * Every save is sent to the other windows, which take it over at once.
 * Saves made in one go (a completion writes tasks, fruits and tree) travel
 * as one message, so no window ever acts on half of a change.
 */
import { applyExternalWrite, onDurableWrite } from '../platform/durable'
import { ICS_KEY } from '../platform/storage'
import { useAchievementStore } from './achievementStore'
import { useFruitStore } from './fruitStore'
import { reloadIcsCalendars } from './ics-calendars'
import { useTaskStore } from './taskStore'
import { useTreeGrowthStore } from './treeGrowthStore'

/** Time for the other window's deletes to reach IndexedDB. */
const RESET_SETTLE_MS = 500
const CHANNEL = 'store-sync'

type Saves = Record<string, string | null>

/** The part of BroadcastChannel used here (tests pass a fake). */
export interface SyncChannel {
  postMessage(message: unknown): void
  onmessage: ((event: MessageEvent) => void) | null
  close(): void
}

const STORES = [useTaskStore, useFruitStore, useTreeGrowthStore, useAchievementStore] as const

let fromOther = false

/**
 * True while the app reacts to another window's change. That window already
 * records what follows from it (unlocks) and announces it, so this one
 * must not do it a second time.
 */
export const isFromOtherWindow = () => fromOther

function takeOver(keys: readonly string[]): void {
  if (keys.includes(ICS_KEY)) reloadIcsCalendars()
  const changed = STORES.filter((s) => keys.includes(s.persist.getOptions().name ?? ''))
  if (changed.length === 0) return
  fromOther = true
  for (const store of changed) void store.persist.rehydrate()
  // React has rendered and run its effects before the next timer.
  setTimeout(() => {
    fromOther = false
  }, 0)
}

function openChannel(): SyncChannel | null {
  return typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(CHANNEL)
}

/** Start syncing; returns a stop function (tests). Called once at boot. */
export function installWindowSync(channel: SyncChannel | null = openChannel()): () => void {
  let pending: Saves | null = null
  const offWrite = onDurableWrite((key, value) => {
    if (!channel) return
    if (!pending) {
      pending = {}
      queueMicrotask(() => {
        channel.postMessage(pending)
        pending = null
      })
    }
    pending[key] = value
  })
  if (channel) {
    channel.onmessage = (event) => {
      const saves = event.data as Saves
      // A removed store is a Reset or Restore: start afresh, once it has landed.
      if (Object.values(saves).includes(null)) {
        setTimeout(() => location.reload(), RESET_SETTLE_MS)
        return
      }
      for (const [key, value] of Object.entries(saves)) applyExternalWrite(key, value)
      takeOver(Object.keys(saves))
    }
  }
  // Without IndexedDB the stores sit in localStorage, which tells other windows itself.
  const onStorage = (e: StorageEvent) => {
    if (e.key !== null && e.newValue !== null) takeOver([e.key])
  }
  window.addEventListener('storage', onStorage)
  return () => {
    offWrite()
    channel?.close()
    window.removeEventListener('storage', onStorage)
  }
}
