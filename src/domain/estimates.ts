/**
 * How long will it take? Suggests minutes for a new task's name: first from
 * the user's own tasks (time tracked, then estimates they set), then from a
 * table of typical times. Pure; always a suggestion the user can drop.
 *
 * Typical times: washing and drying follow manufacturers' programme tables
 * (cotton wash about 1–2½ h, heat pump dryer about 2½–3 h), reading a pace of
 * about 12 pages an hour for technical text. The rest are rules of thumb.
 */
import type { Task } from './types'
import { roundSeconds } from './time-tracking'
import type { BankEntry } from './task-bank'

export interface EstimateSuggestion {
  minutes: number
  /** 'tracked' = timed by the user, 'yours' = an estimate they set, 'typical' = the table. */
  source: 'tracked' | 'yours' | 'typical'
  /** Steps worth adding as subtasks, if any. */
  steps: readonly string[]
}

interface Typical {
  words: RegExp
  minutes: number
  steps?: readonly string[]
}

const LAUNDRY_STEPS = ['Start the wash (about 2 h)', 'Dry it (dryer about 2 h 30)', 'Fold and put away'] as const

/** First match wins, so the specific ones come first. */
const TYPICAL: readonly Typical[] = [
  { words: /\b(quick|short|express) wash\b/, minutes: 30 },
  { words: /\b(fold|iron)(ing)?\b/, minutes: 30 },
  { words: /\b(tumble )?dry(er|ing)\b/, minutes: 150 },
  { words: /\bhang (up )?(the )?(laundry|washing|clothes)\b/, minutes: 15 },
  { words: /\b(laundry|washing machine|(wash|do) (the |my )?(clothes|washing|towels|bedding))\b/, minutes: 120, steps: LAUNDRY_STEPS },
  { words: /\b(run|start) (the )?dishwasher\b/, minutes: 150 },
  { words: /\b(empty|unload|load) (the )?dishwasher\b/, minutes: 10 },
  { words: /\b(dishes|washing up|wash up)\b/, minutes: 20 },
  { words: /\b(change|make) (the |my )?(bed|beds|sheets|bedding)\b/, minutes: 15 },
  { words: /\b(vacuum|hoover)(ing)?\b/, minutes: 30 },
  { words: /\bmop(ping)?\b/, minutes: 30 },
  { words: /\b(clean|scrub) (the |my )?(bathroom|toilet|shower)\b/, minutes: 40 },
  { words: /\bclean (the |my )?kitchen\b/, minutes: 40 },
  { words: /\b(clean|tidy)( up)? (the |my )?room\b/, minutes: 45 },
  { words: /\bclean (the |my )?(flat|apartment|house)\b/, minutes: 120 },
  { words: /\b(trash|rubbish|garbage|recycling|bins?)\b/, minutes: 5 },
  { words: /\bwater (the |my )?plants\b/, minutes: 10 },
  { words: /\b(groceries|grocery|supermarket|food shopping)\b/, minutes: 50 },
  { words: /\bmeal prep\b/, minutes: 90 },
  { words: /\b(cook|make) (the )?(lunch|dinner)\b/, minutes: 45 },
  { words: /\bbak(e|ing)\b/, minutes: 90 },
  { words: /\b(gym|workout|work out)\b/, minutes: 75 },
  { words: /\b(go for a |morning |evening )(run|jog)\b|\b(jogging|running)\b/, minutes: 40 },
  { words: /\bwalk\b/, minutes: 30 },
  { words: /\b(yoga|stretch(ing)?|meditat(e|ion))\b/, minutes: 20 },
  { words: /\bshower\b/, minutes: 15 },
  { words: /\b(haircut|hairdresser|barber)\b/, minutes: 45 },
  { words: /\b(dentist|doctor)('s)? appointment\b|\b(go to|see) the (dentist|doctor)\b/, minutes: 60 },
  { words: /\b(call|phone|ring)\b/, minutes: 15 },
  { words: /\b(reply|answer|write|send)\b.*\be-?mails?\b|\be-?mails\b/, minutes: 20 },
  { words: /\b(pay|transfer)\b.*\b(bills?|rent|invoices?)\b/, minutes: 10 },
  { words: /\bback ?up\b/, minutes: 30 },
  { words: /\b(tax return|taxes)\b/, minutes: 180 },
  { words: /\b(mock|practice|past) (exam|paper|test)\b/, minutes: 120 },
  { words: /\b(flash ?cards|anki)\b/, minutes: 20 },
  { words: /\b(problem|exercise|homework) sheet\b|\bproblem set\b/, minutes: 120 },
  { words: /\blab report\b/, minutes: 180 },
  { words: /\bessay\b/, minutes: 240, steps: ['Outline', 'First draft', 'Revise', 'Check sources'] },
  { words: /\b(presentation|slides)\b/, minutes: 150 },
  { words: /\b(lecture|seminar|tutorial)\b/, minutes: 90 },
  { words: /\b(review|revise|go over|summari[sz]e)\b.*\b(notes|lecture)\b/, minutes: 45 },
  { words: /\bread\b.*\b(chapter|ch)\b/, minutes: 90 },
  { words: /\bread\b.*\b(paper|article)\b/, minutes: 60 },
]

/** What the form filled in before it could suggest: nobody chose it. */
const OLD_DEFAULT = 30
const MINUTES_PER_PAGE = 5
const MAX_MINUTES = 10 * 60

/** "read 30 pages", "pages 20-50", "p. 20–50". */
function pagesIn(name: string): number {
  const range = name.match(/\b(?:pages?|pp?)\.? ?(\d+) ?[-–] ?(\d+)\b/)
  if (range) return Math.max(0, Number(range[2]) - Number(range[1]) + 1)
  const count = name.match(/\b(\d+) ?pages?\b/)
  return count ? Number(count[1]) : 0
}

/** Same kind of task: "GEE ch. 3" and "GEE ch. 4" share a key. */
export function similarKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/[\d.,:;!?#()[\]"'–-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function median(values: readonly number[]): number {
  const s = [...values].sort((a, b) => a - b)
  const mid = Math.floor(s.length / 2)
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2
}

/** To the nearest 5 minutes: more would pretend to know. */
const rounded = (minutes: number) => Math.max(5, Math.min(MAX_MINUTES, Math.round(minutes / 5) * 5))

type PastTask = Pick<Task, 'name' | 'estimatedTime' | 'trackedSeconds' | 'isCompleted' | 'createdAt'> & Partial<Pick<Task, 'earlierSeconds'>>

/** Finished work from the task bank as past tasks, so times are still known once a task was cleared. */
export const pastFromBank = (bank: readonly BankEntry[]): PastTask[] =>
  bank.filter((e) => e.minutes > 0).map((e) => ({ name: e.name, estimatedTime: e.minutes, trackedSeconds: 0, isCompleted: true, createdAt: e.lastDone }))

export function suggestEstimate(name: string, tasks: readonly PastTask[]): EstimateSuggestion | null {
  const lower = name.toLowerCase()
  const typical = TYPICAL.find((t) => t.words.test(lower))
  const steps = typical?.steps ?? []
  const pages = pagesIn(lower)
  const key = similarKey(name)
  if (key.length >= 3) {
    const alike = tasks.filter((t) => similarKey(t.name) === key)
    const timed = alike.filter((t) => t.isCompleted).map((t) => roundSeconds({ ...t, timerStartedAt: null })).filter((s) => s >= 180)
    if (timed.length > 0) return { minutes: rounded(median(timed) / 60), source: 'tracked', steps }
    const last = alike.filter((t) => t.estimatedTime > 0 && (t.estimatedTime !== OLD_DEFAULT || (!typical && pages === 0))).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]
    if (last) return { minutes: last.estimatedTime, source: 'yours', steps }
  }
  if (pages > 0) return { minutes: rounded(pages * MINUTES_PER_PAGE), source: 'typical', steps }
  return typical ? { minutes: typical.minutes, source: 'typical', steps } : null
}

export const SOURCE_LABEL: Record<EstimateSuggestion['source'], string> = {
  tracked: 'what it took you before',
  yours: 'like last time',
  typical: 'typical',
}
