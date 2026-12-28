import { buttonSmall } from '../../ui/styles'

/** Move a board or a column one place to the left or right. */
export function MoveButtons({ onMove, canMoveLeft, canMoveRight }: { onMove: (by: -1 | 1) => void; canMoveLeft: boolean; canMoveRight: boolean }) {
  return (
    <div role="group" aria-label="Position" className="flex gap-1.5">
      <button type="button" className={buttonSmall} disabled={!canMoveLeft} onClick={() => onMove(-1)}>
        ← Move left
      </button>
      <button type="button" className={buttonSmall} disabled={!canMoveRight} onClick={() => onMove(1)}>
        Move right →
      </button>
    </div>
  )
}
