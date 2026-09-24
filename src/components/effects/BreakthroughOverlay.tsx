import { useEffect, useRef } from 'react'
import { getRealmName } from '../../lib/realms'

interface Props {
  realmRank: number
  /** Current layer within the rank (0-indexed completed count). */
  subLevel?: number
  /** Layers required to leave the rank. */
  subTotal?: number
  /** True when this breakthrough wrapped into a new rank. */
  rankedUp?: boolean
  /** Capacity gained by this breakthrough (new − old), shown as consequence. */
  capacityGain?: number
  onDone: () => void
}

export function BreakthroughOverlay({ realmRank, subLevel, subTotal, rankedUp, capacityGain, onDone }: Props) {
  const onDoneRef = useRef(onDone)
  onDoneRef.current = onDone
  const dismissRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const timer = setTimeout(() => onDoneRef.current(), 4000)
    dismissRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onDoneRef.current()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('keydown', onKey)
    }
  }, [])

  const realmName = getRealmName(realmRank)

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center" role="dialog" aria-modal="true" aria-label={`Breakthrough to ${realmName}`}>
      <div className="absolute inset-0 bg-black/40" onClick={onDone} aria-hidden="true" />

      <div className="relative flex flex-col items-center">
        <svg className="absolute inset-0 w-72 h-72 -top-36 -left-36" viewBox="0 0 100 100">
          <circle
            cx="50" cy="50" r="8"
            fill="none" stroke="#d97706" strokeWidth="1.5"
            className="animate-[ping_2s_ease-out_infinite] opacity-60"
          />
          <circle
            cx="50" cy="50" r="16"
            fill="none" stroke="#d97706" strokeWidth="1"
            className="animate-[ping_2s_ease-out_infinite] opacity-40"
            style={{ animationDelay: '0.3s' }}
          />
          <circle
            cx="50" cy="50" r="24"
            fill="none" stroke="#d97706" strokeWidth="0.8"
            className="animate-[ping_2s_ease-out_infinite] opacity-25"
            style={{ animationDelay: '0.6s' }}
          />
          <circle
            cx="50" cy="50" r="32"
            fill="none" stroke="#d97706" strokeWidth="0.5"
            className="animate-[ping_2s_ease-out_infinite] opacity-15"
            style={{ animationDelay: '0.9s' }}
          />
          <circle
            cx="50" cy="50" r="40"
            fill="none" stroke="#d97706" strokeWidth="0.3"
            className="animate-[ping_2s_ease-out_infinite] opacity-10"
            style={{ animationDelay: '1.2s' }}
          />
        </svg>

        <div className="text-center z-10">
          <div className="text-4xl font-bold text-amber-400 drop-shadow-[0_0_15px_rgba(217,119,6,0.6)] animate-[bounce-in_0.5s_ease-out]">
            BREAKTHROUGH!
          </div>
          <div className="mt-2 text-lg text-amber-200/80 drop-shadow-[0_0_8px_rgba(217,119,6,0.4)] animate-[fade-in_0.8s_ease-out]">
            {realmName}
            {rankedUp ? '' : subLevel !== undefined && subTotal !== undefined ? ` — Layer ${subLevel + 1}/${subTotal}` : ''}
          </div>
          {rankedUp && (
            <div className="text-sm font-semibold text-amber-300 animate-[fade-in_0.8s_ease-out]">
              RANK UP!
            </div>
          )}
          <div className="mt-1 text-sm text-stone-300 animate-[fade-in_0.8s_ease-out]">
            {capacityGain !== undefined && capacityGain > 0 ? `+${capacityGain} dantian capacity · ` : ''}task Qi +2%
          </div>
          <button
            ref={dismissRef}
            onClick={onDone}
            className="mt-4 px-4 py-2 text-sm rounded bg-stone-700/60 hover:bg-stone-600/60 text-stone-300 transition-colors pointer-events-auto"
          >
            Dismiss
          </button>
        </div>
      </div>
    </div>
  )
}
