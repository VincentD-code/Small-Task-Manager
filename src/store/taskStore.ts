import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Task, TaskUpdate } from '../types'
import { asRecord, localStorageJSON, toFiniteNumber } from './persist'

function clampDifficulty(n: unknown): Task['difficulty'] {
  const d = Math.floor(toFiniteNumber(n, 1))
  return (Math.min(10, Math.max(1, d)) || 1) as Task['difficulty']
}

function sanitizeTask(raw: unknown): Task | null {
  const r = asRecord(raw)
  if (typeof r.id !== 'string' || !r.id) return null
  const dueDate = typeof r.dueDate === 'string' ? r.dueDate : null
  const legacyDeadline = typeof r.deadline === 'string' ? r.deadline : null
  const subtasksRaw = Array.isArray(r.subtasks) ? r.subtasks : []
  return {
    id: r.id,
    name: typeof r.name === 'string' ? r.name : 'Untitled',
    description: typeof r.description === 'string' ? r.description : '',
    category: typeof r.category === 'string' ? r.category : 'general',
    difficulty: clampDifficulty(r.difficulty),
    estimatedTime: Math.max(0, toFiniteNumber(r.estimatedTime, 30)),
    dueDate: dueDate ?? legacyDeadline,
    reminder: typeof r.reminder === 'string' ? r.reminder : null,
    repeatType: r.repeatType === 'daily' || r.repeatType === 'weekly' || r.repeatType === 'monthly' || r.repeatType === 'every_x_days' ? r.repeatType : 'none',
    repeatInterval: Math.max(0, Math.floor(toFiniteNumber(r.repeatInterval, 0))),
    subtasks: subtasksRaw
      .map((s) => {
        const sr = asRecord(s)
        if (typeof sr.id !== 'string' || !sr.id) return null
        return { id: sr.id, name: typeof sr.name === 'string' ? sr.name : '', isCompleted: sr.isCompleted === true }
      })
      .filter((s): s is Task['subtasks'][number] => s !== null),
    isCompleted: r.isCompleted === true,
    completedAt: typeof r.completedAt === 'string' ? r.completedAt : null,
    streakCount: Math.max(0, Math.floor(toFiniteNumber(r.streakCount, 0))),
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

interface TaskStore {
  tasks: Task[]
  addTask: (task: Omit<Task, 'id' | 'createdAt' | 'completedAt' | 'isCompleted' | 'streakCount'>) => void
  toggleTask: (id: string) => void
  removeTask: (id: string) => void
  updateTask: (id: string, updates: TaskUpdate) => void
  toggleSubtask: (taskId: string, subtaskId: string) => void
  getCompletedToday: () => number
}

export const useTaskStore = create<TaskStore>()(
  persist(
    (set, get) => ({
      tasks: [],

      addTask: (task) => {
        const newTask: Task = {
          ...task,
          id: makeTaskId(),
          createdAt: new Date().toISOString(),
          completedAt: null,
          isCompleted: false,
          streakCount: 0,
          subtasks: task.subtasks ?? [],
        }
        set((state) => ({ tasks: [...state.tasks, newTask] }))
      },

      toggleTask: (id) => {
        set((state) => ({
          tasks: state.tasks.map((t) => {
            if (t.id !== id) return t
            const now = new Date().toISOString()
            if (t.isCompleted) {
              return { ...t, isCompleted: false, completedAt: null }
            }
            const todayKey = new Date().toISOString().slice(0, 10)
            const lastKey = toDayKey(t.completedAt)
            const streakCount = lastKey === todayKey ? t.streakCount : t.streakCount + 1
            return { ...t, isCompleted: true, completedAt: now, streakCount }
          }),
        }))
      },

      removeTask: (id) => {
        set((state) => ({ tasks: state.tasks.filter((t) => t.id !== id) }))
      },

      updateTask: (id, updates) => {
        set((state) => ({
          tasks: state.tasks.map((t) => (t.id === id ? { ...t, ...updates } : t)),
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
    }),
    {
      name: 'task-store',
      storage: localStorageJSON(),
      version: 2,
      partialize: (s) => ({ tasks: s.tasks }),
      migrate: (persisted) => {
        const r = asRecord(persisted)
        const raw = Array.isArray(r.tasks) ? r.tasks : []
        return { tasks: raw.map(sanitizeTask).filter((t): t is Task => t !== null) } as TaskStore
      },
    },
  ),
)
