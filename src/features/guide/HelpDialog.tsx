import type { ReactNode } from 'react'
import { closeGuide, openAiImport, startTour } from '../../state/guide'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { buttonSmall } from '../../ui/styles'
import { TASK_SHORTCUTS } from '../tasks/use-task-shortcuts'

/** What can be typed after a name (domain/quick-parse). */
const TYPING: readonly [string, string][] = [
  ['today, tomorrow, friday, in 3 days, 24.12.', 'the day it is due'],
  ['45min, 2h, 1h30', 'how long it takes'],
  ['d1 to d10', 'how hard it is'],
  ['every day, every mon and wed, every 3 days', 'repeats (tasks only)'],
  ['#Physics', 'its category (tasks only)'],
  ['@uni', 'its board (tasks only)'],
  ['"Friday review"', 'quotes keep such words in the name'],
]

const WHERE: readonly [string, string][] = [
  ['Add steps to a task', '⋯ on its row, then Add a step. Or type them all at once by pasting a list.'],
  ['Split tasks by area', 'The + beside All makes a board. Drag a task onto a tab to move it.'],
  ['Set a task aside', '⋯, then Make inactive. It waits under Inactive, below your list.'],
  ['Repeat a task', 'Type "every sunday", or ⋯, then Edit details, then Repeat.'],
  ['See what repeats and when', 'Finished repeating tasks wait under Inactive with the day they return.'],
  ['Do something again', 'The box icon on the Tasks tab is the task bank: everything you have finished.'],
  ['Name a season', 'Tree, then Name this season. Past ones: open the tree in the Grove, or press the name in Stats.'],
  ['Undo or delete a finished task', 'Open Completed below your list. Delete also takes its fruit off the tree.'],
  ['Rename, move or delete a category', 'The sliders icon beside its name, in Category or on the Board by category.'],
  ['Change when the sun rises and sets', 'Press the sun or moon in the calendar, in Week or Day.'],
  ['See Apple Calendar events here', 'Calendar, then Import .ics. Import the file again after changes.'],
  ['Connect Google Tasks and Calendar', 'Settings, then Google.'],
]

function Part({ title, open = false, children }: { title: string; open?: boolean; children: ReactNode }) {
  return (
    <details open={open} className="rounded-xl border border-stone-700 px-3 py-2">
      <summary className="cursor-pointer font-medium text-stone-100">{title}</summary>
      <dl className="mt-2 space-y-2">{children}</dl>
    </details>
  )
}

export default function HelpDialog() {
  return (
    <ConfirmDialog title="Help" summary="Finishing, deleting and moving tasks can be undone from the message that appears." size="wide" cancelLabel="Close" confirmLabel="Show me around" onConfirm={startTour} onCancel={closeGuide}>
      <div className="space-y-2 text-sm text-stone-300">
        <Part title="What you can type after a name" open>
          {TYPING.map(([type, means]) => (
            <div key={type} className="sm:flex sm:gap-3">
              <dt className="text-stone-100 sm:w-1/2">{type}</dt>
              <dd className="text-stone-400">{means}</dd>
            </div>
          ))}
        </Part>
        <Part title="Where do I…">
          {WHERE.map(([what, how]) => (
            <div key={what}>
              <dt className="text-stone-100">{what}</dt>
              <dd className="text-stone-400">{how}</dd>
            </div>
          ))}
        </Part>
        <details className="rounded-xl border border-stone-700 px-3 py-2">
          <summary className="cursor-pointer font-medium text-stone-100">Let an AI make the tasks</summary>
          <div className="mt-2 space-y-2 text-stone-400">
            <p>An AI chat can turn a syllabus or an exam plan into tasks with days, times, difficulty and steps. Hourwood gives you the instructions for it and takes its answer back.</p>
            <button type="button" onClick={openAiImport} className={buttonSmall}>
              Import with an AI
            </button>
          </div>
        </details>
        <Part title="Keyboard shortcuts on the Tasks tab">
          {TASK_SHORTCUTS.map((s) => (
            <div key={s.keys} className="flex gap-3">
              <dt className="w-16 shrink-0">
                <kbd className="px-1.5 py-0.5 rounded bg-stone-800 border border-stone-600 text-stone-200">{s.keys}</kbd>
              </dt>
              <dd>{s.does}</dd>
            </div>
          ))}
        </Part>
      </div>
    </ConfirmDialog>
  )
}
