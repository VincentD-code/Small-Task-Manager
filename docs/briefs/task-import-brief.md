# Brief for Claude Code: import an external study plan into Task Tree

Hand this file to Claude Code together with `study-plan-tasks.json`. Put the
JSON in the repo at `docs/examples/study-plan-tasks.json` (it doubles as the
test fixture and the format example).

## Goal

Let the user load a list of tasks from a JSON file **into their existing
tasks**, without touching the tree, fruits, achievements or anything else.
The first file to import is a 107-task exam study plan (5 exams,
22 Jan – 5 Feb 2027). The same file will be re-exported later with changes,
so a second import must **update** what it imported before, not duplicate it.

Today the only import is **Restore**, which replaces every store. That is the
wrong tool here: it would wipe the tree. This is a new, separate, merge-only
feature.

## The file format: `task-tree-tasks` v1

```ts
interface TaskImportFile {
  format: 'task-tree-tasks'
  version: 1
  source: string            // human label, e.g. "Exam prep WiSe 26/27 study plan"
  sourceId: string          // stable id of the plan, e.g. "exam-prep-wise2627"
  exportedAt: string        // ISO datetime
  timeZone?: string         // IANA zone the dates were planned in (info only)
  tasks: TaskImportItem[]
}

interface TaskImportItem {
  externalId: string        // stable, unique within the file: "<sourceId>:<key>"
  name: string
  description: string
  category: string          // here the course code: NV | GEE | TM3 | QMM | GSM
  difficulty: number        // 1–10 (sessions: 5–8 by length, exams: 10)
  estimatedTime: number     // minutes
  dueDate: string | null    // LOCAL calendar date "YYYY-MM-DD", not an ISO instant
  reminder: string | null
  repeatType: 'none' | 'daily' | 'weekly' | 'monthly' | 'every_x_days'
  repeatInterval: number
  subtasks: { name: string; isCompleted: boolean }[]
  isCompleted: boolean      // informational in v1, see "Completion" below
}
```

Each item is the existing `addTask` input shape (what `fieldsToCreateInput`
returns), plus `externalId` and `isCompleted`. The only conversion needed is
`dueDate`. It is a local date, so convert it exactly the way the New Task
form does (`new Date(`${d}T00:00:00`).toISOString()`, see `parseDueDate` in
`src/lib/task-fields.ts`). Export or share that helper; don't copy it. This way
"Due today" matches the app's local-day logic in `task-dates.ts`.

## What to build

Follow `CLAUDE.md`: pure logic in `src/lib/`, small commits, all four CI
checks green, a session log in `docs/sessions/task-import-session.md`.

### 1. Persisted field `externalId` (schema v5 → v6)

- Add `externalId: string | null` to `Task`. It is set only by the importer:
  `addTask`'s input type allows it, and `updateTask` must not change it (strip
  it like `order`).
- Bump `STORE_SCHEMA_VERSION` to 6. It is shared, so bump it for all stores at
  once, as `persist.ts` says.
- `migrate` + `sanitizeTask`: a missing or non-string value becomes `null`.
  Old v5 saves and old backups must still load. Add a test with a v5 payload.
- Backups: `importBackup` already refuses newer schemas. Check that a v5
  backup restores into the v6 app.

### 2. Pure parser and merge plan: `src/lib/task-import.ts`

- `parseTaskImport(text: string): ParsedImport | ImportError` validates the
  file:
  - `format` and `version` are correct;
  - the size cap is the same as backups (20 MB);
  - `tasks` is an array of at most 1000 items;
  - every `externalId` is a non-empty string and unique in the file.
- Bad items are repaired or skipped with a named reason, never thrown on.
  Repair rules:
  - Clamp `difficulty`, `estimatedTime` and `repeatInterval` the same way
    `sanitizeTask` does.
  - An empty name becomes "Untitled".
  - An invalid `dueDate` becomes `null`.
  - Drop empty subtasks.
- `planTaskImport(existing: Task[], parsed): ImportPlan` returns
  `{ toAdd, toUpdate, unchangedCompleted, skipped }` without side effects.
  Match on `externalId`:
  - **Not present** → add, in file order. The file is sorted by date, so
    manual order comes out chronological.
  - **Present and active** → update the plan-owned fields: name, description,
    category, difficulty, estimatedTime, dueDate, reminder, repeat and
    subtasks. Merge subtasks by name, and keep the user's ticks on subtasks
    whose name still exists. Do not change `order` or completion.
  - **Present and completed** → leave untouched (count it).
  - **Tasks of the same `sourceId` that are missing from the file** → never
    delete them. Report the count, so the user can clear them by hand.
- Tests in `task-import.test.ts` must cover:
  - the real fixture: 107 items, 5 of them exams;
  - a re-import of the same file, which makes 0 adds and 0 visible changes;
  - a changed item that is updated in place and keeps its order and subtask
    ticks;
  - a completed item that stays untouched;
  - a duplicate `externalId` in the file, which is rejected;
  - a wrong `format`/`version`, which is rejected;
  - a local `dueDate` conversion that is timezone-safe: compare against
    local midnight, as the `isoLocalMidnight` helper in `task-dates.test.ts`
    does, rather than a hard-coded UTC string.

### 3. Store action

`importTasks(plan)` in `taskStore`. It applies the plan in one `set()`, so
there is one persist write. It reuses the `addTask`/`updateTask` sanitizing
rules and never writes completion fields. It touches no other store.

### 4. UI

- Add an **Import tasks** button in the header next to Backup/Restore, with
  its own hidden file input and the `aria-label` "Import tasks from JSON".
- Before writing anything, show a confirm step with the plan's counts, e.g.
  "Add 107 · Update 0 · Skip 0 — from Exam prep WiSe 26/27 study plan".
  Show Cancel / Import. Keep it a11y-correct like the Reset dialog.
- After the import, show a status line (e.g. "Imported 107 tasks."), as
  Backup does. Do not reload the page.
- Errors use the existing `role="alert"` line.

### 5. Docs

- `docs/product/tasks.md`: a new "Import (Phase 5)" section with the format and
  merge rules.
- `docs/product/roadmap.md`: add a checked item.
- `CLAUDE.md`: an architecture-table row, and a decisions-log entry: "import
  is merge-only, keyed by externalId; Restore stays whole-store".

## Completion

`isCompleted` in the file is **not applied** in v1. Completing a task roots a
fruit and changes streaks, so it must only happen through `toggleTask` from
real use. All items in the current file are `false` anyway. If an item says
`true` and is new, import it as active and count it in the summary as
"marked done in source".

## Acceptance check (manual, `npm run dev`)

1. Add 2–3 tasks of your own, complete one, and note the tree stage.
2. Import `docs/examples/study-plan-tasks.json`. The confirm step shows
   Add 107. After it, the list has 107 more tasks. Your own tasks, the fruits
   and the tree stage are unchanged.
3. Switch Sort to *Due date*. The sessions group under Today/Upcoming, and
   each shows its course (category), its estimate and its subtasks.
4. Import the same file again. It shows Add 0 / Update 0, and nothing changes.
5. Edit one name in the JSON and re-import. Only that task changes, and its
   position and subtask ticks are kept.
6. Back up, then restore that backup. Everything comes back, including
   `externalId`s.
7. `npm run lint && npm run typecheck && npm test && npm run build` are all
   green.

## Out of scope (for now)

- Syncing completion back to the spreadsheet: the app is local-first and has
  no backend. The app becomes the place to tick sessions off. The
  spreadsheet can be re-exported to this format when the plan changes, for
  example when the QMM placeholder sessions are filled in.
- Deleting tasks that disappeared from a re-export (counted, never removed).
- CSV import.
