import { useEffect, useId, useRef, useState, type ReactNode } from 'react'

export interface Bar {
  key: string
  /** Short x-axis label (may include a marker). */
  axisLabel: ReactNode
  value: number
  /** Tooltip / table text, e.g. "Week of Nov 30". */
  label: string
  /** Secondary tooltip line, e.g. "27 growth points". */
  detail?: string
}

interface BarChartProps {
  bars: readonly Bar[]
  /** Unit for values, e.g. "fruits". */
  unit: string
  /** Accessible chart title (also the table caption). */
  title: string
  height?: number
}

// Single series → one validated hue (emerald-500 passes the dark-surface
// lightness band + 3:1 contrast). Text stays in text inks, never bar color.
// Theme-aware (index.css): emerald-500 on dark, emerald-600 on light, both >= 3:1.
const BAR = 'var(--chart-bar)'
const BAR_HOVER = 'var(--chart-bar-hover)'
const GRID = 'var(--chart-grid)'

function niceMax(v: number): number {
  if (v <= 4) return 4
  const pow = 10 ** Math.floor(Math.log10(v))
  for (const m of [1, 2, 2.5, 5, 10]) if (m * pow >= v) return m * pow
  return 10 * pow
}

/**
 * Single-series vertical bar chart: thin bars with 4px rounded data-ends
 * anchored to the baseline, 2px gaps, recessive grid, per-bar hover/focus
 * tooltip, and a table view so no value is tooltip-only.
 */
export function BarChart({ bars, unit, title, height = 140 }: BarChartProps) {
  const [active, setActive] = useState<number | null>(null)
  const tableId = useId()
  const plotRef = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(600)
  useEffect(() => {
    const el = plotRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(60, Math.floor(e.contentRect.width))))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const max = niceMax(Math.max(0, ...bars.map((b) => b.value)))
  // Drawn in real pixels so the 4px rounded data-ends never stretch.
  const W = width
  const H = height
  const slot = W / Math.max(1, bars.length)
  // Thin bars; the slot remainder is the gap (always >= 2px).
  const barW = Math.max(2, Math.min(slot - 2, slot * 0.62, 28))
  const ticks = [0, max / 2, max]
  const peak = bars.reduce((best, b, i) => (b.value > (bars[best]?.value ?? -1) ? i : best), 0)

  return (
    <figure className="m-0">
      <div className="relative flex gap-1">
        <div className="flex flex-col justify-between text-xs text-stone-400 tabular-nums text-right pr-1" style={{ height: H }} aria-hidden="true">
          {[...ticks].reverse().map((t) => (
            <span key={t} className="leading-none">{Number.isInteger(t) ? t : t.toFixed(1)}</span>
          ))}
        </div>
        <div ref={plotRef} className="relative flex-1 min-w-0">
          <svg
            viewBox={`0 0 ${W} ${H}`}
            width="100%"
            height={H}
            role="img"
            aria-label={`${title}. Values in the table below.`}
            onPointerLeave={() => setActive(null)}
          >
            {ticks.map((t) => (
              <line key={t} x1={0} x2={W} y1={H - (t / max) * H} y2={H - (t / max) * H} style={{ stroke: GRID }} strokeWidth={1} />
            ))}
            {bars.map((b, i) => {
              const h = (b.value / max) * H
              const x = i * slot + (slot - barW) / 2
              const r = Math.min(4, barW / 2, h)
              const y = H - h
              const d =
                h <= 0
                  ? ''
                  : `M${x},${H} V${y + r} Q${x},${y} ${x + r},${y} H${x + barW - r} Q${x + barW},${y} ${x + barW},${y + r} V${H} Z`
              return (
                <g key={b.key}>
                  {d && <path d={d} style={{ fill: active === i ? BAR_HOVER : BAR }} />}
                  {/* Hit target: the full column, bigger than the mark. */}
                  <rect
                    x={i * slot}
                    y={0}
                    width={slot}
                    height={H}
                    fill="transparent"
                    tabIndex={0}
                    aria-label={`${b.label}: ${b.value} ${unit}${b.detail ? `, ${b.detail}` : ''}`}
                    onPointerEnter={() => setActive(i)}
                    onFocus={() => setActive(i)}
                    onBlur={() => setActive(null)}
                    className="outline-none focus:stroke-stone-400"
                  />
                </g>
              )
            })}
          </svg>
          {/* Selective direct label: the peak only. */}
          {bars[peak] && bars[peak].value > 0 && active === null && (
            <span
              className="pointer-events-none absolute -translate-x-1/2 text-xs text-stone-300 tabular-nums"
              style={{ left: `${((peak + 0.5) / bars.length) * 100}%`, top: Math.max(0, H - (bars[peak].value / max) * H - 14) }}
            >
              {bars[peak].value}
            </span>
          )}
          {active !== null && bars[active] && (
            <div
              role="tooltip"
              className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded border border-stone-700 bg-stone-900 px-2 py-1 text-xs whitespace-nowrap shadow"
              style={{ left: `${((active + 0.5) / bars.length) * 100}%`, top: Math.max(14, H - (bars[active].value / max) * H - 4) }}
            >
              <div className="text-stone-100 font-semibold tabular-nums">
                {bars[active].value} {unit}
              </div>
              <div className="text-stone-400">{bars[active].label}</div>
              {bars[active].detail && <div className="text-stone-400">{bars[active].detail}</div>}
            </div>
          )}
          <div className="mt-1 flex text-xs text-stone-400" aria-hidden="true">
            {bars.map((b) => (
              <span key={b.key} className="flex-1 text-center truncate">{b.axisLabel}</span>
            ))}
          </div>
        </div>
      </div>
      <details className="mt-1 text-xs text-stone-400">
        <summary className="cursor-pointer select-none">Show as table</summary>
        <table id={tableId} className="mt-1 w-full text-left">
          <caption className="sr-only">{title}</caption>
          <thead>
            <tr className="text-stone-400">
              <th scope="col" className="font-medium py-0.5">Bucket</th>
              <th scope="col" className="font-medium py-0.5 text-right">{unit}</th>
              <th scope="col" className="font-medium py-0.5 text-right">Detail</th>
            </tr>
          </thead>
          <tbody>
            {bars.map((b) => (
              <tr key={b.key} className="border-t border-stone-800">
                <td className="py-0.5">{b.label}</td>
                <td className="py-0.5 text-right tabular-nums text-stone-300">{b.value}</td>
                <td className="py-0.5 text-right">{b.detail ?? ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  )
}
