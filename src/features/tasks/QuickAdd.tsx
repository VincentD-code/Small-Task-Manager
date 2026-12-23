import { useEffect, useRef, useState } from 'react'
import { subscribeLaunch, takeNewTaskIntent } from '../../platform/pwa/launch'
import type { Difficulty } from '../../domain/types'
import { useTaskStore } from '../../state/taskStore'
import { fullSpectrum } from '../../domain/difficulty-spectrum'

/**
 * Persistent quick-add row: type a name, pick a difficulty dot, hit Enter.
 * Stays focused so Enter chains into the next task. Full details live in
 * the row expander / New Task form (the power path).
 */
export function QuickAdd() {
  const addTask = useTaskStore((s) => s.addTask)
  const [name, setName] = useState('')
  const [difficulty, setDifficulty] = useState<Difficulty>(5)
  const inputRef = useRef<HTMLInputElement>(null)

  // "New task" app shortcut: land with the cursor in the name field.
  useEffect(() => {
    const focusIfAsked = () => {
      if (takeNewTaskIntent()) inputRef.current?.focus()
    }
    focusIfAsked()
    return subscribeLaunch(focusIfAsked)
  }, [])

  const submit = () => {
    const trimmed = name.trim()
    if (!trimmed) return
    addTask({
      name: trimmed,
      description: '',
      category: '',
      difficulty,
      estimatedTime: 0,
      dueDate: null,
      reminder: null,
      repeatType: 'none',
      repeatInterval: 0,
      subtasks: [],
    })
    setName('')
    // Keep the chain going: refocus for the next quick entry.
    inputRef.current?.focus()
  }

  return (
    <form
      aria-label="Quick add a task"
      className="flex flex-wrap sm:flex-nowrap items-center gap-2 p-2 bg-stone-800/50 border border-stone-700 rounded-lg"
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
    >
      <input
        ref={inputRef}
        type="text"
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="Add a task, hit Enter…"
        aria-label="Task name"
        className="basis-full sm:basis-auto flex-1 min-w-0 px-3 py-2 bg-stone-900 border border-stone-600 rounded text-stone-100 placeholder:text-stone-500"
      />
      <div className="flex items-center gap-1" role="radiogroup" aria-label="Difficulty">
        {fullSpectrum().map((s) => {
          const selected = difficulty === s.difficulty
          return (
            <button
              key={s.difficulty}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={`Difficulty ${s.difficulty}: ${s.name}`}
              title={`D${s.difficulty} · ${s.name}`}
              onClick={() => {
                setDifficulty(s.difficulty)
                inputRef.current?.focus()
              }}
              className={`w-6 h-6 sm:w-5 sm:h-5 rounded-full border-2 transition-all ${
                selected ? 'border-white scale-110' : 'border-transparent hover:border-stone-400'
              }`}
              style={{ background: s.css }}
            />
          )
        })}
      </div>
      <button
        type="submit"
        disabled={!name.trim()}
        className="ml-auto sm:ml-0 px-3 py-2 bg-emerald-700 rounded hover:bg-emerald-600 text-white disabled:opacity-40 disabled:cursor-not-allowed text-sm font-medium"
      >
        Add
      </button>
    </form>
  )
}
