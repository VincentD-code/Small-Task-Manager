import { describe, expect, it } from 'vitest'
import { BACKUP_KEYS, RESET_KEYS, STORAGE_KEYS, safeStorage } from './storage'

// Every non-test source file, as text (Vite glob, no Node APIs needed).
const SOURCES = import.meta.glob(['/src/**/*.{ts,tsx}', '!/src/**/*.test.{ts,tsx}'], {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>

describe('storage key registry', () => {
  it('backs up exactly the four stores and resets everything', () => {
    expect([...BACKUP_KEYS].sort()).toEqual(['achievement-store', 'fruit-store', 'task-store', 'tree-growth-store'])
    for (const s of STORAGE_KEYS) expect(RESET_KEYS).toContain(s.key)
  })

  it('lists every task-tree-* key the source uses', () => {
    const known = new Set(STORAGE_KEYS.map((s) => s.key))
    // Format/app tags, file and cache-name prefixes, notification tags: not storage keys.
    const notKeys = new Set(['task-tree-tasks', 'task-tree-canopy', 'task-tree-backup-', 'task-tree-season-', 'task-tree-reminder', 'task-tree-'])
    const used = new Set<string>()
    expect(Object.keys(SOURCES).length).toBeGreaterThan(20)
    for (const text of Object.values(SOURCES)) {
      for (const m of text.matchAll(/['"`](task-tree-[a-z-]*)['"`$]/g)) used.add(m[1])
    }
    const missing = [...used].filter((key) => !known.has(key) && !notKeys.has(key))
    expect(missing).toEqual([])
  })

  it('safeStorage round-trips and never throws', () => {
    expect(safeStorage.set('task-tree-sort', 'due')).toBe(true)
    expect(safeStorage.get('task-tree-sort')).toBe('due')
    safeStorage.remove('task-tree-sort')
    expect(safeStorage.get('task-tree-sort')).toBeNull()
  })
})
