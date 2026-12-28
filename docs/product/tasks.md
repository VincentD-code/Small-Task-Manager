# Tasks

Single source for task fields, repeats, reminders, streaks, ordering and
import. What a completion does to the tree is in
[task-tree.md](task-tree.md).

## Task Structure

Each task contains:

### Basic
- Name
- Description
- Category
- Difficulty (1-10, rainbow spectrum — the fruit your tree grows)
- Estimated Time

### Scheduling
- Due Date (shown as a chip; overdue in red; "View: Due date" orders
  soonest-first, undated last)
- Reminder: a date and time. While the app is open (any tab), a due
  reminder shows an alert banner. Stale (>24 h) reminders never fire, and
  each fires once per session (a repeating task's moved reminder counts as
  a new one, so it fires on every occurrence). If you allowed notifications (**Settings →
  Notifications**, an explicit button; never asked on load), a reminder
  that falls due while the app is minimised or in a background tab also
  shows as a system notification. Clicking it focuses the app (the service
  worker's `notificationclick`). `task-tree-notify = off` turns them off.
  Nothing fires while the app is closed: browsers give web apps no
  dependable way to schedule a notification (Notification Triggers never
  shipped; periodic sync runs about twice a day at best), and the Settings
  text says so (`platform/notify.ts`).
- (Legacy `deadline` field is deprecated in favor of due date and migrated automatically)

### Repeat Options
- None
- Daily
- Weekly
- Monthly
- Every X Days

Each repeat cycle that gets completed roots a **new fruit** on the tree.

**When it comes back** (`src/domain/recurrence.ts`): the schedule is anchored
on the due date (else the reminder's day, else the day it was completed).
A completed repeating task becomes active again on its **next occurrence
after the day it was completed**, and its due date and reminder move to
that day (the reminder keeps its time of day):

- Daily, due 20 Dec, completed 23 Dec → back on 24 Dec, due 24 Dec.
- Weekly on chosen days (`repeatDays`, schema v24), Mon/Wed/Fri: Monday's done on
  Tuesday → back Wednesday; Friday's done early on Thursday → back Monday.
  Choosing days gives the task a due date, the first of them from today.
- Weekly without days, date or reminder: once a week on any day. It is fresh when
  Sunday ends (Monday, 00:00). An unfinished one keeps its ticked steps.
- Weekly, due Mon 21 Dec, completed Wed 23 Dec → back Mon 28 Dec.
- Weekly, due Mon 28 Dec, completed early on 23 Dec → back Mon 4 Jan.
- Monthly keeps the day of month, clamped in short months and back again
  afterwards (31 Jan → 28 Feb → 31 Mar). Editing the date starts from the
  new day (`monthDay`, schema v15).
- Every X days steps by X (0 counts as 1).

All days are **local** calendar days. The app checks on load, at local
midnight, when the window regains focus, and every minute.

While it waits it is listed under **Inactive** with its return day; *Start now*
begins the next round early. Clear completed never removes it.

### Active and inactive

- **Make inactive** (⋯) sets an open task aside (`Task.paused`, schema v23): no
  list, plan, calendar, reminder or focus shows it. *Make active* brings it back
  with its ticks; a repeating one moves to its next day instead of being overdue.
- **Do it again** on a finished one-off task starts it over: steps unticked, old
  dates and tracked time gone, its fruit stays (`newRound`).
- `isActive` in `src/domain/task-dates.ts` is the one test for "to do now".

### Deleting a finished task

**Delete** on a finished one-off task (Completed list, Harvest) also takes back its
fruits of this season and their growth (`deleteWithGrowth`), so the tree gets
smaller. Clear completed and deleting an open or repeating task keep the
fruits. Unlocked species, backgrounds and achievements stay.

### Steps

A task's steps (`subtasks` in the data) may each have a day, a time and a
difficulty of their own (schema v26, `src/domain/steps.ts`); without them they
follow the task.

- **Adding:** *Add a step* in the ⋯ menu types them right on the row; the editor
  has the same field. "First draft friday 2h d6" is read like quick add; a
  pasted list becomes a step per line. Tags, boards and repeats stay in the
  name: a step can't have them.
- **Growth:** harder and longer steps give a larger share of the task's points.
- **Time:** the task's estimate is at least the sum of its steps.
- **Day:** an open step that is due before its task brings the task forward in
  Due date, Focus and filters, counts in the plan on its own day, moves with
  *Move all to today*, and is in the calendar, the .ics file and Google Calendar.
- Repeating: dated steps move as many days as the task. *Do it again* drops dates.

In the editor a step can be renamed, ticked, moved or removed; clearing a name
removes it on Save, and one typed but not added yet is saved too.

---

## Adding and editing

- **Quick-add row** (always visible): type a name, pick a difficulty dot,
  hit Enter. The row clears and keeps focus so Enter chains into the next
  task. Defaults: no estimate, no due date/reminder, no repeat.
- **Inline rename**: click a task title to edit it in place. Enter/blur
  saves, Escape cancels; empty names are ignored. Typed details are read
  ("Essay friday 2h"), unless such words were already part of the name.
- **Row expander (▾)**: opens the full detail editor (name, description,
  category, difficulty, estimate, due date, reminder, repeat, subtasks)
  built from the same shared `TaskFields` block as the New Task form, so
  both paths stay in sync. Save/Cancel close the editor.
- **⋯ menu** (always visible, keyboard + touch friendly): Edit details,
  Delete. Replaces the old hover-only ✕.
- **Undo** (toast button): completing, deleting and Clear completed all
  offer Undo. Undo of a completion restores the task exactly (streak, due
  date, reminder) and removes that one fruit; the branches stay.
- **+ New Task form** stays as the power path for fully-detailed creation.
  It opens with whatever was typed in quick add.
  Since Phase 4 it opens slim: Name + difficulty + due date up front,
  everything else behind "More options" (values survive collapsing).

No schema change in this phase; edits flow through `updateTask`, which
still blocks forged completion state.

---

## Manual order

- Each task carries an `order` number (0-based, dense among active tasks).
  Legacy payloads without it fall back to their creation index, so no
  persist bump was needed and old lists keep insertion order.
- **Sort toggle** (persisted UI pref, defaults to Manual):
  - *Manual* — your order; drag the ⠿ grip or use the ⋯ menu's
    Move up/down (grip also answers ↑/↓ keys). Completed tasks are
    untouched by reordering and live in their own section.
  - *Due date* — soonest-first overlay; dated first, undated by creation.
    Reorder affordances hide in this mode.
- `moveTask(id, toIndex)` is the only writer of `order` (clamped,
  active-only, no-op for unknown/completed ids); `updateTask` strips
  `order` just like completion state. New tasks append at the end
  (max + 1, so deletes never collide).

---

## Grouping and completed

- **Due-date view groups** the sorted list into Overdue / Today / Upcoming /
  No date sections (stable partition — DOM order always matches the sort).
  Each section has a heading with a count and either rows or a one-line
  empty state ("Nothing overdue — nice."). Manual mode stays a flat list;
  your custom order is never regrouped.
- Day buckets use **local calendar days** (`dateGroup` helper); invalid or
  missing due dates land in No date.
- **Completed section** is a real list (`ul`/`li`, like the active lists)
  with un-complete buttons and a **Clear completed** button. Clearing
  removes the tasks but keeps every fruit — the garden remembers, and
  growth is monotonic so the tree never shrinks.

---

## First run and empty states

A first run (no tasks, no fruits) shows a three-step welcome (add a task
and pick its colour, tick it off, watch it grow) until **Got it**
(`task-tree-welcome`), with **Show me around** for the tour. Later, an empty list says what to do next ("All
done…" once everything is finished), and the Tree tab explains that a
seed is planted until the first fruit roots.

## Today's focus

Pick up to three tasks for today from a row's ⋯ menu (**Add to today's
focus**); they get a ☀ and a **Today's focus** strip shows them. A pick is
done once it roots a fruit today (repeating tasks included). Finishing all
of them brings birds to the tree for the rest of the day: a visual bonus,
never points. The focus lasts one local day (`task-tree-focus`, a pref,
not in backups); rules in `domain/focus.ts`.

## Task bank

`src/domain/task-bank.ts`. Finishing a task saves its name, notes, category,
difficulty, time and step names (`bank` in the task store, schema v25), once per
name, the latest details winning. Work finished before v25 comes from its
fruits, with name, difficulty and time only.

- **The box icon** opens the bank: search, *Add* (to the open board, else the board
  it was on; no dates or repeat), *Remove* (hidden until it is done again).
- **Quick add** offers matching finished tasks not already on the list (arrows and
  Enter, or a click). Details typed in the text win over the bank's.
- Taking back the only completion of a task takes it out of the bank.

## Focus mode

The **Focus tab**, **Focus for …** in a row's ⋯ menu, or **F** on the focused
row starts one timed session on a task. (Not the same as *today's focus*
above.)

- **How long:** the time the task still needs, its estimate minus the
  tracked time. Without an estimate, or once it is used up, the usual length
  (15, 25, 45 or 60 minutes: Settings → Focus, `task-tree-focus-minutes`).
  Of a repeating task only this round's time counts (`roundSeconds`). A session is 4 hours at most.
- **Focus tab** (`features/focus/FocusPanel.tsx`): pick a task (today's focus
  first, then due ones; search and board buttons narrow the list, beginning with
  the open board) or type a new one with quick-add details, and choose
  1 to 240 minutes. **Set task estimate to …** writes tracked time plus this
  session back to the task. While a session runs the tab shows a large clock
  in place of the bar.

- A bar under the tabs shows the task and the time left on every other
  screen, with **Pause**, **Task done** and **Stop**.
- The session runs on the task's own timer, so pausing either pauses both,
  starting another task's timer pauses it, and the time lands in the
  tracked total. If the computer sleeps past the end, only the session's
  length is counted.
- A **bud** swells on the tree meanwhile. Completing the task, during or
  after the session, turns it into the task's fruit in the same place.
- At the end: a toast with **Task done**, a soft bell (if sound is on), and a
  system notification if allowed and the app is hidden. The bar then offers
  **Another …** (as long as the last, or less if the task needs less; the
  bud stays ripe) or **Later** (the bud goes; the
  time stays).
- Gentle on purpose: leaving the window changes nothing, and stopping early
  costs nothing. No extra points either.

### Study with

**Study with…** (in the focus bar, or a row's ⋯ menu) keeps links to what
you study with. During a session they are buttons in the bar.

- A list belongs to one task or to **all tasks of its category**; the bar
  shows both, the task's own first. Up to 12 links per list.
- Web pages open in a new tab. A Windows file or folder path opens in VS
  Code. **Quiz me (Claude)** opens a new chat in the Claude desktop app with
  the prompt typed in; you send it. `{task}` in any address becomes the
  task's name.
- Only `https:`, `http:`, `vscode://file/` and `claude://claude.ai/` are
  accepted, also when a save or backup is loaded. Import files don't carry
  links. Links are in Backups.

Code: `domain/study-links.ts`, `features/tasks/StudyLinksDialog.tsx`.

One session at a time, stored as a pref (`task-tree-focus-session`, not in
backups). Code: `domain/focus-session.ts`, `state/focus-session.ts`,
`app/FocusSessionBar.tsx`; the bud is `pixelBud` in `engine/pixel/fruits.ts`.

## Plan strip

Above the list (when anything is due within 7 days): **Today** (overdue +
due today) and **Next 7 days**, each with a task count and the sum of
estimates ("3 h 30 min planned", "+2 without estimate"). When tasks are
overdue it offers **Move all to today / to tomorrow**: due dates move to
that day and reminders by the same number of days (same time of day);
the toast offers Undo. Code: `src/domain/plan.ts`.

## Search, filters and categories

- **Search** (`/` focuses it): every word must appear in the name,
  description, category or a subtask.
- **Filters**: category (or "No category"), difficulty band (Easy 1–3,
  Medium 4–6, Hard 7–10) and due (overdue, today, this week, no date).
  "N of M shown" and **Clear filters** appear while one is on. Manual
  reordering pauses while filtering, because moves use the whole list.
- **Categories** are the tasks' category text, listed once whatever the
  case ("GEE" = "gee"), each with a stable colour from its name
  (`src/domain/categories.ts`). The category field suggests the ones in use.
- **Category view** (View: Category): one section per category, most
  active first, then No category; your manual order inside each.

## Board

The board tabs also stand above the Manual, Due date and Category lists: an open
board limits the list, Inactive, Completed and its Clear, and takes new tasks.
All views share the open board. The calendar, plan and today's focus show all.

**View: Board** is a kanban board (`src/domain/board.ts`). The user can make up
to 30 boards (`boards` in the task store, `Task.boardId`, schema v19); **All**
shows every task. A task is on one board or none, deleting a board keeps its
tasks, and all boards grow the same tree. Imported tasks start on no board. **By progress:**
Seeds (to do), Growing (doing; `Task.doing`, schema v18) and Harvest (finished,
newest first). Dropping a card on Harvest completes it and roots its
fruit; dragging it out un-completes it. **By category:** one column per
category, and moving a card changes its category. Categories can be made,
renamed (an existing name joins the two), moved and deleted there
(`CategoryDialog`); `categories` in the task store (schema v20) keeps their
order and the empty ones. A board shows the categories of its own tasks, the
ones no task uses, and those just added on it. Every column but Harvest can
take a new task directly.

A category's column is dragged by its heading: beside another one, or above or
below it, so columns can be stacks (`under` on the entry, schema v22). Dropped
on a board's tab it moves there with its tasks, finished ones too
(`moveCategoryToBoard`, undoable): from one board only that board's tasks, from
All every task it has. An entry's `boardId` is the board it was made on or moved
to, where it shows even while empty. The places are shared by all boards. The
category's settings offer the same moves as buttons. The board takes the
window's whole width (up to 140rem), over the tree. The ⋯ menu has the same
moves for the keyboard. Filters apply to unfinished cards.

## Suggested times

`src/domain/estimates.ts` suggests minutes for a new task's name, in Quick add
(shown, and dropped with ×) and in the full form (until the field is changed
by hand). In order: the median tracked time of finished tasks with the same
name (numbers ignored, so "GEE ch. 3" learns from "GEE ch. 2"), the newest
estimate of such a task (cleared ones from the task bank), pages (5 min each), then a table of typical times.
Washing and drying follow manufacturers' programme tables; the rest are rules
of thumb. No match, no time.

## Calendar

**View: Calendar** has three ranges. **Month** is a grid (Monday first) with
each active task on its due day (up to five lines, then "+N more"; past days
with tasks tinted red); clicking a day opens it. **Week** and **Day**
draw 24 hours (`TimeGrid`, layout in `domain/time-grid.ts`): timed Google
events in the hours, overlaps side by side; tasks and all-day events above,
without a limit. Passed time is shaded and
events that are over fade (`isPast`); overdue tasks never do. Clicking an
event shows its details (`EventDetails`). The arrows step by the chosen range. Filters apply. **Download .ics**
saves every active dated task as all-day events for Google Calendar,
Outlook or Apple Calendar: repeats become RRULEs and a reminder becomes an
alarm. It is a snapshot, so download again after changes. Code:
`src/domain/calendar.ts`.

**Import .ics** shows events from a calendar file (Apple Calendar on a Mac:
File, Export; also Outlook and others). Read-only, in all three ranges, with
name and colour from the file. A file with the same calendar name replaces the old one; import, replace and
remove offer Undo. Repeats, changed or cancelled rounds and time zones are
followed; Hourwood's own exports are left out, and events never become tasks.
Limits: 20 MB, 20,000 events a file, 20 calendars. Not in Backup files: import
the file again instead. Code: `domain/ics.ts` (uses ical.js, loaded only when
needed), `state/ics-calendars.ts`, `features/tasks/IcsDialog.tsx`.

## Timer

Each row has a ▶ timer button. One timer runs at a time (starting
another stops the first); completing the task stops it too. The chip then
shows tracked time against the estimate ("25 min of 2 h"), amber once
over. A run counts at most 24 h. Tracked time survives reloads
(`trackedSeconds`, `timerStartedAt`, schema v9) and only the timer writes it.

## Quick add details

One entry (`features/tasks/use-task-entry.ts`) serves Quick add, the board's
*+ Add a task* and *New task* in Focus: details, task bank, suggested time and
steps, pasted lists (not in Focus). Renames, the full form and steps read the same details
(`src/domain/typed-details.ts`). A new task on no board joins the board its
category belongs to.

Quick add understands details in the text, shown as chips before you
press Enter: `d1`–`d10` (wins over the dots), estimates (`45min`, `2h`,
`1.5h`, `1h30`), due days (`today`, `tomorrow`, `friday`, `in 3 days`,
`24.12.`, `2026-12-24`), repeats (`every day/week/month`, `every 3 days`,
`every friday`, `every mon, wed and fri`, `every weekday`) and `#Category`. Words that are also ordinary words (`fri`,
`sun`, `45m`, `daily`, `weekly`, `monthly`) count only among the details at
the **end**, so "Read Sun Tzu" and "Read the daily news" stay whole. A first word that is already a category
also sets it ("GEE ch. 3" → GEE). Words in "double quotes" stay as typed.
Code: `src/domain/quick-parse.ts`.

## Help and tour

The **?** in the header (every tab; a dot until first used) opens Help: what
can be typed after a name, where to find things, and the shortcuts. **Show me
around** there, or on the welcome card, starts a tour of eleven stops
(`features/guide/tour-stops.ts`): it opens each tab, lights up the real thing
(`data-tour="…"`) and changes nothing. Arrow keys step, Escape ends it. When a
feature moves or is renamed, update its stop and `HelpDialog.tsx`.

## Keyboard shortcuts

On the Tasks tab, when not typing in a field and no dialog is open:
**N** new task (focus quick add), **/** search, **J/K** next/previous
task, **X** complete the focused task (focus stays in place), **F** start a focus
session on it, **?** Help. Code:
`src/features/tasks/use-task-shortcuts.ts`.

## Slim form

- The **New Task form** opens slim: Name + difficulty + due date up front,
  everything else (category, description, estimate, reminder, repeat,
  subtasks) behind a **"More options"** disclosure (`aria-expanded`,
  collapses to "Fewer options"). Hidden values are kept and still submit.
- The **row editor stays full** — its chevron is already the disclosure,
  so no second gate. Both share the same `TaskFields` blocks, so labels,
  ids, and parsing never drift between create and edit.

---

## Import

**Import tasks** (Settings → Data) merges tasks from a JSON file into the list. It is
merge-only and keyed by `externalId`. **Restore** is unrelated: it replaces
every store, the tree included. Code: `src/domain/task-import.ts` (pure parse +
plan), `importTasks` in `taskStore`, and the `ImportTasks` component.
Example file and test fixture: `docs/examples/study-plan-tasks.json`.

**Import with an AI** (Settings → Data, Help) is for lists written by an AI chat:
it gives instructions to copy (format, rules, today's date, the user's
category and board names), then takes the answer as pasted text or a file and
goes through the same confirm step (`ImportConfirm`). Words and code fences around the JSON are
ignored. The instructions are in `src/domain/ai-import.ts`; when the format changes,
change them too (a test imports their example). Nothing is sent anywhere by the app.

### Format: `task-tree-tasks` v1

```ts
{
  format: 'task-tree-tasks', version: 1,
  source: string,        // label shown in the confirm step
  sourceId: string,      // stable id of the plan
  exportedAt: string,    // ISO datetime (info)
  timeZone?: string,     // IANA zone it was planned in (info)
  tasks: Array<{
    externalId: string,  // "<sourceId>:<key>", unique in the file
    name, description, category: string,
    board?: string,      // a board's name; the user's choice wins
    difficulty: number,  // 1–10
    estimatedTime: number, // minutes
    dueDate: string | null,  // LOCAL date "YYYY-MM-DD"
    reminder: string | null, // ISO datetime
    repeatType: 'none' | 'daily' | 'weekly' | 'monthly' | 'every_x_days',
    repeatInterval: number,
    repeatDays?: number[], // weekly only, 0 = Sunday … 6
    subtasks: { name: string, isCompleted: boolean, difficulty?: number, estimatedTime?: number, dueDay?: "YYYY-MM-DD" }[],
    isCompleted: boolean, // informational in v1
  }>
}
```

### Export

**Export tasks** (Settings → Data) downloads one file per source in this same
format, in manual order, with `isCompleted`, `completedAt` and ticked
steps, and the board's name. Imported tasks keep their `externalId`, so the plan's own tool
can match them and importing the file back here changes nothing. Tasks
made in the app export as source `local` (ids `local:<task id>`); that
file is for other tools, since importing it back here would add copies.
Code: `src/domain/task-export.ts`.

### Validation

- **The whole file is refused** for: invalid JSON, a wrong `format` or
  `version`, no `sourceId`, no `tasks` array, more than 1000 tasks, a file
  over 20 MB, or a **duplicate `externalId`**.
- **An item is skipped, with a named reason,** for: not an object, no
  `externalId`, or an `externalId` without the `<sourceId>:` prefix.
- **A field is repaired** the way `sanitizeTask` does it:
  - difficulty, estimate and repeat interval are clamped;
  - an empty name becomes "Untitled";
  - an invalid `dueDate` (including impossible dates like 02-30) or an
    invalid reminder becomes `null`;
  - empty subtasks are dropped.
- `dueDate` becomes local midnight through `parseDueDate`, the same
  conversion the New Task form uses.

### Merge rules

- **New `externalId`:** added as an active task at the end of manual order,
  in file order. The example file is date-sorted, so Manual sort comes out
  chronological.
- **Matches an active task:** only the plan-owned fields that differ are
  updated: name, description, category, difficulty, estimate, due date,
  reminder, repeat and subtasks. Due dates are compared by local day.
  Subtasks merge by name: a name that still exists keeps its id and your
  tick, and names the file dropped are removed. **Order and completion
  never change.**
- **Boards are filled, never changed.** A new task, or an active one on no
  board, goes to the board the file names (`board`), else the board its category belongs
  to, else none. A task already on a board stays there. The confirm step says
  how many are placed and which board names it doesn't know.
- **Matches a completed task:** left untouched, and counted.
- **An active task of this source that the file no longer lists:** kept and
  counted. Delete it by hand if you want it gone.
- **Completion is never imported.** A new item with `isCompleted: true`
  is added as active, and the confirm step counts it as "marked done in
  source". Fruits and streaks only come from really ticking tasks off.
- The confirm step shows `Add n · Update n · Skip n — from <source>`. The
  import is one store write, needs no reload, and never touches the tree,
  fruits or achievements.
- Re-importing the same file adds nothing and changes nothing.

## Google Tasks

**Sync Google** (Tasks tab and Settings, once a client ID is set; steps in
[../google-tasks-setup.md](../google-tasks-setup.md)) runs only when pressed.

- **Coming in:** open tasks of every list, with the list as category, the
  notes as description, difficulty 5 and no time. Subtasks become steps, with their day.
  Later only what changed in Google (name, notes, due day, new subtasks) is
  taken, so edits made here stay. The first import asks first; at most 1000
  new tasks per sync.
- **Going out:** only ticking off (with its subtasks) and un-ticking. It is
  sent at once while signed in (about an hour), otherwise by the next sync;
  the button shows how many wait. A repeating task that comes back is not
  sent as un-ticked.
- **Ticked off in Google:** the sync asks, then completes them here with a
  fruit. Opened again in Google: active again here, the fruit stays.
- **Deleted** on one side: stays on the other, and doesn't come back.
- Not synced: tasks made here, edits made here, subtask ticks, and due times
  and repeats (Google's API doesn't give them).

### Google Calendar

Off until turned on in Settings → Google.

- **Going out:** every active task with a due date is an all-day event
  (marked "free", repeats as RRULEs) in a calendar of its own called
  Hourwood. Changes are sent a few seconds later while signed in, otherwise
  by the next sync. A finished, deleted or undated task loses its event.
  Edits made to those events in Google are not read back.
- **Coming in:** events of the calendars ticked in Google Calendar show in
  View: Calendar, read-only, with their colour, location, notes and links
  (notes as plain text, links only when they are https). They are kept in memory, never saved.
- Turning it off or disconnecting leaves the Hourwood calendar in Google;
  delete it there if you don't want it.

Code: `domain/google-calendar.ts` (rules), `platform/google-calendar.ts`
(API), `state/google-calendar.ts`.

### Google Tasks code

Tasks keep `externalId` `google:<list>/<task>`. Code: `domain/google-tasks.ts`
(rules), `platform/google.ts` (sign-in, API), `state/google-sync.ts`.

---

## Task Difficulty (Rainbow Spectrum)

The player chooses a difficulty from 1-10, shown as rainbow swatches in
the task form. Difficulty sets the fruit's hue, size, and shape
(red → magenta, dot → leaf → diamond → star, small → large, D9-10 glow),
so harder tasks visibly diversify the tree — and its growth weight
(1–10 pts, linear): a D5 grows as much as five D1s.

| Difficulty | Name | Example |
|---|---|---|
| 1 | Ember | Drink Water |
| 2 | Amber | Make Bed |
| 3 | Gold | Brush Teeth |
| 4 | Leaf | Laundry |
| 5 | Jade | 30 min Study |
| 6 | Stream | Workout |
| 7 | Ocean | 2 hour Study |
| 8 | Dusk | Deep Cleaning |
| 9 | Violet | Write Research Paper |
| 10 | Radiant | Major Personal Goal |

---

## Streak System

Each task tracks a completion streak in **local** calendar days. Completing
on a new day extends it if the gap since the last streak day is at most one
repeat step (1 day for daily and one-off tasks, 7 for weekly, X for every-X-
days, 31 for monthly); a longer gap restarts it at 1. Completing again the
same day or un-completing never inflates it. Streaks carry no currencies or
grace sources. Saves from before 2026-12-23 stored UTC days; that can be
one day off once, then it's local.

Tiers (`domain/streak-tiers.ts`) name a streak's length. The row chip
shows "12-day streak", its tooltip the tier and how far the next one is,
and from Warming up on a coloured ring around the checkbox marks the tier.

| Streak | Tier | Checkbox ring |
|---|---|---|
| 1 day | Fresh | none |
| 5 days | Warming up | amber |
| 15 days | Committed | orange |
| 30 days | Rooted | green |
| 100 days | Legendary | magenta |

---

## Completion → Fruit

One completion roots one fruit; un-completing removes it. The full rules
(growth points, deletes, seasons) are in [task-tree.md](task-tree.md#fruits).

---

## Balancing Philosophy

Avoid punishing missed tasks too harshly. While streaks can reset, the tree
never shrinks and fruits from deleted tasks persist, so the app encourages
consistency without making users feel they've "ruined" months of effort.
