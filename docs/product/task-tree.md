# Task Tree — the game

Single source for how fruits, growth, seasons, species, stats and sound
work. Task fields, repeats, reminders, streaks and import live in
[tasks.md](tasks.md).


```
Create Tasks (rainbow difficulty 1-10)
    ↓
Complete Tasks
    ↓
A fruit roots on the tree (hue/size/shape = difficulty)
    ↓
Every fruit adds its difficulty in growth points (stage s needs s² pts; World Tree = 100)
    ↓
Start a new season (manual)
    ↓
Tree + fruits archive to the Grove; a fresh seed is planted
    ↓
Repeat — the Grove fills with past seasons
```

## Overview

The player creates real-life tasks, each with a difficulty from a rainbow
spectrum (1 Ember-red … 10 Radiant-magenta). Completing a task roots one
fruit on the tree, rendered hanging from the branches in the task's color.
Fruits are the progress: every fruit adds its difficulty in growth points,
and canopy stage follows total points against quadratic thresholds —
World Tree costs 100 pts (~100 D1s, ~20 D5s, ~10 D10s; mixed use lands
around 25–40 completions). Past that, fruits keep accumulating —
a denser, more diverse tree — and seasons remain the long game.

Growth is event-driven (task completion nudges the tree) plus a load-time
catch-up backstop — never the render loop. Growth is monotonic: the tree
never shrinks, so un-completing below a stage boundary only removes the
fruit, never the branches.

## Rainbow difficulty

| D | Name | Hue | Shape | Size | Glow | Growth |
|---|---|---|---|---|---|---|
| 1 | Ember | red 0° | dot | small | — | 1 pt |
| 2 | Amber | orange 25° | dot | small | — | 2 pts |
| 3 | Gold | yellow 50° | dot | small | — | 3 pts |
| 4 | Leaf | green 110° | leaf | medium | — | 4 pts |
| 5 | Jade | teal 165° | leaf | medium | — | 5 pts |
| 6 | Stream | cyan 190° | leaf | medium | — | 6 pts |
| 7 | Ocean | blue 215° | diamond | large | — | 7 pts |
| 8 | Dusk | indigo 250° | diamond | large | — | 8 pts |
| 9 | Violet | violet 275° | star | larger | glow | 9 pts |
| 10 | Radiant | magenta 310° | star | largest | glow | 10 pts |

Color is never the only encoding: size and shape also grow with
difficulty, and D9–10 fruits get a halo. Growth weight is linear —
a D5 grows as much as five D1s — and independent of visuals. See
`src/domain/difficulty-spectrum.ts`.

## Growth scaling

Stages are named Seed, Sprout, Sapling, Young Tree, Growing Tree, Maturing
Tree, Mature Tree, Elder Tree, Ancient Tree, Great Tree and World Tree (0–10);
the tree starts to glow at stage 8.

Canopy stage *s* needs *s²* cumulative growth points (1, 4, 9, …, 100):
diminishing returns, so early stages fly and late stages slow down. Any
first task completes the Sprout (minimum weight 1 ≥ threshold 1); a debut
D10 lands at stage 3. The footer shows live progress (`8 pts — 1 pt to
stage 3 — a D1 finishes it`). Un-completing drops points but the canopy
never shrinks — only the fruit goes.

## Fruits

- **One fruit per completion.** Repeating tasks root a new fruit every
  cycle — consistency grows lush trees fast.
- **Un-completing removes the latest fruit** for that task (the tree keeps
  its branches).
- **Deleting a completed task keeps its fruit** — the garden remembers.
- Positions derive purely from `(fruit id, tree seed)` via golden-angle
  fan-out (`deriveFruitMarks`), so thumbnails and the live view always agree.

## Seasons and the Grove

Seasons are manual: **Start new season** asks for confirmation (naming the
species to be planted), then archives the current tree with its fruit
snapshot to the Grove (past seasons render as 2D thumbnails with their
fruits, same pure derivations as the live view) and plants a fresh seed of
the chosen species. The Grove draws the last 12 seasons; older seasons keep their fruits and summary (without branches), so Stats and achievements count every season. Generation only bumps when a
grown tree was actually archived — seed-stage rollovers don't inflate it.

Click a Grove thumbnail to open that season full size (`GroveTreeView`):
title (goal name), species, stage, fruit count, end date, the tree at up
to 520 px (sharp on high-DPI screens) and its fruit list. It is painted by
the same Canvas 2D painter as the thumbnail rather than a second Pixi app,
so it matches the thumbnail exactly and shows no live-only effects (wilt,
weather, birds).

## Time-lapse

**Time-lapse** (Tree tab, and in the full-size Grove view) replays a
season: the tree regrown from its seed, one frame per fruit in completion
order, at most 120 frames (stage changes always kept), about 9 seconds in
all. Play / Pause / Replay, step buttons and a slider. Under reduced motion
it does not play by itself. Growth is seeded and advances a stage at a
time, so the regrown tree is the real one (`engine/timelapse.ts`, tested
against the store's own growth). Grove seasons don't store their carry, so
early frames may show a stage lower than it was; the last frame always
matches.

## Saving a picture

**Save picture** on the Tree tab saves a PNG of the current tree: square
(1200 × 1200) or wallpaper (this screen's size in device pixels, capped at
4K), with a small caption (season, species, fruits). The full-size Grove
view has its own **Save picture** (square). Pictures are painted off screen
by the same 2D painter as the Grove (`platform/tree-picture.ts`, layout in
`engine/render/picture-layout.ts`), so they need no Pixi readback, work
under the strict CSP, and leave out live effects. Hidden until the tree has
a branch.

## Inspecting fruits

Tap any fruit on the live tree (or one of the recent-fruit chips below it)
to see the task name, difficulty, and completion date. Tap elsewhere,
press Escape, or tap ✕ to dismiss. With a mouse, hovering a fruit shows
a small label (name and difficulty) above it; touch keeps tap only.
Hit-testing is pure math (`fruitAtScreenPoint` → `nearestFruitMark`)
against the fruit's rest pose with a touch-friendly padded radius, at
most once per frame while hovering.

## Taskwood view

The **Taskwood** toggle fades bark to a ghost (12%), dims leaves (35%),
and keeps fruits at full strength — the tree reads as made of its
completed tasks. The choice persists in localStorage (`task-tree-taskwood`)
and repaints live, including growth animation and foliage wind. Grove
archive thumbnails follow the flag (ghost wood, dim leaves, full fruits).

## The tree

Seeded space-colonization (`src/engine/growth/`). Every player
starts with the **grove**. More species are **unlocked through milestones**
(`src/domain/species-unlocks.ts`). Each season grows one species, and you
choose next season's tree from your unlocked species ("Next season" picker
under the tree).

| Species | Milestone |
|---|---|
| Grove | Your first tree |
| Maple | Archive your first season |
| Willow | Root 25 fruits in one season |
| Pine | Reach canopy stage 6 |
| Cherry Blossom | Root 5 Violet/Radiant fruits (D9–10) in one season |
| Juniper | Archive 3 seasons |
| Redwood | Grow a World Tree (stage 10) |
| Baobab | Root 150 fruits across your seasons |
| Sakura | Grow World Trees in 3 seasons |
| Yggdrasil | Grow World Trees in 6 seasons |

Progress is derived from the Grove archive plus the current season. Unlocks
are persisted as a set that only grows (`unlockedSpecies` in
`tree-growth-store`), so they survive old seasons dropping out of the
12-season Grove. `oak`, `bamboo`, `bonsai`, `ginseng` and `lotus` remain
render-only legacy ids from pre-pivot saves.

## Young trees by species

Species differ from the first day (review I-V6), drawing only, so growth,
saves and time-lapses are unchanged:

- **Seedlings (stage 0)** (`engine/foliage/sprout.ts`, shared geometry
  for the live view and the 2D painter, at most 7 leaves): broadleaf
  cotyledons (grove), winged samara-like seed leaves (maple), narrow
  hanging leaves on an arching stem (willow), a needle whorl on a straight
  leader (pine, redwood taller, juniper finer), green leaves with a pink
  bud (cherry, sakura), a stout bottle stem (baobab), a third leaf and a
  glowing bud (yggdrasil).
- **Saplings (stages 1–2)** carry fewer, larger leaves
  (`saplingLeafScale`: ×1.7, then ×1.35), so leaf shape and colour read
  before the crown forms.

Known limit: at stage 2 the broadleaf greens (grove, baobab, yggdrasil)
and juniper still look alike apart from their shade. Their form comes
from the growth algorithm, and changing it would reshape existing trees.

## Stats and achievements

The **Stats** tab opens with the weekly review, then totals, fruits per
week (last 12 local Monday weeks), the difficulty mix, the hardest tasks,
and a per-season table, covering every season. Each chart has a "Show as
table" view. Twenty achievements (`src/domain/achievements.ts`) are listed
there too, including consistency (Five-Day Run, Fortnight: days in a row)
and planning (Week Planner: tasks due on 5 of the next 7 days; Focused: a
full three-task daily focus); unlocks (and new species) appear as toasts on any tab, and an
earned achievement is never lost.

## Sound

Off by default. The **Sound effects** switch in Settings turns on synthesized chimes
(Web Audio, no files): completions ring brighter and with more notes as
difficulty rises, unlocks play a short fanfare, and new seasons a low
swell.

## Overflow carry

Points past World Tree (100) are not wasted: when a new season starts,
the overflow becomes its head start, capped at 16 points (stage 4,
Growing Tree), so a new season still begins small. The new-season dialog
says how much carries over; the Tree tab shows "N carried from last
season". Stored as `carryPoints` in the tree store (schema v10).

## Day and night sky

The stage behind the tree is a sky (`domain/sky.ts`): **Settings → Tree →
Sky** is Auto (follows the local clock: dawn from 5:30, day from 7:30,
dusk from 18:30, night from 20:30), Day or Night (`task-tree-sky`). Night
is the long-standing near-black the engine's colours were tuned on; day
is a soft mid-blue so leaves and fruits keep their contrast. On the day
sky, snow gets a thin dark outline, the focus birds turn dark, and
fireflies stay hidden. Same in both app themes. The Grove, time-lapse and
saved pictures keep the night backdrop.

## Seasonal weather

A light, cosmetic layer over the tree follows the real calendar: snow in
winter, blossom petals in spring, fireflies in summer, falling leaves in
autumn (meteorological seasons; the southern hemisphere is six months
on). **Settings → Seasons**: Auto (hemisphere guessed from the time zone),
Northern, Southern or Off (`task-tree-weather`). At most 24 particles
(`domain/weather.ts`, deterministic); still under reduced motion. No
effect on growth.

## Gentle wilt

Overdue tasks make the live tree's leaves droop a little: each overdue
task adds a fifth, full at five (`domain/wilt.ts`). Leaves turn up to 45%
of the way toward hanging down and shift slightly toward a dry olive
(`wiltLeaf` in `render/style.ts`, render option `wilt`). A line under the
stage name says why. Done or rescheduled, the tree recovers at once.
Nothing is lost and the tree never shrinks; Grove thumbnails never wilt.

## Season goals

**Set a goal** under the stage name gives the season a name ("Exam
block", "Moving house") and an optional end day; the Tree tab shows
"Season 3 · Exam block · ends in 12 days". Starting a new season moves
the goal into the Grove entry (the thumbnail shows its name) and the
Stats season table; the new season starts without one. Nothing ends a
season automatically. `domain/season-goal.ts`; schema v12.

## Weekly review

The Stats tab opens with **This week** (Monday to now): fruits and
growth points against last week, active days, the hardest task, and
streaks kept (tasks whose 2+ day streak was extended this week). One line
of reflection per week is kept in the tree store (`reflections`, in
backups); last week's line is shown under the field.

## Season prompt

The completion that makes the tree a World Tree (stage 10) also shows a
message with **Plant next season**: it opens the Tree tab with the
new-season dialog (archive to the Grove, pick the next species). Nothing
happens on its own; the tree can stay fully grown as long as you like.

## Accessibility

The canvas has a summary label (stage, points, fruit count). Below it,
**Fruits on this tree** lists every fruit by difficulty (hardest first)
with its date, so the tree is readable without seeing it. With
`prefers-reduced-motion`, the breeze, wind and growth sweep are off: new
growth appears at once.
