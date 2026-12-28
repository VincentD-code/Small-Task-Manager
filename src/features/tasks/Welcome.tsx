import { useState } from 'react'
import { safeStorage } from '../../platform/storage'
import { startTour } from '../../state/guide'
import { fullSpectrum } from '../../domain/difficulty-spectrum'
import { buttonPrimary } from '../../ui/styles'

export const WELCOME_KEY = 'task-tree-welcome'

/**
 * First run (review I-U6): three short steps, shown on an empty list until
 * dismissed. The caller decides when the list counts as a first run.
 */
export function Welcome() {
  const [hidden, setHidden] = useState(() => safeStorage.get(WELCOME_KEY) === 'done')
  if (hidden) return null
  const colours = fullSpectrum()
  return (
    <section aria-labelledby="welcome-title" className="glass p-5 rounded-2xl space-y-4">
      <h3 id="welcome-title" className="text-lg font-semibold text-emerald-300">
        Welcome to Hourwood
      </h3>
      <ol className="space-y-3 text-sm text-stone-200 list-none">
        <li className="flex gap-3">
          <span aria-hidden="true" className="font-semibold text-emerald-400">1</span>
          <span>
            <strong>Add a task</strong> in the box above and pick its colour: red is easy, magenta is hard
            <span aria-hidden="true" className="ml-2 inline-flex gap-0.5 align-middle">
              {colours.map((s) => (
                <span key={s.difficulty} className="inline-block w-2 h-2 rounded-full" style={{ background: s.css }} />
              ))}
            </span>
            . You can type details too: <em>Call the dentist friday d4</em>.
          </span>
        </li>
        <li className="flex gap-3">
          <span aria-hidden="true" className="font-semibold text-emerald-400">2</span>
          <span>
            <strong>Tick it off.</strong> A fruit in its colour roots on your tree, and harder tasks grow the tree faster.
          </span>
        </li>
        <li className="flex gap-3">
          <span aria-hidden="true" className="font-semibold text-emerald-400">3</span>
          <span>
            <strong>Watch it grow</strong> on the Tree tab, from seed to World Tree. When a season is done, plant a new one;
            the old tree goes to your Grove.
          </span>
        </li>
      </ol>
      <p className="text-xs text-stone-400">Everything stays on this device. Settings → Data has Backup and Restore.</p>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className={buttonPrimary} onClick={startTour}>
          Show me around
        </button>
        <button
          type="button"
          className="rounded-full px-3 py-2 text-sm text-stone-300 hover:text-stone-50"
          onClick={() => {
            safeStorage.set(WELCOME_KEY, 'done')
            setHidden(true)
          }}
        >
          Got it
        </button>
      </div>
    </section>
  )
}
