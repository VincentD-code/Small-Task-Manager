import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Task, TaskUpdate } from '../types'
import { getSpeciesBonus } from '../lib/species'
import { STORE_SCHEMA_VERSION, asRecord, clampInt, isNewerPersistedVersion, localStorageJSON, toFiniteNumber } from './persist'
import { useEventStore } from './eventStore'
import { useRebirthStore } from './rebirthStore'

function clampDifficulty(n: unknown): Task['difficulty'] {
  const d = Math.floor(toFiniteNumber(n, 1))
  return (Math.min(10, Math.max(1, d)) || 1) as Task['difficulty']
}

function sanitizeDayKey(raw: unknown): string | null {
  if (typeof raw !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null
  return raw
}

export function sanitizeTask(raw: unknown): Task {
  const r = asRecord(raw)
  // Repair instead of dropping: an id-less task keeps its content with a fresh id.
  const id = typeof r.id === 'string' && r.id ? r.id : makeTaskId()
  const dueDate = typeof r.dueDate === 'string' ? r.dueDate : null
  const legacyDeadline = typeof r.deadline === 'string' ? r.deadline : null
  const subtasksRaw = Array.isArray(r.subtasks) ? r.subtasks : []
  const name = typeof r.name === 'string' && r.name.trim() ? r.name : 'Untitled'
  return {
    id,
    name,
    description: typeof r.description === 'string' ? r.description : '',
    category: typeof r.category === 'string' ? r.category : 'general',
    difficulty: clampDifficulty(r.difficulty),
    estimatedTime: clampInt(r.estimatedTime, 0, 10080, 30),
    dueDate: dueDate ?? legacyDeadline,
    reminder: typeof r.reminder === 'string' ? r.reminder : null,
    repeatType: r.repeatType === 'daily' || r.repeatType === 'weekly' || r.repeatType === 'monthly' || r.repeatType === 'every_x_days' ? r.repeatType : 'none',
    repeatInterval: clampInt(r.repeatInterval, 0, 3650, 0),
    subtasks: subtasksRaw
      .map((s) => {
        const sr = asRecord(s)
        return {
          id: typeof sr.id === 'string' && sr.id ? sr.id : makeTaskId(),
          name: typeof sr.name === 'string' ? sr.name : '',
          isCompleted: sr.isCompleted === true,
        }
      })
      .filter((s) => s.name.trim() !== '' || s.isCompleted),
    isCompleted: r.isCompleted === true,
    completedAt: typeof r.completedAt === 'string' ? r.completedAt : null,
    streakCount: clampInt(r.streakCount, 0, 100000, 0),
    lastStreakDay: sanitizeDayKey(r.lastStreakDay),
    createdAt: typeof r.createdAt === 'string' ? r.createdAt : new Date().toISOString(),
  }
}

function makeTaskId(): string {
  try {
    const c = (globalThis as unknown as { crypto?: { randomUUID?: () => string } }).crypto
    if (c?.randomUUID) return c.randomUUID()
  } catch {
    // fall through
  }
  return `${Date.now().toString(36)}-${Math.floor(Math.random() * 0xffffffff).toString(36)}`
}

function toDayKey(iso: string | null): string | null {
  if (!iso) return null
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return null
  return d.toISOString().slice(0, 10)
}

function utcDayDiff(fromKey: string, toKey: string): number {
  const msPerDay = 86400000
  return Math.round(Date.parse(`${toKey}T00:00:00Z`) / msPerDay - Date.parse(`${fromKey}T00:00:00Z`) / msPerDay)
}

/** Next streak value if this task were completed today (pure, for previews). */
export function previewNextStreak(t: Pick<Task, 'streakCount' | 'lastStreakDay' | 'completedAt'>, todayKey: string, grace: number): number {
  const lastKey = t.lastStreakDay ?? toDayKey(t.completedAt)
  if (lastKey === todayKey) return t.streakCount
  if (lastKey !== null && utcDayDiff(lastKey, todayKey) <= 1 + grace) return t.streakCount + 1
  return 1
}

/** Effective grace days: upgrades + species bonus + stored event days, floored at 0. */
export function getEffectiveGraceDays(): number {
  return effectiveGraceDays()
}

function effectiveGraceDays(): number {
  try {
    const rebirth = useRebirthStore.getState()
    const events = useEventStore.getState()
    const total =
      rebirth.getStatLevel('streakGrace') +
      getSpeciesBonus(rebirth.currentSpecies, 'streakGrace') +
      (events.bonusGraceDays ?? 0)
    return Math.max(0, Math.floor(total))
  } catch {
    return 0
  }
}

interface TaskStore {
  tasks: Task[]
  addTask: (task: Omit<Task, 'id' | 'createdAt' | 'completedAt' | 'isCompleted' | 'streakCount' | 'lastStreakDay'>) => void
  toggleTask: (id: string) => void
  removeTask: (id: string) => void
  updateTask: (id: string, updates: TaskUpdate) => void
  toggleSubtask: (taskId: string, subtaskId: string) => void
  getCompletedToday: () => number
  /** Reset repeating tasks completed on a previous day so they recur. */
  checkRepeatingTasks: () => void
}

// Completion state is owned by toggleTask; updates through updateTask must
// not be able to forge streaks or completion timestamps.
const COMPLETION_FIELDS = ['isCompleted', 'completedAt', 'streakCount', 'lastStreakDay'] as const

export const useTaskStore = create<TaskStore>()(
  persist(
    (set, get) => ({
      tasks: [],

      addTask: (task) => {
        const cleanSubtasks = (task.subtasks ?? [])
          .map((s) => ({
            id: typeof s.id === 'string' && s.id ? s.id : makeTaskId(),
            name: typeof s.name === 'string' ? s.name : '',
            isCompleted: false,
          }))
          .filter((s) => s.name.trim() !== '')
        const name = typeof task.name === 'string' && task.name.trim() ? task.name : 'Untitled'
        const newTask: Task = {
          ...task,
          name,
          difficulty: clampDifficulty(task.difficulty),
          estimatedTime: clampInt(task.estimatedTime, 0, 10080, 30),
          repeatInterval: clampInt(task.repeatInterval, 0, 3650, 0),
          id: makeTaskId(),
          createdAt: new Date().toISOString(),
          completedAt: null,
          isCompleted: false,
          streakCount: 0,
          lastStreakDay: null,
          subtasks: cleanSubtasks,
        }
        set((state) => ({ tasks: [...state.tasks, newTask] }))
      },

      toggleTask: (id) => {
        const grace = effectiveGraceDays()
        set((state) => ({
          tasks: state.tasks.map((t) => {
            if (t.id !== id) return t
            const now = new Date().toISOString()
            if (t.isCompleted) {
              // Un-completing preserves the streak; lastStreakDay stays so a
              // same-day re-complete cannot inflate it again.
              return { ...t, isCompleted: false, completedAt: null }
            }
            const todayKey = new Date().toISOString().slice(0, 10)
            const lastKey = t.lastStreakDay ?? toDayKey(t.completedAt)
            const streakCount = previewNextStreak(t, todayKey, grace)
            if (lastKey !== null && lastKey !== todayKey && utcDayDiff(lastKey, todayKey) > 1) {
              // A late completion burns one stored event grace day, if any.
              try {
                useEventStore.getState().consumeBonusGrace()
              } catch {
                // never break completion on event-store issues
              }
            }
            return { ...t, isCompleted: true, completedAt: now, streakCount, lastStreakDay: todayKey }
          }),
        }))
      },

      removeTask: (id) => {
        set((state) => ({ tasks: state.tasks.filter((t) => t.id !== id) }))
      },

      updateTask: (id, updates) => {
        const { ...safeUpdates } = updates as Record<string, unknown>
        for (const field of COMPLETION_FIELDS) delete safeUpdates[field]
        if (safeUpdates.difficulty !== undefined) {
          safeUpdates.difficulty = clampDifficulty(safeUpdates.difficulty)
        }
        if (safeUpdates.estimatedTime !== undefined) {
          safeUpdates.estimatedTime = clampInt(safeUpdates.estimatedTime, 0, 10080, 30)
        }
        if (safeUpdates.repeatInterval !== undefined) {
          safeUpdates.repeatInterval = clampInt(safeUpdates.repeatInterval, 0, 3650, 0)
        }
        set((state) => ({
          tasks: state.tasks.map((t) => (t.id === id ? { ...t, ...(safeUpdates as Partial<Task>) } : t)),
        }))
      },

      toggleSubtask: (taskId, subtaskId) => {
        set((state) => ({
          tasks: state.tasks.map((t) => {
            if (t.id !== taskId) return t
            return {
              ...t,
              subtasks: (t.subtasks ?? []).map((s) =>
                s.id === subtaskId ? { ...s, isCompleted: !s.isCompleted } : s,
              ),
            }
          }),
        }))
      },

      getCompletedToday: () => {
        const today = new Date().toISOString().slice(0, 10)
        return get().tasks.filter((t) => toDayKey(t.completedAt) === today).length
      },

      checkRepeatingTasks: () => {
        const today = new Date().toISOString().slice(0, 10)
        let changed = false
        const tasks = get().tasks.map((t) => {
          if (t.repeatType === 'none' || !t.isCompleted) return t
          const doneDay = toDayKey(t.completedAt)
          if (doneDay === today) return t
          // Daily repeats recur every day; weekly/monthly/every_x_days recur
          // once the previous completion is on an earlier day (minimal).
          changed = true
          return { ...t, isCompleted: false, completedAt: null }
        })
        if (changed) set({ tasks })
      },
    }),
    {
      name: 'task-store',
      storage: localStorageJSON(),
      version: STORE_SCHEMA_VERSION,
      partialize: (s) => ({ tasks: s.tasks }),
      migrate: (persisted, version) => {
        // Newer backup into older app: refuse instead of parsing unknowns.
        if (isNewerPersistedVersion(version)) return { tasks: [] } as TaskStore
        const r = asRecord(persisted)
        const raw = Array.isArray(r.tasks) ? r.tasks : []
        return { tasks: raw.map(sanitizeTask) } as TaskStore
      },
    },
  ),
)
