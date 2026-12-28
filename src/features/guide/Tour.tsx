import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { emit } from '../../platform/events'
import { closeGuide } from '../../state/guide'
import { buttonPrimary } from '../../ui/styles'
import { TOUR } from './tour-stops'

/** Space around the highlighted part, and between it and the card. */
const PAD = 6
const GAP = 12
/** The page moves under the tour (tabs load, panels slide in), so look again this often. */
const LOOK_MS = 120

interface Box {
  top: number
  left: number
  width: number
  height: number
}

function boxOf(target: string): Box | null {
  const el = document.querySelector(`[data-tour="${target}"]`)
  const r = el?.getBoundingClientRect()
  if (!r || r.width === 0 || r.height === 0) return null
  const top = Math.max(0, r.top - PAD)
  const left = Math.max(0, r.left - PAD)
  return { top, left, width: Math.min(window.innerWidth, r.right + PAD) - left, height: Math.min(window.innerHeight, r.bottom + PAD) - top }
}

const sameBox = (a: Box | null, b: Box | null) => a === b || (!!a && !!b && a.top === b.top && a.left === b.left && a.width === b.width && a.height === b.height)

/** Where the card goes: under the highlighted part, else above or beside it, else at the bottom of the window. */
function cardPlace(box: Box | null, card: { width: number; height: number }, open = false): { top: number; left: number } {
  const maxTop = window.innerHeight - card.height - GAP
  const left = (at: number) => Math.max(GAP, Math.min(at, window.innerWidth - card.width - GAP))
  // Clear of the tree in the middle, and of the tabs at the bottom of a phone.
  if (open) return { top: maxTop - 88, left: GAP }
  if (!box) return { top: Math.max(GAP, maxTop / 2), left: left((window.innerWidth - card.width) / 2) }
  const under = box.top + box.height + GAP
  const above = box.top - card.height - GAP
  const beside = box.left + box.width + GAP
  // Beside a tall part, rather than over its buttons.
  if (under > maxTop && above < GAP && beside + card.width + GAP <= window.innerWidth) return { top: box.top, left: beside }
  return { top: under <= maxTop ? under : above >= GAP ? above : Math.max(GAP, maxTop), left: left(box.left) }
}

function end(): void {
  emit('show-tab', { tab: 'tasks' })
  closeGuide()
}

/** A walk through the app: it opens each tab and points at the real thing. Changes nothing. */
export default function Tour() {
  const [at, setAt] = useState(0)
  const [box, setBox] = useState<Box | null>(null)
  const [size, setSize] = useState({ width: 352, height: 240 })
  const card = useRef<HTMLDivElement>(null)
  const next = useRef<HTMLButtonElement>(null)
  const stop = TOUR[at]
  const last = at === TOUR.length - 1

  useEffect(() => {
    emit('show-tab', { tab: stop.tab })
    next.current?.focus({ preventScroll: true })
    let shown = false
    const look = () => {
      if (!shown) {
        const el = document.querySelector(`[data-tour="${stop.target}"]`)
        if (el) {
          el.scrollIntoView?.({ block: 'center' })
          shown = true
        }
      }
      const found = boxOf(stop.target)
      setBox((old) => (sameBox(old, found) ? old : found))
    }
    look()
    const timer = setInterval(look, LOOK_MS)
    return () => clearInterval(timer)
  }, [stop])

  // Arrow keys step through; Tab stays in the card. On the window, so they
  // still work after a click on the dimmed page.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') end()
      else if (e.key === 'ArrowRight' && !last) setAt(at + 1)
      else if (e.key === 'ArrowLeft' && at > 0) setAt(at - 1)
      else if (e.key === 'Tab') {
        const buttons = [...(card.current?.querySelectorAll('button') ?? [])]
        const to = buttons.indexOf(document.activeElement as HTMLButtonElement) + (e.shiftKey ? -1 : 1)
        e.preventDefault()
        buttons.at(to % buttons.length)?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [at, last])

  useLayoutEffect(() => {
    const r = card.current?.getBoundingClientRect()
    if (r && (Math.abs(r.width - size.width) > 1 || Math.abs(r.height - size.height) > 1)) setSize({ width: r.width, height: r.height })
  }, [at, box, size])

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="tour-title"
      aria-describedby="tour-text"
      className="fixed inset-0 z-50"
    >
      {stop.open ? null : box ? (
        <div aria-hidden="true" className="tour-spot pointer-events-none absolute rounded-2xl ring-2 ring-emerald-400" style={box} />
      ) : (
        <div aria-hidden="true" className="absolute inset-0 bg-black/65" />
      )}
      <div ref={card} className="tour-card absolute w-[min(22rem,calc(100vw-1.5rem))] space-y-3 rounded-2xl border border-stone-700 bg-stone-900 p-4 text-sm text-stone-200 shadow-2xl" style={cardPlace(box, size, stop.open)}>
        <div aria-live="polite" className="space-y-2">
          <h2 id="tour-title" className="text-base font-semibold text-emerald-300">
            {stop.title}
          </h2>
          <p id="tour-text">{stop.text}</p>
          {stop.examples && (
            <ul aria-label="Examples" className="flex flex-wrap gap-1.5">
              {stop.examples.map((x) => (
                <li key={x} className="rounded-full border border-stone-600 bg-stone-800 px-2 py-0.5 text-xs text-stone-100">
                  {x}
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="flex items-center gap-2">
          <span className="mr-auto text-xs tabular-nums text-stone-400">
            {at + 1} of {TOUR.length}
          </span>
          {!last && (
            <button type="button" onClick={end} className="rounded-full px-3 py-2 text-stone-400 hover:text-stone-100">
              Skip
            </button>
          )}
          {at > 0 && (
            <button type="button" onClick={() => setAt(at - 1)} className="rounded-full px-3 py-2 text-stone-300 hover:text-stone-50">
              Back
            </button>
          )}
          <button ref={next} type="button" onClick={() => (last ? end() : setAt(at + 1))} className={buttonPrimary}>
            {last ? 'Done' : 'Next'}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
