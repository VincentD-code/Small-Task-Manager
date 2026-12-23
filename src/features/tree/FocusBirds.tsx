import { useTaskStore } from '../../state/taskStore'
import { useFruitStore } from '../../state/fruitStore'
import { useFocus } from '../../state/focus'
import { focusStatus } from '../../domain/focus'
import { localDayKey } from '../../domain/dates'

const BIRDS = [
  { x: 22, y: 18, s: 1, delay: '0s' },
  { x: 30, y: 12, s: 0.8, delay: '-3s' },
  { x: 72, y: 22, s: 0.9, delay: '-6s' },
]

/**
 * Daily-focus bonus (review I-G5): when today's focus is complete, a few
 * birds glide over the tree for the rest of the day. Cosmetic only. A DOM
 * overlay on the stage (not engine marks); still under reduced motion.
 */
export function FocusBirds({ bright = false }: { bright?: boolean }) {
  const focus = useFocus()
  const tasks = useTaskStore((s) => s.tasks)
  const fruits = useFruitStore((s) => s.fruits)
  if (!focusStatus(focus, tasks, fruits, localDayKey(Date.now())).complete) return null
  return (
    <svg aria-hidden="true" className="pointer-events-none absolute inset-0 w-full h-full" viewBox="0 0 100 60" preserveAspectRatio="xMidYMid meet">
      {BIRDS.map((b, i) => (
        <g key={i} className="focus-bird" style={{ animationDelay: b.delay }}>
          <path
            d={`M ${b.x - 3 * b.s} ${b.y - 1 * b.s} Q ${b.x - 1.4 * b.s} ${b.y - 1.8 * b.s} ${b.x} ${b.y + 0.5 * b.s} Q ${b.x + 1.4 * b.s} ${b.y - 1.8 * b.s} ${b.x + 3 * b.s} ${b.y - 1 * b.s}`}
            fill="none"
            stroke={bright ? '#292524' : '#e7e5e4'}
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
            style={{ strokeWidth: 2 }}
          />
        </g>
      ))}
    </svg>
  )
}
