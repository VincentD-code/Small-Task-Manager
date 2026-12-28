import { expect, it } from 'vitest'
import { bankItems, MAX_BANK, putInBank, sanitizeBank, suggestFromBank, type BankEntry } from './task-bank'

const entry = (name: string, more: Partial<BankEntry> = {}): BankEntry => ({ name, description: '', category: '', difficulty: 3, minutes: 0, steps: [], boardId: '', lastDone: '2026-12-01T00:00:00.000Z', ...more })
const fruit = (taskName: string, completedAt = '2026-12-02T00:00:00.000Z') => ({ id: taskName + completedAt, taskId: taskName, taskName, difficulty: 5 as const, completedAt })

it('repairs saved entries, once per name, and stays within its cap', () => {
  expect(sanitizeBank([{ name: ' Run ', difficulty: 99, minutes: -5, steps: ['a', 3, ''], lastDone: 'x' }, { name: 'run' }, { name: '' }, 7])).toEqual([entry('Run', { difficulty: 10, steps: [{ name: 'a' }], lastDone: '1970-01-01T00:00:00.000Z' })])
  expect(sanitizeBank('no')).toEqual([])
  const full = sanitizeBank(Array.from({ length: MAX_BANK + 5 }, (_, i) => ({ name: `t${i}` })))
  expect(putInBank(full, entry('new'))).toHaveLength(MAX_BANK)
})

it('counts fruits, adds older work from them, and leaves removed ones out', () => {
  const items = bankItems([entry('Run', { category: 'Sport' }), entry('Gone', { hidden: true })], [fruit('run'), fruit('Run', '2026-12-05T00:00:00.000Z'), fruit('gone'), fruit('Swim')])
  expect(items.map((i) => [i.name, i.times, i.category])).toEqual([['Run', 2, 'Sport'], ['Swim', 1, '']])
})

it('offers by the beginnings of words, best match first', () => {
  const items = bankItems([], [fruit('Room service'), fruit('Clean room'), fruit('Clean room', '2026-12-03T00:00:00.000Z'), fruit('Mushroom soup')])
  const names = (text: string, skip: string[] = []) => suggestFromBank(items, text, new Set(skip)).map((i) => i.name)
  expect(names('room')).toEqual(['Room service', 'Clean room'])
  expect(names('room', ['room service'])).toEqual(['Clean room'])
  expect(names('r')).toEqual([])
})
