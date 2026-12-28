/**
 * What to tell an AI so that its answer can be imported (`task-import.ts`).
 * Pure. A test imports the example below, so the text can't drift from what
 * the importer accepts.
 */
import { addDays } from './dates'
import { TASK_IMPORT_FORMAT, TASK_IMPORT_VERSION, MAX_IMPORT_TASKS } from './task-import'

/** Names of the user's own that the AI may use; more would only bloat the text. */
const MAX_NAMES = 30

/** A short list that shows every field in use. */
export function exampleTaskFile(today: string) {
  return {
    format: TASK_IMPORT_FORMAT,
    version: TASK_IMPORT_VERSION,
    source: 'Physics exam plan',
    sourceId: 'physics-exam',
    tasks: [
      {
        externalId: 'physics-exam:ch1',
        name: 'Physics: chapter 1, forces',
        description: 'Script pp. 1-20, then problem sheet 1',
        category: 'Physics',
        difficulty: 6,
        estimatedTime: 120,
        dueDate: addDays(today, 3),
        subtasks: [
          { name: 'Read pp. 1-20', estimatedTime: 45, difficulty: 4, dueDay: addDays(today, 2) },
          { name: 'Problem sheet 1' },
        ],
      },
      {
        externalId: 'physics-exam:cards',
        name: 'Go through the flashcards',
        category: 'Physics',
        difficulty: 2,
        estimatedTime: 15,
        dueDate: addDays(today, 1),
        repeatType: 'weekly',
        repeatDays: [1, 3, 5],
      },
    ],
  }
}

const quoted = (names: readonly string[]) => names.slice(0, MAX_NAMES).map((n) => JSON.stringify(n)).join(', ')

/** The instructions to paste into an AI chat, before the user's own material. */
export function aiInstructions({ today, categories, boards }: { today: string; categories: readonly string[]; boards: readonly string[] }): string {
  const own = [
    categories.length > 0 ? `- My categories: ${quoted(categories)}. Use these exact names where they fit.` : '',
    boards.length > 0 ? `- My boards: ${quoted(boards)}. Only use "board" with one of these names; otherwise leave it out.` : '- Leave "board" out.',
  ].filter(Boolean)
  return `Turn what I give you below into a task list for my task app, Hourwood. Today is ${today}.

If you don't know something important, such as a deadline or how much time I have per day, ask me first. Then answer with only the JSON, in one code block, in exactly this format:

${JSON.stringify(exampleTaskFile(today), null, 2)}

Rules for the list:
- "format" and "version" stay exactly as shown. "source" is a title for the list.
- "sourceId" is a short id for this list, without spaces or colons.
- Every task has its own "externalId": the sourceId, a colon, and a short key, such as "physics-exam:ch1". Never use one twice.
- If I ask for changes later, send the whole list again and keep the same sourceId and externalIds, so my app updates the tasks instead of adding them twice.
- At most ${MAX_IMPORT_TASKS} tasks.

Rules for each task:
- "name": short, and starts with what to do or the subject. Details go in "description".
- "difficulty": a whole number from 1 (trivial) to 10 (a major exam). Most tasks are 3 to 7.
- "estimatedTime": whole minutes of real work; 0 if you can't tell.
- "dueDate": "YYYY-MM-DD", or null for no date. No time of day.
- "subtasks": the steps of a longer task, in order; leave it out for short ones. "name" is required; "estimatedTime", "difficulty" and "dueDay" ("YYYY-MM-DD") are optional.
- "repeatType": only for repeating tasks: "daily", "weekly", "monthly" or "every_x_days". For weekly add "repeatDays" (0 = Sunday to 6 = Saturday); for every_x_days add "repeatInterval" (a number of days).
- "category": one short name per area or subject.
${own.join('\n')}
- Make a separate task for each piece of work I can finish in one sitting, up to about 3 hours. Spread them so no day is overloaded.
- Valid JSON only: straight double quotes, no comments, no commas after the last item.

Here is what I need to do:
`
}
