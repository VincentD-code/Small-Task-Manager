/**
 * Backup files: build, read, summarise and apply them.
 *
 * A backup is `{ app, version: 1, exportedAt, stores }`, where `stores`
 * holds the raw persisted string of each backup key (the four stores). The
 * same shape is used for automatic snapshots (`snapshots.ts`), so
 * restoring either goes through one checked path.
 */
import { STORE_SCHEMA_VERSION } from '../state/persist'
import { asRecord, MAX_JSON_FILE_BYTES } from '../domain/sanitize'
import { BACKUP_KEYS, safeStorage } from './storage'

export const LAST_BACKUP_KEY = 'task-tree-last-backup'
export const BACKUP_NUDGE_KEY = 'task-tree-backup-nudge'

/** A stored time in ms, or null. */
export function readTime(key: string): number | null {
  const n = Number(safeStorage.get(key))
  return Number.isFinite(n) && n > 0 ? n : null
}

export type StoreStrings = Record<string, string | null>

export interface BackupFile {
  app: 'task-tree'
  version: 1
  exportedAt: string
  stores: StoreStrings
}

/** What a backup holds, for the confirm dialog. */
export interface BackupSummary {
  tasks: number
  fruits: number
  /** Grove seasons. */
  seasons: number
  achievements: number
}

export interface ParsedBackup {
  exportedAt: string | null
  stores: StoreStrings
  summary: BackupSummary
}

/** The current saved stores, as raw strings. */
export function collectStores(): StoreStrings {
  const out: StoreStrings = {}
  for (const k of BACKUP_KEYS) out[k] = safeStorage.get(k)
  return out
}

export function makeBackup(now: Date = new Date(), stores: StoreStrings = collectStores()): BackupFile {
  return { app: 'task-tree', version: 1, exportedAt: now.toISOString(), stores }
}

/** Timestamped (local time) so two backups on one day never collide. */
export function backupFileName(now: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `task-tree-backup-${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}T${p(now.getHours())}-${p(now.getMinutes())}-${p(now.getSeconds())}.json`
}

/** Download a backup of the current stores. Throws if the browser can't. */
export function downloadBackup(now: Date = new Date()): void {
  const blob = new Blob([JSON.stringify(makeBackup(now), null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = backupFileName(now)
  safeStorage.set(LAST_BACKUP_KEY, String(now.getTime()))
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function innerState(raw: string | null | undefined): Record<string, unknown> {
  if (typeof raw !== 'string') return {}
  try {
    return asRecord(asRecord(JSON.parse(raw)).state)
  } catch {
    return {}
  }
}

const count = (v: unknown) => (Array.isArray(v) ? v.length : 0)

/** Counts per store; unreadable stores count as empty. */
export function summarizeStores(stores: StoreStrings): BackupSummary {
  return {
    tasks: count(innerState(stores['task-store']).tasks),
    fruits: count(innerState(stores['fruit-store']).fruits),
    seasons: count(innerState(stores['tree-growth-store']).archive),
    achievements: Object.keys(asRecord(innerState(stores['achievement-store']).unlocked)).length,
  }
}

/**
 * Read a backup file's text. Checks everything before anything is written:
 * the app name, the file version, and that no store is from a newer schema
 * (a newer backup in this older app must refuse, never half-restore).
 */
export function parseBackup(text: string): { ok: true; backup: ParsedBackup } | { ok: false; error: string } {
  if (text.length > MAX_JSON_FILE_BYTES) return { ok: false, error: 'Backup file too large (>20MB).' }
  let parsed: Record<string, unknown>
  try {
    parsed = asRecord(JSON.parse(text))
  } catch {
    return { ok: false, error: 'This file is not valid JSON.' }
  }
  if (typeof parsed.stores !== 'object' || parsed.stores === null) return { ok: false, error: 'Invalid backup file.' }
  if (parsed.app !== undefined && parsed.app !== 'task-tree' && parsed.app !== 'spirit-bonsai') {
    return { ok: false, error: 'Not a Task Tree backup.' }
  }
  if (parsed.version !== undefined && parsed.version !== 1) return { ok: false, error: `Unsupported backup version: ${String(parsed.version)}.` }
  const raw = asRecord(parsed.stores)
  const stores: StoreStrings = {}
  const tooNew: string[] = []
  for (const k of BACKUP_KEYS) {
    const v = raw[k]
    stores[k] = typeof v === 'string' ? v : null
    if (typeof v !== 'string') continue
    try {
      const version = asRecord(JSON.parse(v)).version
      if (typeof version === 'number' && Number.isFinite(version) && version > STORE_SCHEMA_VERSION) tooNew.push(k)
    } catch {
      return { ok: false, error: `Backup store ${k} is damaged.` }
    }
  }
  if (tooNew.length > 0) {
    return {
      ok: false,
      error: `Backup is from a newer app version (stores: ${tooNew.join(', ')}). Reload to fetch the newest version, then restore — nothing was changed.`,
    }
  }
  if (BACKUP_KEYS.every((k) => stores[k] === null)) return { ok: false, error: 'Backup contained no usable store data.' }
  return {
    ok: true,
    backup: { exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : null, stores, summary: summarizeStores(stores) },
  }
}

/**
 * Replace the four stores with a parsed backup. Stores the backup lacks are
 * cleared, not kept (a pre-fruit backup must not keep today's fruits). If
 * any write fails (quota), everything is rolled back and this throws.
 * The caller reloads the page afterwards.
 */
export function applyBackup(stores: StoreStrings): void {
  const before = collectStores()
  const failures: string[] = []
  for (const k of BACKUP_KEYS) {
    const v = stores[k]
    if (v === null || v === undefined) safeStorage.remove(k)
    else if (!safeStorage.set(k, v)) failures.push(k)
  }
  if (failures.length > 0) {
    for (const k of BACKUP_KEYS) {
      const v = before[k]
      if (v === null || v === undefined) safeStorage.remove(k)
      else safeStorage.set(k, v)
    }
    throw new Error(`Restore failed for: ${failures.join(', ')} (storage full?) — rolled back, nothing was changed.`)
  }
}
