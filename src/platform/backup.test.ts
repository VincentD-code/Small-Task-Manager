import { beforeEach, describe, expect, it, vi } from 'vitest'
import { applyBackup, backupFileName, collectStores, makeBackup, parseBackup, summarizeStores } from './backup'
import { STORE_SCHEMA_VERSION } from '../state/persist'
import { describeBackup } from '../ui/backup-text'

const store = (state: unknown, version = STORE_SCHEMA_VERSION) => JSON.stringify({ state, version })

beforeEach(() => localStorage.clear())

describe('backup files', () => {
  it('round-trips the four stores and summarises them', () => {
    localStorage.setItem('task-store', store({ tasks: [{ id: 'a' }, { id: 'b' }] }))
    localStorage.setItem('fruit-store', store({ fruits: [{ id: 'f' }] }))
    localStorage.setItem('tree-growth-store', store({ archive: [{}, {}, {}] }))
    localStorage.setItem('achievement-store', store({ unlocked: { first: '2026-12-01' } }))
    const file = makeBackup(new Date('2026-12-03T14:05:00Z'))
    const parsed = parseBackup(JSON.stringify(file))
    expect(parsed.ok && parsed.backup.summary).toEqual({ tasks: 2, fruits: 1, seasons: 3, achievements: 1 })
    expect(parsed.ok && parsed.backup.exportedAt).toBe('2026-12-03T14:05:00.000Z')
    expect(parsed.ok && describeBackup(parsed.backup)).toMatch(/^2 tasks, 1 fruit this season, 3 Grove seasons, 1 achievement · saved /)
  })

  it('refuses before writing: wrong app, newer schema, damaged store, empty', () => {
    expect(parseBackup('nope')).toMatchObject({ ok: false })
    expect(parseBackup(JSON.stringify({ app: 'other', stores: {} }))).toMatchObject({ ok: false, error: 'Not a Task Tree backup.' })
    const newer = parseBackup(JSON.stringify({ stores: { 'task-store': store({ tasks: [] }, STORE_SCHEMA_VERSION + 1) } }))
    expect(newer.ok === false && newer.error).toMatch(/newer app version/)
    expect(parseBackup(JSON.stringify({ stores: { 'task-store': '{broken' } }))).toMatchObject({ ok: false })
    expect(parseBackup(JSON.stringify({ stores: {} }))).toMatchObject({ ok: false, error: 'Backup contained no usable store data.' })
  })

  it('applies a backup, clearing stores it lacks', () => {
    localStorage.setItem('fruit-store', store({ fruits: [{ id: 'today' }] }))
    applyBackup({ 'task-store': store({ tasks: [] }), 'fruit-store': null, 'tree-growth-store': null, 'achievement-store': null })
    expect(localStorage.getItem('task-store')).not.toBeNull()
    expect(localStorage.getItem('fruit-store')).toBeNull()
  })

  it('rolls everything back when a write fails', () => {
    localStorage.setItem('task-store', 'before')
    const real = Storage.prototype.setItem
    const set = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, k: string, v: string) {
      if (k === 'fruit-store' && v === 'x') throw new Error('quota')
      real.call(this, k, v)
    })
    expect(() => applyBackup({ 'task-store': 'after', 'fruit-store': 'x', 'tree-growth-store': null, 'achievement-store': null })).toThrow(/rolled back/)
    set.mockRestore()
    expect(collectStores()['task-store']).toBe('before')
  })

  it('names files in local time without colons', () => {
    expect(backupFileName(new Date(2026, 11, 3, 9, 5, 7))).toBe('task-tree-backup-2026-12-03T09-05-07.json')
    expect(summarizeStores({})).toEqual({ tasks: 0, fruits: 0, seasons: 0, achievements: 0 })
  })
})
