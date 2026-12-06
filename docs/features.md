# Additional Features

## Rainbow Difficulty

10 difficulties sweep red → magenta, each with a name (Seed … Radiant),
a shape family (dot → leaf → diamond → star), and a size. D9–10 fruits
glow. The task form uses swatch pickers; the tree header shows a legend.
Color is never the only encoding.

## Grove (Past Seasons)

Manual seasons archive the grown tree **with its fruit snapshot** to the
Grove, rendered as 2D thumbnails (branches + leaves + fruits, same pure
derivations as the live view). Up to 12 seasons are kept. Generation only
bumps when a grown tree was actually archived.

## Fruit Rules

- One fruit per completion; repeats root a new fruit every cycle.
- Un-completing removes the task's latest fruit (branches stay grown).
- Deleting a completed task keeps its fruit.
- Every fruit adds its difficulty in growth points; canopy stage follows
  quadratic thresholds (Seed → World Tree at 100 pts). Diminishing returns:
  early stages fly, late stages need many (or hard) tasks.

## Species (Milestone Unlocks)

Ten tree species unlock through milestones (see `task-tree.md`). You choose
the next season's tree from your unlocked species under the live tree.

## Statistics & Achievements

The **Stats** tab shows totals, fruits per week (last 12 weeks), the
difficulty mix, the hardest tasks, and a per-season table, all covering the
current season plus the Grove. Each chart has a "Show as table" view.
Sixteen achievements are listed there too. Unlocks (and new species) appear
as toasts on any tab, and earned achievements are never lost.

## Sound

Off by default. The header **Sound** toggle turns on synthesized chimes:
completions ring brighter and with more notes as difficulty rises, and
unlocks play a short fanfare and new seasons a low swell. Nothing plays
until you turn sound on.

## Fruit Inspection

Tap a fruit on the live tree (or a recent-fruit chip) for its task name,
difficulty, and completion date. Dismiss by tapping elsewhere, Escape, or ✕.

## Taskwood View

A persisted toggle fades bark to 12% and leaves to 35% while fruits stay
full — the tree reads as made of completed tasks. Growth animation, wind,
and particles all follow the style.

## Reminders (Web)

Due dates render as chips (overdue in red); tasks sort soonest-first. A
foreground poller fires reminder toasts while the tab is open — stale
(>24h) reminders never fire, each fires once per session. No background
process: closing the tab stops reminders.

## Render Flags (Dev)

- Tapered branch strips toggle (`task-tree-branch-mesh` in localStorage).
- Foliage wind toggle (`task-tree-wind` in localStorage).
- Particle layer toggle (`task-tree-particles` in localStorage, default on).

All flags live under `task-tree-*`; pre-rebrand `spirit-bonsai-*` keys are
read once as fallback, then migrated (see `src/lib/flags.ts`).
