/**
 * The task bank: every task finished before, once per name, with its details,
 * so it can be added again. The details are saved when a task is done and
 * outlive the task; older finished work is read from its fruits, which know
 * only the name, difficulty and time. Pure.
 */
import { cleanStepDetails } from './steps'
import type { Difficulty, NewTaskInput, Subtask, Task, TaskFruit } from './types'
import { asRecord, asRecords, clampDifficulty, clampInt } from './sanitize'
import { workMinutes } from './growth'

/** A step without its day: that was for back then. */
export type BankStep = Pick<Subtask, 'name' | 'difficulty' | 'estimatedTime'>

export interface BankEntry {
  name: string
  description: string
  category: string
  difficulty: Difficulty
  /** How long it takes; 0 = unknown. */
  minutes: number
  steps: BankStep[]
  boardId: string
  /** ISO time it was last done. */
  lastDone: string
  /** Taken out of the bank by the user (its fruits would bring it back). */
  hidden?: boolean
}

export interface BankItem extends BankEntry {
  /** How often it was done, by its fruits. */
  times: number
}

export const MAX_BANK = 1000
const MAX_STEPS = 100

export const bankKey = (name: string): string => name.trim().replace(/\s+/g, ' ').toLowerCase()

const newestFirst = (a: BankEntry, b: BankEntry) => b.lastDone.localeCompare(a.lastDone) || a.name.localeCompare(b.name)

function bankStep(name: string, details: unknown): BankStep {
  const { dueDay: _dueDay, ...rest } = cleanStepDetails(details)
  return { name, ...rest }
}

/** Steps as saved; before v26 they were only names. */
function sanitizeSteps(raw: unknown): BankStep[] {
  return (Array.isArray(raw) ? raw : [])
    .flatMap((s: unknown) => {
      const name = typeof s === 'string' ? s : asRecord(s).name
      return typeof name === 'string' && name.trim() !== '' ? [bankStep(name, s)] : []
    })
    .slice(0, MAX_STEPS)
}

/** What the bank keeps of a finished task. */
export function bankEntryOf(t: Task): BankEntry {
  return {
    name: t.name.trim(),
    description: t.description,
    category: t.category,
    difficulty: t.difficulty,
    // What it took, like the time suggestions; else its estimate.
    minutes: workMinutes(t) ?? 0,
    steps: t.subtasks.map((s) => bankStep(s.name, s)),
    boardId: t.boardId,
    lastDone: t.completedAt ?? new Date().toISOString(),
  }
}

/** Put an entry in, in place of an older one of the same name. */
export function putInBank(bank: readonly BankEntry[], entry: BankEntry): BankEntry[] {
  const key = bankKey(entry.name)
  return key ? [entry, ...bank.filter((e) => bankKey(e.name) !== key)].slice(0, MAX_BANK) : [...bank]
}

export function sanitizeBank(raw: unknown): BankEntry[] {
  const byKey = new Map<string, BankEntry>()
  for (const r of asRecords(raw)) {
    const name = typeof r.name === 'string' ? r.name.trim() : ''
    if (!name || byKey.has(bankKey(name)) || byKey.size >= MAX_BANK) continue
    byKey.set(bankKey(name), {
      name,
      description: typeof r.description === 'string' ? r.description : '',
      category: typeof r.category === 'string' ? r.category.trim() : '',
      difficulty: clampDifficulty(r.difficulty),
      minutes: clampInt(r.minutes, 0, 10080, 0),
      steps: sanitizeSteps(r.steps),
      boardId: typeof r.boardId === 'string' ? r.boardId : '',
      lastDone: typeof r.lastDone === 'string' && Number.isFinite(Date.parse(r.lastDone)) ? r.lastDone : new Date(0).toISOString(),
      ...(r.hidden === true ? { hidden: true } : {}),
    })
  }
  return [...byKey.values()]
}

/** The whole bank, last done first: the saved entries, and older work known from its fruits. */
export function bankItems(bank: readonly BankEntry[], fruits: readonly TaskFruit[]): BankItem[] {
  const items = new Map<string, BankItem>(bank.map((e) => [bankKey(e.name), { ...e, times: 0 }]))
  for (const f of fruits) {
    const key = bankKey(f.taskName)
    if (!key) continue
    const known = items.get(key)
    if (known) {
      known.times++
      if (f.completedAt > known.lastDone) known.lastDone = f.completedAt
    } else {
      items.set(key, { name: f.taskName.trim(), description: '', category: '', difficulty: f.difficulty, minutes: f.minutes ?? 0, steps: [], boardId: '', lastDone: f.completedAt, times: 1 })
    }
  }
  return [...items.values()].filter((i) => !i.hidden).sort(newestFirst)
}

const wordsOf = (text: string) => text.toLowerCase().split(/\s+/).filter(Boolean)

/** Search by name, category or step; every word must appear. */
export function searchBank(items: readonly BankItem[], text: string): BankItem[] {
  const words = wordsOf(text)
  return items.filter((i) => {
    const hay = [i.name, i.category, ...i.steps.map((s) => s.name)].join(' ').toLowerCase()
    return words.every((w) => hay.includes(w))
  })
}

/** Finished tasks that may be the one being typed: those that begin like it first, then the most done. */
export function suggestFromBank(items: readonly BankItem[], text: string, skip: ReadonlySet<string>, limit = 5): BankItem[] {
  const typed = bankKey(text)
  if (typed.length < 2) return []
  const words = wordsOf(typed)
  const starts = (i: BankItem) => Number(bankKey(i.name).startsWith(typed))
  return items
    .filter((i) => {
      if (skip.has(bankKey(i.name))) return false
      const inName = wordsOf(i.name)
      return words.every((w) => inName.some((n) => n.startsWith(w)))
    })
    .sort((a, b) => starts(b) - starts(a) || b.times - a.times || newestFirst(a, b))
    .slice(0, limit)
}

/** A new task like the one in the bank: fresh steps, no dates, no repeat. */
export function bankTaskInput(e: BankEntry, boardId = ''): NewTaskInput {
  return {
    name: e.name,
    description: e.description,
    category: e.category,
    difficulty: e.difficulty,
    estimatedTime: e.minutes,
    dueDate: null,
    reminder: null,
    repeatType: 'none',
    repeatInterval: 0,
    // The store gives them ids.
    subtasks: e.steps.map((s) => ({ ...s, id: '', isCompleted: false })),
    boardId: boardId || e.boardId,
  }
}
