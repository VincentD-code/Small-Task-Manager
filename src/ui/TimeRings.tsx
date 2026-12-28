import { dayShare, weekShare } from '../domain/time-rings'
import { shortTime, timeOfDay } from '../domain/clock'
import { setClock24, useClock } from '../state/clock'
import { useMinute } from './use-minute'

const RINGS = [
  { r: 44, color: '#fbbf24' },
  { r: 36, color: '#34d399' },
  { r: 28, color: '#c08457' },
] as const

/**
 * A clock drawn as tree rings: the outer ring is the day, then the week,
 * then this season's tree on its way to World Tree. Pressing it switches
 * between 24-hour and 12-hour time.
 */
export function TimeRings({ season }: { season: number }) {
  const now = useMinute()
  const shares = [dayShare(now), weekShare(now), Math.min(1, Math.max(0, season))]
  const h24 = useClock((s) => s.h24)
  const time = timeOfDay(now, h24)
  const label = `${time}. Day ${Math.round(shares[0] * 100)}% gone, week ${Math.round(shares[1] * 100)}% gone, season's tree ${Math.round(shares[2] * 100)}% grown.`
  return (
    <button type="button" onClick={() => setClock24(!h24)} aria-label={`${label} Switch to ${h24 ? 12 : 24}-hour time.`} title={`Rings from outside: today, this week, this season's tree\n${label}\nPress for ${h24 ? 12 : 24}-hour time`} className="glass relative block h-24 w-24 shrink-0 rounded-full p-1.5">
      <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90" aria-hidden="true">
        {RINGS.map(({ r, color }, i) => (
          <g key={r} fill="none" strokeWidth="4.5" strokeLinecap="round">
            <circle cx="50" cy="50" r={r} stroke="currentColor" className="text-stone-700/70" />
            <circle cx="50" cy="50" r={r} stroke={color} pathLength={100} strokeDasharray={`${shares[i] * 100} 100`} className="ring-grow" />
          </g>
        ))}
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-xs font-semibold tabular-nums text-stone-100">{shortTime(now, h24)}</span>
    </button>
  )
}
