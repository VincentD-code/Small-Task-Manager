import type { TaskFruit } from '../../domain/types'
import { spectrumFor } from '../../domain/difficulty-spectrum'

const fmt = (iso: string) => {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
}

/**
 * Text alternative for the canvas (review I-A2): every fruit on this tree,
 * grouped by difficulty (hardest first), newest first within a group.
 */
export function FruitList({ fruits }: { fruits: readonly TaskFruit[] }) {
  if (fruits.length === 0) return null
  const groups = new Map<number, TaskFruit[]>()
  for (const f of fruits) groups.set(f.difficulty, [...(groups.get(f.difficulty) ?? []), f])
  const ordered = [...groups.entries()].sort((a, b) => b[0] - a[0])
  return (
    <details className="mt-2 mx-auto self-center w-full max-w-md text-sm text-stone-300">
      <summary className="cursor-pointer select-none text-xs text-stone-400 text-center">
        Fruits on this tree ({fruits.length}), as a list
      </summary>
      <div className="mt-2 space-y-2 max-h-64 overflow-y-auto pr-1 text-left">
        {ordered.map(([difficulty, list]) => {
          const spec = spectrumFor(difficulty)
          const title = `Difficulty ${difficulty} · ${spec.name} (${list.length})`
          return (
            <section key={difficulty} aria-label={title}>
              <h4 className="flex items-center gap-1.5 text-xs font-semibold text-stone-300">
                <span aria-hidden="true" className="inline-block w-2 h-2 rounded-full" style={{ background: spec.css }} />
                {title}
              </h4>
              <ul className="ml-3.5 text-xs text-stone-400">
                {[...list]
                  .sort((a, b) => b.completedAt.localeCompare(a.completedAt))
                  .map((f) => (
                    <li key={f.id}>
                      {f.taskName} <span className="text-stone-400">· {fmt(f.completedAt)}</span>
                    </li>
                  ))}
              </ul>
            </section>
          )
        })}
      </div>
    </details>
  )
}
