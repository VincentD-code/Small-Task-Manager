import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react'
import { FOCUS_LENGTHS } from '../../domain/focus-session'
import { readFocusMinutes, writeFocusMinutes } from '../../state/focus-session'
import { DataSection } from './DataSection'
import { GoogleSettings } from './GoogleSettings'
import { useGoogleSync } from '../../state/google-sync'
import { completionNotes, play, readSoundFlag, writeSoundFlag } from '../../platform/sound'
import { safeStorage } from '../../platform/storage'
import { LIGHT_KEY, PARTICLE_FLAG_KEY, SKY_KEY, WEATHER_KEY, WIND_FLAG, readLightDir, readParticlesFlag, readSkyHours, readSkyPref, readWeatherPref, readWindFlag, writeSkyHours, type WeatherPrefValue } from '../../platform/flags'
import { canInstall, promptInstall, subscribeInstall } from '../../platform/pwa/install'
import { hasLaunchFiles, subscribeLaunch } from '../../platform/pwa/launch'
import { setClock24, useClock } from '../../state/clock'
import { refreshBackdrop, setBackdrop, useBackdrop } from '../../state/backdrop'
import { withTransition } from '../../ui/transition'
import { toast } from '../../ui/toast-store'
import { DayHoursFields } from '../../ui/DayHoursFields'
import { buttonSmall, sectionHeading, toggleSmall } from '../../ui/styles'
import { readThemePref, setThemePref, type ThemePref } from '../../platform/theme'
import type { SkyPref } from '../../domain/sky'
import { notificationSupport, notificationsEnabled, requestNotifications, setNotificationsEnabled, type NotifySupport } from '../../platform/notify'

const WEATHER_CHOICES: { id: WeatherPrefValue; label: string }[] = [
  { id: 'auto', label: 'Auto' },
  { id: 'north', label: 'Northern' },
  { id: 'south', label: 'Southern' },
  { id: 'off', label: 'Off' },
]

const SKY_CHOICES: { id: SkyPref; label: string }[] = [
  { id: 'auto', label: 'Auto' },
  { id: 'day', label: 'Day' },
  { id: 'night', label: 'Night' },
]

const THEMES: { id: ThemePref; label: string }[] = [
  { id: 'system', label: 'System' },
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
]

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={`settings-${title}`} className="glass p-5 rounded-2xl space-y-4">
      <h3 id={`settings-${title}`} className={sectionHeading}>
        {title}
      </h3>
      {children}
    </section>
  )
}

/** One labelled on/off switch row. */
const NOTIFY_HINT =
  "Reminders (and the end of a focus session) pop up as system notifications while Hourwood is open but minimised or in a background tab. They can't arrive while it's closed: browsers don't let web apps schedule them."

function NotificationSettings() {
  const [support, setSupport] = useState<NotifySupport>(notificationSupport)
  const [enabled, setEnabled] = useState(notificationsEnabled)
  if (support === 'granted') {
    return (
      <Toggle
        label="System notifications for reminders"
        hint={NOTIFY_HINT}
        on={enabled}
        onChange={(next) => {
          setEnabled(next)
          setNotificationsEnabled(next)
        }}
      />
    )
  }
  return (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div>
        <p className="text-sm text-stone-200">System notifications for reminders</p>
        <p className="text-xs text-stone-400">{NOTIFY_HINT}</p>
        {support === 'denied' && (
          <p className="mt-1 text-xs text-amber-300">Blocked for this site. Allow notifications in your browser's site settings, then come back.</p>
        )}
        {support === 'unsupported' && <p className="mt-1 text-xs text-stone-400">This browser doesn't support notifications.</p>}
      </div>
      {support === 'default' && (
        <button
          type="button"
          className={buttonSmall}
          onClick={() => {
            void requestNotifications().then((next) => {
              setSupport(next)
              if (next === 'granted') toast({ text: 'Notifications allowed for reminders.', tone: 'success' })
            })
          }}
        >
          Allow notifications
        </button>
      )}
    </div>
  )
}

function Toggle({ label, hint, on, onChange }: { label: string; hint: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div>
        <p className="text-sm text-stone-200">{label}</p>
        <p className="text-xs text-stone-400">{hint}</p>
      </div>
      <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} className={toggleSmall(on)}>
        {on ? 'On' : 'Off'}
      </button>
    </div>
  )
}

function useStorageInfo() {
  const [info, setInfo] = useState<{ persisted: boolean | null; usedMb: number | null }>({ persisted: null, usedMb: null })
  useEffect(() => {
    const s = typeof navigator === 'undefined' ? undefined : navigator.storage
    if (!s) return
    let live = true
    void Promise.all([s.persisted?.().catch(() => null) ?? null, s.estimate?.().catch(() => null) ?? null]).then(([persisted, est]) => {
      if (live) setInfo({ persisted: persisted ?? null, usedMb: est?.usage != null ? est.usage / 1_048_576 : null })
    })
    return () => {
      live = false
    }
  }, [])
  return info
}

const GROUPS = ['Look', 'Tree', 'Focus', 'Google', 'Data', 'About'] as const
type Group = (typeof GROUPS)[number]

/** Settings tab: sound, tree display, data, and about the app. */
export function SettingsPanel() {
  const h24 = useClock((s) => s.h24)
  const [focusMinutes, setFocusMinutes] = useState(readFocusMinutes)
  // An opened .json file lands on Data, where Import tasks takes it.
  const [group, setGroup] = useState<Group>(() => (hasLaunchFiles() ? 'Data' : 'Look'))
  useEffect(
    () =>
      subscribeLaunch(() => {
        if (hasLaunchFiles()) setGroup('Data')
      }),
    [],
  )
  const backdropOn = useBackdrop((s) => s.on)
  const [sound, setSound] = useState(readSoundFlag)
  const [theme, setTheme] = useState(readThemePref)
  const [lightRight, setLightRight] = useState(() => readLightDir() === 'right')
  const [wind, setWind] = useState(() => readWindFlag())
  const [particles, setParticles] = useState(() => readParticlesFlag())
  const [weather, setWeather] = useState(readWeatherPref)
  const [sky, setSky] = useState(readSkyPref)
  const installable = useSyncExternalStore(subscribeInstall, canInstall, () => false)
  const storage = useStorageInfo()
  const google = useGoogleSync((s) => s.clientId !== '')

  /** Tree settings show at once on the living backdrop. */
  const setPref = (key: string, value: string) => {
    safeStorage.set(key, value)
    refreshBackdrop()
  }

  return (
    <div className="space-y-4">
      <h2 className="text-2xl font-semibold tracking-tight text-stone-50 on-scene">Settings</h2>

      <div role="group" aria-label="Settings sections" className="glass inline-flex max-w-full flex-wrap gap-0.5 rounded-3xl p-1 text-sm">
        {GROUPS.map((g) => (
          <button
            key={g}
            type="button"
            data-tour={g === 'Data' ? 'data' : undefined}
            aria-pressed={group === g}
            onClick={() => withTransition(() => setGroup(g))}
            className={`relative rounded-full px-3 py-1 transition-colors ${group === g ? 'text-stone-50' : 'text-stone-300 hover:text-stone-50'}`}
          >
            {group === g && <span aria-hidden="true" className="absolute inset-0 rounded-full bg-stone-700 [view-transition-name:view-pill]" />}
            <span className="relative">{g}</span>
          </button>
        ))}
      </div>

      <div key={group} className="panel-in space-y-4">
      {group === 'Look' && (
        <>
      <Section title="Appearance">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p id="theme-label" className="text-sm text-stone-200">Theme</p>
            <p className="text-xs text-stone-400">System follows your device's light or dark setting.</p>
          </div>
          <div role="radiogroup" aria-labelledby="theme-label" className="flex gap-1">
            {THEMES.map((t) => (
              <button
                key={t.id}
                type="button"
                role="radio"
                aria-checked={theme === t.id}
                onClick={() => {
                  setTheme(t.id)
                  setThemePref(t.id)
                }}
                className={toggleSmall(theme === t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
        <Toggle label="24-hour clock" hint="15:46 instead of 3:46 PM, everywhere in the app. Pressing the clock on the Tasks tab switches it too." on={h24} onChange={setClock24} />
      </Section>
      <Section title="Sound">
        <Toggle
          label="Sound effects"
          hint="Chimes for completions, unlocks and new seasons."
          on={sound}
          onChange={(next) => {
            setSound(next)
            writeSoundFlag(next)
            // The preview chime doubles as the gesture that unlocks audio.
            if (next) play(completionNotes(5), true)
          }}
        />
      </Section>
      <Section title="Notifications">
        <NotificationSettings />
      </Section>
        </>
      )}
      {group === 'Tree' && (
        <>
      <Section title="Tree">
        <Toggle
          label="Living backdrop"
          hint="Your tree stands behind every screen. Turn it off for a plain page, or to save battery."
          on={backdropOn}
          onChange={setBackdrop}
        />
        <Toggle
          label="Light from the right"
          hint="Which side leaf and fruit highlights fall from."
          on={lightRight}
          onChange={(next) => {
            setLightRight(next)
            setPref(LIGHT_KEY, next ? 'right' : 'left')
          }}
        />
        <Toggle
          label="Wind"
          hint="Branches, leaves and fruits sway, with gusts now and then (always still with reduced motion)."
          on={wind}
          onChange={(next) => {
            setWind(next)
            setPref(WIND_FLAG, next ? 'on' : 'off')
          }}
        />
        <Toggle
          label="Particles"
          hint="Leaves that come loose, and sparks when a hard task's fruit roots."
          on={particles}
          onChange={(next) => {
            setParticles(next)
            setPref(PARTICLE_FLAG_KEY, next ? 'on' : 'off')
          }}
        />
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p id="sky-label" className="text-sm text-stone-200">Sky</p>
            <p className="text-xs text-stone-400">Auto follows your day below: dawn, day, dusk and night. Or keep it always day or always night. A few backgrounds have their own light.</p>
          </div>
          <div role="radiogroup" aria-labelledby="sky-label" className="flex flex-wrap gap-1">
            {SKY_CHOICES.map((c) => (
              <button
                key={c.id}
                type="button"
                role="radio"
                aria-checked={sky === c.id}
                onClick={() => {
                  setSky(c.id)
                  if (c.id === 'auto') safeStorage.remove(SKY_KEY)
                  else safeStorage.set(SKY_KEY, c.id)
                  refreshBackdrop()
                }}
                className={toggleSmall(sky === c.id)}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>
        <div>
          <p className="text-sm text-stone-200">Your day</p>
          <p className="mb-2 text-xs text-stone-400">Where the sun and the moon stand in the calendar, and when the sky behind your tree gets light and dark.</p>
          <div className="max-w-sm">
            <DayHoursFields
              initial={readSkyHours()}
              onChange={(hours) => {
                if (!hours) return
                writeSkyHours(hours)
                refreshBackdrop()
              }}
            />
          </div>
        </div>
      </Section>
      <Section title="Seasons">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p id="weather-label" className="text-sm text-stone-200">Seasonal weather</p>
            <p className="text-xs text-stone-400">Snow, blossom, fireflies or falling leaves by the real calendar. Auto guesses your hemisphere from your time zone.</p>
          </div>
          <div role="radiogroup" aria-labelledby="weather-label" className="flex flex-wrap gap-1">
            {WEATHER_CHOICES.map((c) => (
              <button
                key={c.id}
                type="button"
                role="radio"
                aria-checked={weather === c.id}
                onClick={() => {
                  setWeather(c.id)
                  if (c.id === 'auto') safeStorage.remove(WEATHER_KEY)
                  else safeStorage.set(WEATHER_KEY, c.id)
                  refreshBackdrop()
                }}
                className={toggleSmall(weather === c.id)}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>
      </Section>
        </>
      )}
      {group === 'Focus' && (
        <>
      <Section title="Focus">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm text-stone-200">Usual session length</p>
            <p className="text-xs text-stone-400">
              For tasks without a time estimate; the others get the time they still need. Start one on the Focus tab, from a task's ⋯ menu or with F. A bud swells on your tree while the time runs; finish the task and it becomes the fruit.
            </p>
          </div>
          <div role="group" aria-label="Focus session length" className="flex gap-2">
            {FOCUS_LENGTHS.map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={focusMinutes === m}
                onClick={() => {
                  setFocusMinutes(m)
                  writeFocusMinutes(m)
                }}
                className={toggleSmall(focusMinutes === m)}
              >
                {m} min
              </button>
            ))}
          </div>
        </div>
      </Section>
        </>
      )}
      {group === 'Google' && (
        <>
      <Section title="Google Tasks">
        <GoogleSettings />
      </Section>
        </>
      )}
      {group === 'Data' && (
        <>
      <Section title="Data">
        <DataSection />
      </Section>
        </>
      )}
      {group === 'About' && (
        <>
      <Section title="App">
        <p className="text-sm text-stone-300">
          Hourwood v{__APP_VERSION__} · {google ? 'saved on this device; syncs with your Google Tasks' : 'everything stays on this device'}
          {storage.usedMb !== null && ` · ${storage.usedMb < 1 ? '< 1' : storage.usedMb.toFixed(1)} MB used`}
          {storage.persisted === true && ' · storage kept permanently'}
        </p>
        <p className="text-xs text-stone-400">
          Calendar files are read with{' '}
          <a href="https://github.com/kewisch/ical.js" target="_blank" rel="noopener noreferrer" className="underline">
            ical.js
          </a>{' '}
          (MPL 2.0).
        </p>
        {installable ? (
          <button
            type="button"
            className={buttonSmall}
            onClick={() => {
              void promptInstall().then((ok) => {
                if (ok) toast({ text: 'Installed: open Hourwood from your desktop or Start menu.', tone: 'success' })
              })
            }}
          >
            Install app
          </button>
        ) : (
          <p className="text-xs text-stone-400">
            To install as an app, use Chrome or Edge on the live site (the install icon in the address bar), or Share → Add to
            Home Screen on a phone.
          </p>
        )}
        <p className="text-xs text-stone-400">Keyboard shortcuts: press ? on the Tasks tab.</p>
      </Section>
        </>
      )}
      </div>
    </div>
  )
}
