import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import type { Task } from '../types'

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
  updateTask: (id: string, updates: Partial<Omit<Task, 'id' | 'createdAt'>>) => void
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
      storage: createJSONStorage(() => localStorage),
    },
  ),
)
