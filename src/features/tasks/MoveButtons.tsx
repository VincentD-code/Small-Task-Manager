import { buttonSmall } from '../../ui/styles'

export interface MoveChoice {
  label: string
  /** null = not possible here. */
  run: (() => void) | null
}

/** Move a board or a category step by step: the keyboard and touch path beside dragging. */
export function MoveButtons({ moves }: { moves: readonly MoveChoice[] }) {
  return (
    <div role="group" aria-label="Position" className="flex flex-wrap gap-1.5">
      {moves.map((m) => (
        <button key={m.label} type="button" className={buttonSmall} disabled={!m.run} onClick={() => m.run?.()}>
          {m.label}
        </button>
      ))}
    </div>
  )
}
