import { create } from 'zustand'
import type { Task } from '../types'

interface TaskStore {
  tasks: Task[]
  addTask: (task: Omit<Task, 'id' | 'createdAt' | 'completedAt' | 'isCompleted' | 'streakCount'>) => void
  toggleTask: (id: string) => void
  removeTask: (id: string) => void
  updateTask: (id: string, updates: Partial<Task>) => void
  toggleSubtask: (taskId: string, subtaskId: string) => void
  getCompletedToday: () => number
}

export const useTaskStore = create<TaskStore>((set, get) => ({
  tasks: [],

  addTask: (task) => {
    const newTask: Task = {
      ...task,
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      completedAt: null,
      isCompleted: false,
      streakCount: 0,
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
        return { ...t, isCompleted: true, completedAt: now, streakCount: t.streakCount + 1 }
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
          subtasks: t.subtasks.map((s) =>
            s.id === subtaskId ? { ...s, isCompleted: !s.isCompleted } : s,
          ),
        }
      }),
    }))
  },

  getCompletedToday: () => {
    const today = new Date().toDateString()
    return get().tasks.filter((t) => {
      if (!t.completedAt) return false
      return new Date(t.completedAt).toDateString() === today
    }).length
  },
}))
