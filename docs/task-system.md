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
- Due Date (shown as a chip; overdue in red; tasks sort soonest-first)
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
