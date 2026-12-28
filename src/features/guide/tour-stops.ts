import type { AppEvents } from '../../platform/events'

export interface TourStop {
  tab: AppEvents['show-tab']['tab']
  /** `data-tour` of what it points at; without one on screen the text stands alone. */
  target: string
  title: string
  text: string
  /** The whole screen is the point: nothing is dimmed. */
  open?: boolean
  /** Things to type, shown as examples. */
  examples?: readonly string[]
}

export const TOUR: readonly TourStop[] = [
  {
    tab: 'tasks',
    target: 'add',
    title: 'Add a task by typing',
    text: 'Write the day, the time it takes and how hard it is (d1 to d10) after the name, then press Enter. Tasks you have done before are offered while you type.',
    examples: ['Essay friday 2h d6', 'Clean room every sunday 45min', 'Read chapter 3 #Physics'],
  },
  {
    tab: 'tasks',
    target: 'task',
    title: 'Tick it off, or open its ⋯ menu',
    text: 'The circle finishes a task and grows a fruit on your tree. The ⋯ menu has the rest: add a step, focus on it, repeat it every week, make it inactive or edit it. Click a name to rename it.',
  },
  {
    tab: 'tasks',
    target: 'task',
    title: 'Split long tasks into steps',
    text: 'Choose "Add a step" in the ⋯ menu. Steps take a day, a time and a difficulty too, and each one you tick already grows the tree by its share.',
    examples: ['First draft friday 2h d6'],
  },
  {
    tab: 'tasks',
    target: 'views',
    title: 'Five ways to look at your tasks',
    text: 'Manual is your own order. Due date and Category sort for you. Board has columns to drag tasks between, and Calendar shows what is due when.',
  },
  {
    tab: 'tasks',
    target: 'boards',
    title: 'Boards keep areas apart',
    text: 'Make one for Uni and one for hobbies with +. An open board shows only its own tasks, and new tasks go there. All shows everything.',
  },
  {
    tab: 'tasks',
    target: 'bank',
    title: 'The task bank remembers',
    text: 'Everything you have finished waits in this box, with its time and steps, ready to add again.',
  },
  {
    tab: 'focus',
    target: 'focus',
    title: 'Focus on one task',
    text: 'Search or pick a task, choose a time and start. A bud grows on your tree while you work. Leaving the window is fine.',
  },
  {
    tab: 'tree',
    open: true,
    target: 'tree',
    title: 'Watch it grow',
    text: 'Harder and longer tasks grow the tree more, from a seed to a World Tree at 100 points. Then you start a new season with a new seed, and this tree moves to your Grove. Give each season a name, like "Winter exams".',
  },
  {
    tab: 'settings',
    target: 'data',
    title: 'Bring in a whole plan',
    text: 'An AI chat can turn a syllabus or an exam plan into tasks. Under Data, "Import with an AI" gives you the instructions to copy and a place to paste its answer. Tasks go to the board their category belongs to.',
  },
  {
    tab: 'settings',
    target: 'data',
    title: 'Keep your tree safe',
    text: 'Everything is saved in this browser only. Download a backup under Data now and then; you can restore it here or on another computer.',
  },
  {
    tab: 'tasks',
    target: 'help',
    title: 'Help is always here',
    text: 'It lists what you can type, where to find things and the keyboard shortcuts. You can take this tour again from there.',
  },
]
