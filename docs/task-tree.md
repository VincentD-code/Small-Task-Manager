# Task Tree

```
Create Tasks (rainbow difficulty 1-10)
    ↓
Complete Tasks
    ↓
A fruit roots on the tree (hue/size/shape = difficulty)
    ↓
Every fruit → canopy grows one stage (Seed → World Tree, 10 fruits)
    ↓
Start a new season (manual)
    ↓
Tree + fruits archive to the Grove; a fresh seed is planted
    ↓
Repeat — the Grove fills with past seasons
```

## Overview

The player creates real-life tasks, each with a difficulty from a rainbow
spectrum (1 Seed-red … 10 Radiant-magenta). Completing a task roots one
fruit on the tree, rendered hanging from the branches in the task's color.
Fruits are the progress: every fruit grows the canopy one stage, so 10
completions raise a World Tree. Past that, fruits keep accumulating —
a denser, more diverse tree — and seasons remain the long game.

Growth is event-driven (task completion nudges the tree) plus a load-time
catch-up backstop — never the render loop. Growth is monotonic: the tree
never shrinks, so un-completing below a stage boundary only removes the
fruit, never the branches.

## Rainbow difficulty

| D | Name | Hue | Shape | Size | Glow |
|---|---|---|---|---|---|
| 1 | Seed | red 0° | dot | small | — |
| 2 | Sprout | orange 25° | dot | small | — |
| 3 | Shoot | yellow 50° | dot | small | — |
| 4 | Leaf | green 110° | leaf | medium | — |
| 5 | Jade | teal 165° | leaf | medium | — |
| 6 | Stream | cyan 190° | leaf | medium | — |
| 7 | Ocean | blue 215° | diamond | large | — |
| 8 | Dusk | indigo 250° | diamond | large | — |
| 9 | Violet | violet 275° | star | larger | glow |
| 10 | Radiant | magenta 310° | star | largest | glow |

Color is never the only encoding: size and shape also grow with
difficulty, and D9–10 fruits get a halo. See
`src/lib/difficulty-spectrum.ts`.

## Fruits

- **One fruit per completion.** Repeating tasks root a new fruit every
  cycle — consistency grows lush trees fast.
- **Un-completing removes the latest fruit** for that task (the tree keeps
  its branches).
- **Deleting a completed task keeps its fruit** — the garden remembers.
- Positions derive purely from `(fruit id, tree seed)` via golden-angle
  fan-out (`deriveFruitMarks`), so thumbnails and the live view always agree.

## Seasons and the Grove

Seasons are manual: **Start new season** archives the current tree with its
fruit snapshot to the Grove (past seasons render as 2D thumbnails with
their fruits) and plants a fresh seed. Generation only bumps when a grown
tree was actually archived — seed-stage rollovers don't inflate it.

## Inspecting fruits

Tap any fruit on the live tree (or one of the recent-fruit chips below it)
to see the task name, difficulty, and completion date. Tap elsewhere,
press Escape, or tap ✕ to dismiss. Hit-testing is pure math
(`nearestFruitMark`) against the fruit's rest pose with a touch-friendly
padded radius.

## Taskwood view

The **Taskwood** toggle fades bark to a ghost (12%), dims leaves (35%),
and keeps fruits at full strength — the tree reads as made of its
completed tasks. The choice persists in localStorage (`task-tree-taskwood`)
and repaints live, including growth animation and foliage wind. Grove
archive thumbnails always render full memorial trees.

## The tree

One universal grove tree (seeded space-colonization, `src/engine/tree-growth.ts`),
kept deliberately species-free for now. Legacy species ids from pre-pivot
saves still render; new growth always uses `grove`. The canopy table has
room to grow new species later — the old 14 live in git history
(`archive/cultivation-system` / `spirit-bonsai-final`).
