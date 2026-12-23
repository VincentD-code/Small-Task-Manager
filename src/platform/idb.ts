/**
 * Minimal IndexedDB access for durable storage and snapshots. Not unit
 * tested (jsdom has no IndexedDB); the logic around it is, through
 * `memoryBackend`, and the real thing is checked in the browser.
 */
import type { DurableBackend } from './durable'
import type { SnapshotBackend, SnapshotEntry } from './snapshots'

/** One database for the app: `kv` holds the stores, `snapshots` daily copies. */
export const IDB_NAME = 'TaskTree'
const IDB_VERSION = 1
export const KV_STORE = 'kv'
export const SNAPSHOT_STORE = 'snapshots'

let opening: Promise<IDBDatabase> | null = null

export function openAppDb(factory: IDBFactory = indexedDB): Promise<IDBDatabase> {
  if (opening) return opening
  opening = new Promise<IDBDatabase>((resolve, reject) => {
    const req = factory.open(IDB_NAME, IDB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(KV_STORE)) db.createObjectStore(KV_STORE)
      if (!db.objectStoreNames.contains(SNAPSHOT_STORE)) db.createObjectStore(SNAPSHOT_STORE)
    }
    req.onsuccess = () => {
      const db = req.result
      // Let a newer app version (or a delete) take over instead of blocking it.
      db.onversionchange = () => {
        db.close()
        opening = null
      }
      resolve(db)
    }
    req.onerror = () => reject(req.error ?? new Error('IndexedDB open failed'))
    req.onblocked = () => reject(new Error('IndexedDB open blocked'))
  })
  opening.catch(() => {
    opening = null
  })
  return opening
}

/** Run one request in its own transaction and wait for it to commit. */
export function idbRequest<T>(store: string, mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openAppDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(store, mode)
        const req = run(tx.objectStore(store))
        tx.oncomplete = () => resolve(req.result)
        tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'))
        tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'))
      }),
  )
}

export function idbBackend(): DurableBackend {
  return {
    async loadAll(keys) {
      const out: Record<string, string> = {}
      for (const key of keys) {
        const v = await idbRequest<unknown>(KV_STORE, 'readonly', (s) => s.get(key))
        if (typeof v === 'string') out[key] = v
      }
      return out
    },
    put: (key, value) => idbRequest(KV_STORE, 'readwrite', (s) => s.put(value, key)).then(() => undefined),
    remove: (key) => idbRequest(KV_STORE, 'readwrite', (s) => s.delete(key)).then(() => undefined),
  }
}

/** Snapshots live in the same database (`snapshots` object store, JSON text). */
export function idbSnapshots(): SnapshotBackend {
  return {
    async all() {
      const values = await idbRequest<unknown[]>(SNAPSHOT_STORE, 'readonly', (s) => s.getAll())
      const out: SnapshotEntry[] = []
      for (const v of values) {
        try {
          const e = JSON.parse(String(v)) as SnapshotEntry
          if (e && typeof e.id === 'string' && e.file && typeof e.file.exportedAt === 'string') out.push(e)
        } catch {
          // skip a damaged snapshot
        }
      }
      return out
    },
    put: (e) => idbRequest(SNAPSHOT_STORE, 'readwrite', (s) => s.put(JSON.stringify(e), e.id)).then(() => undefined),
    remove: (id) => idbRequest(SNAPSHOT_STORE, 'readwrite', (s) => s.delete(id)).then(() => undefined),
  }
}

/** Snapshots where the browser has IndexedDB, otherwise none. */
export function snapshotBackend(): SnapshotBackend | null {
  return typeof indexedDB === 'undefined' ? null : idbSnapshots()
}
