/**
 * Every localStorage key the app uses, in one list, plus safe accessors.
 *
 * Backup, Restore and Reset read this registry, so a new key can't be
 * forgotten by one of them (review E7 happened because there was no list).
 * Add a key here before using it anywhere.
 */

import { durableGet, durableRemove, durableSet, flushDurable, isDurable } from './durable'

export type KeyKind = 'store' | 'pref' | 'dev' | 'legacy'

export interface StorageKey {
  key: string
  kind: KeyKind
  /** Written into Backup files and replaced by Restore. */
  backup: boolean
  /** Removed by Reset. */
  reset: boolean
  what: string
}

const k = (key: string, kind: KeyKind, what: string, backup = false, reset = true): StorageKey => ({ key, kind, backup, reset, what })

export const STORAGE_KEYS: readonly StorageKey[] = [
  // Persisted zustand stores (schema version in state/persist.ts).
  k('task-store', 'store', 'tasks', true),
  k('tree-growth-store', 'store', 'live tree, Grove, unlocked species', true),
  k('fruit-store', 'store', "current season's fruits", true),
  k('achievement-store', 'store', 'achievement unlock dates', true),
  // UI preferences.
  k('task-tree-tab', 'pref', 'last open tab'),
  k('task-tree-sort', 'pref', 'task list sort'),
  k('task-tree-taskwood', 'pref', 'Taskwood view'),
  k('task-tree-light', 'pref', 'light direction'),
  k('task-tree-sound', 'pref', 'sound on/off'),
  k('task-tree-welcome', 'pref', 'first-run welcome dismissed'),
  k('task-tree-theme', 'pref', 'light / dark / system'),
  k('task-tree-weather', 'pref', 'seasonal weather: auto / north / south / off'),
  k('task-tree-sky', 'pref', 'sky behind the tree: auto / day / night'),
  k('task-tree-notify', 'pref', "'off' = no system notifications for reminders"),
  k('task-tree-focus', 'pref', "today's focus tasks (one day only)"),
  k('task-tree-last-backup', 'pref', 'when a Backup was last downloaded (ms)'),
  k('task-tree-backup-nudge', 'pref', 'when the backup reminder last showed (ms)'),
  // Developer knobs.
  k('task-tree-dev', 'dev', 'show the Dev tab in production builds'),
  k('task-tree-wind', 'dev', 'foliage wind'),
  k('task-tree-particles', 'dev', 'particle layer'),
  k('task-tree-branch-mesh', 'dev', 'tapered branch strips'),
  k('task-tree-layer-solo', 'dev', 'foliage layer solo lens'),
  k('task-tree-custom-canopies', 'dev', 'Dev-tab canopy presets'),
  // Old keys, read once as fallbacks or simply cleared.
  ...[
    'spirit-bonsai-tab', 'spirit-bonsai-dev', 'spirit-bonsai-wind', 'spirit-bonsai-particles',
    'spirit-bonsai-branch-mesh', 'cultivation-store', 'qi-store', 'rebirth-store',
    'enlightenment-store', 'event-store', 'collection-store',
  ].map((key) => k(key, 'legacy', 'pre-pivot or pre-rebrand key')),
]

/** Keys that go into a Backup file (the four stores). */
export const BACKUP_KEYS: readonly string[] = STORAGE_KEYS.filter((s) => s.backup).map((s) => s.key)
/** Keys Reset removes. */
export const RESET_KEYS: readonly string[] = STORAGE_KEYS.filter((s) => s.reset).map((s) => s.key)

function warn(action: string, key: string, err: unknown): void {
  // Storage can throw (private mode, quota, disabled). The app keeps going,
  // but say so in development instead of failing silently.
  if (import.meta.env?.DEV) console.warn(`[storage] ${action} ${key} failed`, err)
}

/**
 * Storage that never throws: reads return null, writes report false. The
 * four store keys go to durable storage (IndexedDB mirror, `durable.ts`)
 * once it is loaded; everything else stays in localStorage.
 */
export const safeStorage = {
  get(key: string): string | null {
    if (isDurable(key)) return durableGet(key)
    try {
      return typeof localStorage === 'undefined' ? null : localStorage.getItem(key)
    } catch (err) {
      warn('read', key, err)
      return null
    }
  },
  set(key: string, value: string): boolean {
    if (isDurable(key)) {
      durableSet(key, value)
      return true
    }
    try {
      localStorage.setItem(key, value)
      return true
    } catch (err) {
      warn('write', key, err)
      return false
    }
  },
  remove(key: string): void {
    if (isDurable(key)) {
      durableRemove(key)
      return
    }
    try {
      localStorage.removeItem(key)
    } catch (err) {
      warn('remove', key, err)
    }
  },
}

/** Reload once every pending durable write has landed (restore, reset, dev knobs). */
export function reloadWhenSaved(): void {
  void flushDurable().finally(() => location.reload())
}
