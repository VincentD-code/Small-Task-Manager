import { forwardRef } from 'react'
import type { CategoryInfo } from '../../domain/categories'
import { DIFFICULTY_BANDS, EMPTY_FILTER, NO_CATEGORY, isFilterActive, type DifficultyFilter, type DueFilter, type TaskFilter } from '../../domain/task-filter'

interface Props {
  filter: TaskFilter
  onChange: (f: TaskFilter) => void
  categories: readonly CategoryInfo[]
  /** "3 of 12 shown" when filtering. */
  shown: number
  total: number
}

const select = 'px-3 py-1.5 rounded-full bg-stone-900 border border-stone-700 text-sm text-stone-200'

const DUE_LABELS: Record<DueFilter, string> = {
  any: 'Any due date',
  overdue: 'Overdue',
  today: 'Due today',
  week: 'Due this week',
  nodate: 'No due date',
}

/** Search box + category, difficulty and due filters for the task list. */
export const TaskFilterBar = forwardRef<HTMLInputElement, Props>(function TaskFilterBar({ filter, onChange, categories, shown, total }, searchRef) {
  const set = (patch: Partial<TaskFilter>) => onChange({ ...filter, ...patch })
  const active = isFilterActive(filter)
  return (
    <div role="search" aria-label="Filter tasks" className="glass flex flex-wrap items-center gap-2 rounded-3xl p-2">
      <input
        ref={searchRef}
        type="search"
        value={filter.text}
        onChange={(e) => set({ text: e.target.value })}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && filter.text) {
            e.stopPropagation()
            set({ text: '' })
          }
        }}
        placeholder="Search tasks…  ( / )"
        aria-label="Search tasks"
        className="flex-1 min-w-40 px-3 py-1.5 rounded-full bg-stone-900 border border-stone-700 text-sm text-stone-100 placeholder:text-stone-400"
      />
      <select aria-label="Filter by category" value={filter.category} onChange={(e) => set({ category: e.target.value })} className={select}>
        <option value="">All categories</option>
        {categories.map((c) => (
          <option key={c.name} value={c.name}>
            {c.name} ({c.active})
          </option>
        ))}
        <option value={NO_CATEGORY}>No category</option>
      </select>
      <select
        aria-label="Filter by difficulty"
        value={filter.difficulty}
        onChange={(e) => set({ difficulty: e.target.value as DifficultyFilter })}
        className={select}
      >
        <option value="any">Any difficulty</option>
        {Object.entries(DIFFICULTY_BANDS).map(([k, b]) => (
          <option key={k} value={k}>
            {b.label}
          </option>
        ))}
      </select>
      <select aria-label="Filter by due date" value={filter.due} onChange={(e) => set({ due: e.target.value as DueFilter })} className={select}>
        {Object.entries(DUE_LABELS).map(([k, label]) => (
          <option key={k} value={k}>
            {label}
          </option>
        ))}
      </select>
      {active && (
        <>
          <span className="text-xs text-stone-400" aria-live="polite">
            {shown} of {total} shown
          </span>
          <button type="button" onClick={() => onChange(EMPTY_FILTER)} className="text-xs px-2 py-1 rounded text-stone-300 hover:text-stone-50 underline">
            Clear filters
          </button>
        </>
      )}
    </div>
  )
})
