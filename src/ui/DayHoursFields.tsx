import { useState } from 'react'
import { isSkyHours, type SkyHours } from '../domain/sky'
import { fieldInput, fieldLabel } from './styles'

const pad2 = (n: number) => String(n).padStart(2, '0')
const toInput = (minutes: number) => `${pad2(Math.floor(minutes / 60))}:${pad2(minutes % 60)}`
/** Minutes, or NaN while the field is half typed. */
const fromInput = (text: string) => (/^\d\d:\d\d/.test(text) ? Number(text.slice(0, 2)) * 60 + Number(text.slice(3, 5)) : NaN)

/** The two times of the sun and the moon. `onChange` gets null while they can't be used. */
export function DayHoursFields({ initial, onChange, focusOn }: { initial: SkyHours; onChange: (hours: SkyHours | null) => void; focusOn?: 'sun' | 'moon' }) {
  const [text, setText] = useState({ sun: toInput(initial.sun), moon: toInput(initial.moon) })
  const parsed = { sun: fromInput(text.sun), moon: fromInput(text.moon) }
  const set = (patch: Partial<typeof text>) => {
    const next = { ...text, ...patch }
    setText(next)
    const hours = { sun: fromInput(next.sun), moon: fromInput(next.moon) }
    onChange(isSkyHours(hours) ? hours : null)
  }
  return (
    <div>
      <div className="grid grid-cols-2 gap-3">
        {(['sun', 'moon'] as const).map((which) => (
          <div key={which}>
            <label htmlFor={`day-${which}`} className={fieldLabel}>
              {which === 'sun' ? 'Get up (sun)' : 'Go to sleep (moon)'}
            </label>
            {/* oxlint-disable-next-line jsx-a11y/no-autofocus -- in the dialog the pressed icon opens its own field */}
            <input id={`day-${which}`} type="time" autoFocus={focusOn === which} value={text[which]} onChange={(e) => set({ [which]: e.target.value })} className={fieldInput} />
          </div>
        ))}
      </div>
      {!isSkyHours(parsed) && (
        <p role="alert" className="mt-1 text-xs text-amber-300">
          Fill in both times, at least an hour apart.
        </p>
      )}
    </div>
  )
}
