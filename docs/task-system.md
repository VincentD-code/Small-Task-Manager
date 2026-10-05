# Task System

## Task Structure

Each task contains:

### Basic
- Name
- Description
- Category
- Difficulty (1-10, rainbow spectrum — the fruit your tree grows)
- Estimated Time

### Scheduling
- Due Date (shown as a chip; overdue in red; "Sort: Due date" orders
  soonest-first, undated last)
- Reminder (foreground toast while the tab is open; stale (>24h) reminders
  never fire; each fires once per session)
- (Legacy `deadline` field is deprecated in favor of due date and migrated automatically)

### Repeat Options
- None
- Daily
- Weekly
- Monthly
- Every X Days

Each repeat cycle that gets completed roots a **new fruit** on the tree.

### Subtasks

Example:

```
Study Physics
  □ Review Notes
  □ Solve Problems
  □ Flashcards
  □ Summary
```

---

## Adding & Editing (Phase 1)

- **Quick-add row** (always visible): type a name, pick a difficulty dot,
  hit Enter. The row clears and keeps focus so Enter chains into the next
  task. Defaults: 30 min estimate, no due date/reminder, no repeat.
- **Inline rename**: click a task title to edit it in place. Enter/blur
  saves, Escape cancels; empty names are ignored.
- **Row expander (▾)**: opens the full detail editor (name, description,
  category, difficulty, estimate, due date, reminder, repeat, subtasks)
  built from the same shared `TaskFields` block as the New Task form, so
  both paths stay in sync. Save/Cancel close the editor.
- **⋯ menu** (always visible, keyboard + touch friendly): Edit details,
  Delete. Replaces the old hover-only ✕.
- **+ New Task form** stays as the power path for fully-detailed creation.
  Since Phase 4 it opens slim: Name + difficulty + due date up front,
  everything else behind "More options" (values survive collapsing).

No schema change in this phase; edits flow through `updateTask`, which
still blocks forged completion state.

---

## Manual Order (Phase 2)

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

## Grouping + Completed (Phase 3)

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

## Slim Form (Phase 4)

- The **New Task form** opens slim: Name + difficulty + due date up front,
  everything else (category, description, estimate, reminder, repeat,
  subtasks) behind a **"More options"** disclosure (`aria-expanded`,
  collapses to "Fewer options"). Hidden values are kept and still submit.
- The **row editor stays full** — its chevron is already the disclosure,
  so no second gate. Both share the same `TaskFields` blocks, so labels,
  ids, and parsing never drift between create and edit.

---

## Task Difficulty (Rainbow Spectrum)

The player chooses a difficulty from 1-10, shown as rainbow swatches in
the task form. Difficulty sets the fruit's hue, size, and shape
(red → magenta, dot → leaf → diamond → star, small → large, D9-10 glow),
so harder tasks visibly diversify the tree — and its growth weight
(1–10 pts, linear): a D5 grows as much as five D1s.

| Difficulty | Name | Example |
|---|---|---|
| 1 | Seed | Drink Water |
| 2 | Sprout | Make Bed |
| 3 | Shoot | Brush Teeth |
| 4 | Leaf | Laundry |
| 5 | Jade | 30 min Study |
| 6 | Stream | Workout |
| 7 | Ocean | 2 hour Study |
| 8 | Dusk | Deep Cleaning |
| 9 | Violet | Write Research Paper |
| 10 | Radiant | Major Personal Goal |

---

## Streak System

Each task tracks a consecutive-day streak (UTC calendar days). Completing on a new day after the previous streak day extends it; completing again the same day or un-completing never inflates it. A gap longer than 1 day resets it to 1 on the next completion.

| Streak | Note |
|---|---|
| 1 day | Fresh |
| 5 days | Warming up |
| 15 days | Committed |
| 30 days | Rooted |
| 100 days | Legendary |

Streaks are shown as badges; they carry no currencies or grace sources.

---

## Completion → Fruit

Completing a task roots exactly one fruit:

- Un-completing removes that task's latest fruit (branches stay grown).
- Deleting a completed task keeps its fruit (the garden remembers).
- Every fruit adds growth points toward the next canopy stage (0-10,
  quadratic thresholds); see [Task Tree](task-tree.md).

---

## Balancing Philosophy

Avoid punishing missed tasks too harshly. While streaks can reset, the tree
never shrinks and fruits from deleted tasks persist, so the app encourages
consistency without making users feel they've "ruined" months of effort.
