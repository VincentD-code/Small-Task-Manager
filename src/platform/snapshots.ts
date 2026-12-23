/**
 * Automatic local snapshots (review I-D2): a copy of the four stores at the
 * start of each day the app is used (the last 7 days), plus one taken just
 * before Restore or Reset replaces everything (the last 3). They sit in
 * IndexedDB next to the stores and restore through the same checked path
 * as backup files, so "Restore from yesterday" is one click.
 *
 * They protect against mistakes inside the app, not against clearing the
 * browser's site data: that removes them too, so Backup files still matter.
 */
import { localDayKey } from '../domain/dates'
import { collectStores, makeBackup, summarizeStores, type BackupFile, type BackupSummary, type StoreStrings } from './backup'

export const DAILY_SNAPSHOTS_KEPT = 7
export const SAFETY_SNAPSHOTS_KEPT = 3

export type SnapshotKind = 'daily' | 'safety'

export interface SnapshotEntry {
  /** `daily:2026-12-23` or `safety:<ISO time>`. */
  id: string
  kind: SnapshotKind
  file: BackupFile
}

export interface SnapshotInfo {
  id: string
  kind: SnapshotKind
  takenAt: string
  summary: BackupSummary
}

export interface SnapshotBackend {
  all(): Promise<SnapshotEntry[]>
  put(entry: SnapshotEntry): Promise<void>
  remove(id: string): Promise<void>
}

const hasData = (stores: StoreStrings) => Object.values(stores).some((v) => typeof v === 'string')

/** Drop the oldest beyond the limits; returns the ids removed. */
export async function prune(backend: SnapshotBackend): Promise<string[]> {
  const entries = await backend.all()
  const removed: string[] = []
  for (const [kind, keep] of [['daily', DAILY_SNAPSHOTS_KEPT], ['safety', SAFETY_SNAPSHOTS_KEPT]] as const) {
    const old = entries
      .filter((e) => e.kind === kind)
      .sort((a, b) => b.file.exportedAt.localeCompare(a.file.exportedAt))
      .slice(keep)
    for (const e of old) {
      await backend.remove(e.id)
      removed.push(e.id)
    }
  }
  return removed
}

let lastDailyDay: string | null = null

/**
 * Take today's snapshot unless there is one (cheap to call often: after the
 * first check it only compares day keys). Returns whether one was taken.
 */
export async function takeDailySnapshot(backend: SnapshotBackend, now: Date = new Date(), stores: StoreStrings = collectStores()): Promise<boolean> {
  const day = localDayKey(now)
  if (lastDailyDay === day) return false
  const id = `daily:${day}`
  const entries = await backend.all()
  lastDailyDay = day
  if (entries.some((e) => e.id === id) || !hasData(stores)) return false
  await backend.put({ id, kind: 'daily', file: makeBackup(now, stores) })
  await prune(backend)
  return true
}

/** Keep a copy of everything just before Restore or Reset replaces it. */
export async function takeSafetySnapshot(backend: SnapshotBackend, now: Date = new Date(), stores: StoreStrings = collectStores()): Promise<void> {
  if (!hasData(stores)) return
  await backend.put({ id: `safety:${now.toISOString()}`, kind: 'safety', file: makeBackup(now, stores) })
  await prune(backend)
}

/** Newest first, with counts, for the Restore dialog. */
export async function listSnapshots(backend: SnapshotBackend): Promise<SnapshotInfo[]> {
  const entries = await backend.all()
  return entries
    .map((e) => ({ id: e.id, kind: e.kind, takenAt: e.file.exportedAt, summary: summarizeStores(e.file.stores) }))
    .sort((a, b) => b.takenAt.localeCompare(a.takenAt))
}

export async function getSnapshot(backend: SnapshotBackend, id: string): Promise<BackupFile | null> {
  return (await backend.all()).find((e) => e.id === id)?.file ?? null
}

/** Test helper. */
export function resetSnapshotDay(): void {
  lastDailyDay = null
}

export function memorySnapshots(): SnapshotBackend & { data: Map<string, SnapshotEntry> } {
  const data = new Map<string, SnapshotEntry>()
  return {
    data,
    all: async () => [...data.values()],
    put: async (e) => {
      data.set(e.id, e)
    },
    remove: async (id) => {
      data.delete(id)
    },
  }
}
