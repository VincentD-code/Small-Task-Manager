# Hourwood — the game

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
Every fruit adds growth points: its difficulty, scaled by the time it took (stage s needs s² pts; World Tree = 100)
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
Fruits are the progress: every fruit adds growth points (difficulty × time, see Growth scaling),
and canopy stage follows total points against quadratic thresholds —
World Tree costs 100 pts (~100 D1s, ~20 D5s, ~10 D10s of an hour each; mixed use lands
around 25–40 completions). Past that, fruits keep accumulating —
a denser, more diverse tree — and seasons remain the long game.

Growth is event-driven: completing a task raises the tree's growth points,
and the tree visibly grows by that much. Growth is monotonic: the tree
never shrinks, so un-completing a task only removes the fruit, never the
branches.

## Rainbow difficulty

| D | Name | Hue | Shape | Size | Glow | Growth (1 h) |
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

A fruit is worth `difficulty × √(hours)`, the factor kept between 0.5 and 3
and the result rounded, at least 1 (`src/domain/growth.ts`): 15 min ×0.5,
1 h ×1, 2 h ×1.4, 4 h ×2, 9 h and more ×3. The root keeps one long day from
outgrowing a week of small tasks. The time is what was tracked in this round
of the task (from 5 minutes), else the estimate; with neither, the factor is 1.
It is stored on the fruit (`minutes`, schema v20); older fruits have none, so
trees grown before v0.19.0 keep their size.

**Steps.** Each finished step of an open task gives its share (by its difficulty
and time, `stepShare`) of what the
task is expected to be worth (`stepGrowth`; the longer of estimate and tracked
time counts, so a timer that has just begun shrinks nothing). It is worked out
from the ticks, never added up, so ticking twice earns nothing. Finishing the
task replaces the shares with its fruit's full worth. When a season ends, the
shares stay with its tree: `grownEarlier` (schema v21) on the task, later on
its fruit, takes them off the next season's growth. Fruits, statistics and
where fruits hang count finished tasks only.

Stages are named Seed, Sprout, Sapling, Young Tree, Growing Tree, Maturing
Tree, Mature Tree, Elder Tree, Ancient Tree, Great Tree and World Tree (0–10);
the tree starts to glow at stage 8.

Canopy stage *s* needs *s²* cumulative growth points (1, 4, 9, …, 100):
diminishing returns, so early stages fly and late stages slow down. Any
first task completes the Sprout (minimum weight 1 ≥ threshold 1); a debut
D10 lands at stage 3. The footer shows live progress (`8 pts — 1 pt to
stage 3 — a D1 of about an hour finishes it`). Un-completing drops points but the canopy
never shrinks — only the fruit goes.

## Fruits

- **One fruit per completion.** Repeating tasks root a new fruit every
  cycle — consistency grows lush trees fast.
- **Un-completing removes the latest fruit** for that task (the tree keeps
  its branches).
- **Deleting a completed task keeps its fruit** — the garden remembers.
- Each fruit is anchored by its id to a branch that had grown when it was
  earned (`engine/pixel/fruits.ts`), so it never moves as the tree grows,
  and the live view, Grove and pictures always agree. At most 300 fruits
  are drawn on one tree; all of them are in the list and count.

## Seasons and the Grove

Seasons are manual: **Start new season** asks for confirmation (naming the
species to be planted), then archives the current tree with its fruit
snapshot to the Grove (thumbnails drawn by the same generator and
rasterizer as the live view) and plants a fresh seed of
the chosen species. The Grove shows the last 12 seasons, and **Show older** adds earlier ones 12 at a time. Stats and achievements count every season. (Seasons that left the Grove before v0.10.1 kept only their fruits and summary, so they have no tree to show.) Generation only bumps when a
grown tree was actually archived — seed-stage rollovers don't inflate it.

Click a Grove thumbnail to open that season full size (`GroveTreeView`):
title (goal name), species, stage, fruit count, end date, the tree at up
to 520 px, swaying in the wind, and its fruit list. Wilt, weather and birds
belong to the live tree only.

## Time-lapse

**Time-lapse** (Tree tab, and in the full-size Grove view) replays a
season: the tree regrown from its seed, one frame per fruit in completion
order, at most 120 frames (stage changes always kept), about 9 seconds in
all. Play / Pause / Replay, step buttons and a slider. Under reduced motion
it does not play by itself. The tree at any number of points follows from
its species and seed, so the replay is the real tree
(`engine/timelapse.ts`). Seasons archived before v0.8 don't know their
carry, so their early frames may show less than there was; the last frame
always matches.

## Saving a picture

**Save picture** on the Tree tab saves a PNG of the current tree: square
(1200 × 1200) or wallpaper (this screen's size in device pixels, capped at
4K), with a small caption (season, species, fruits). The full-size Grove
view has its own **Save picture** (square). Pictures are painted off screen
by the same still renderer as the Grove (`platform/tree-picture.ts`, layout
in `engine/picture-layout.ts`), enlarged in whole pixels, and leave out live
effects. Hidden until the tree has a branch.

## Inspecting fruits

Tap any fruit on the live tree (or one of the recent-fruit chips below it)
to see the task name, difficulty, and completion date. Tap elsewhere,
press Escape, or tap ✕ to dismiss. With a mouse, hovering a fruit shows
a small label (name and difficulty) above it; touch keeps tap only.
The hit test follows the swaying fruit, with a padded radius.

## Taskwood view

The **Taskwood** toggle fades bark to a ghost, dims leaves,
and keeps fruits at full strength — the tree reads as made of its
completed tasks. The choice persists in localStorage (`task-tree-taskwood`)
and applies to every view. Grove
thumbnails follow the flag (ghost wood, dim leaves, full fruits).

## The tree

A procedural pixel tree (`src/engine/pixel/`, see
[art-style.md](art-style.md#tree-rendering)). Every player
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
12-season Grove. Legacy ids from pre-pivot saves (`oak`, `bamboo`,
`bonsai`, `ginseng`, `lotus`) still load and draw as the nearest species.

## Growth and motion

- **Continuous growth.** Every growth point adds wood, twigs and leaves;
  stages (0–10) are milestones along the way. At 0 points there is a
  planted seed.
- **Infusion.** New points grow in over 2.5 seconds with a glow of sap.
  Tasks finished on another tab are shown when the Tree tab is next opened.
- **New fruits** pop in once their branch has grown and bounce it; D9–10
  fruits, and any fruit on a World Tree, throw sparks.
- **Wind** bends branches like springs, stiffer for thick wood and set per
  species (willows whip, pines barely move). Gusts come at uneven times.
  Fruits swing and leaves come loose, more in autumn-leaved maples and
  blossom trees than in conifers. Tapping the tree shakes it.
- **Settings → Tree** has switches for Wind and for Particles (loose leaves
  and sparks).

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

## Backgrounds

The tree stands in a painted scene. Eighteen of them are unlocked through
milestones (`src/domain/scene-unlocks.ts`), judged on the same history as
the achievements; what was done before 0.9.0 counts. Unlocks only grow
(`unlockedScenes`). Pick one with **Backgrounds** under the tree: it
applies at once, carries into the next season, and each archived season
keeps the one it ended in (seasons archived before 0.9.0: the meadow).

| Background | Milestone |
|---|---|
| Meadow | Where every tree starts |
| Lakeside | Root 5 fruits |
| Palm Beach | Finish 3 tasks in one day |
| Autumn Woods | Complete tasks on 5 different days |
| Misty Pines | Reach canopy stage 4 |
| Snowfield | Complete tasks 4 days in a row |
| Desert | Root 25 fruits |
| Alpine Valley | Reach canopy stage 7 |
| Blossom Shrine | Archive your first season |
| Bamboo Grove | Complete tasks on 15 different days |
| City Park | Finish 8 tasks in one day |
| Savanna | Unlock 4 tree species |
| Mushroom Hollow | Finish 10 tasks of difficulty 7 or more |
| Sky Isles | Grow a World Tree (stage 10) |
| Old Ruins | Archive 3 seasons |
| Volcano | Finish 5 tasks of difficulty 10 |
| Crystal Cave | Complete tasks on 45 different days |
| The Moon | Root 200 fruits |

How they are painted: [art-style.md](art-style.md#ground-and-backgrounds).

## Day and night sky

Backgrounds follow the hour (`domain/sky.ts`): **Settings → Tree →
Sky** is Auto, Day or Night (`task-tree-sky`). Auto follows the user's day
(`task-tree-day-hours`): day begins when they get up (the sun, 7:30 unless
changed), night when they go to sleep (the moon, 20:30), each after up to two
hours of dawn or dusk. The calendar's sun, moon and tint use the same times,
and pressing the sun or moon there changes them.
Windows, lanterns and lava glow after dark, and the Snowfield has northern
lights at night. Mushroom Hollow, Crystal Cave and The Moon have their own
light and no weather. On a day sky, snow gets a thin dark outline, the
focus birds turn dark, and fireflies stay hidden. Same in both app themes,
and in the Grove, time-lapse and saved pictures.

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
task adds a fifth, full at five (`domain/wilt.ts`). Outer branches bend down
and leaves shift slightly toward a dry olive. A line under the
stage name says why. Done or rescheduled, the tree recovers at once.
Nothing is lost and the tree never shrinks; Grove thumbnails never wilt.

## Season names

**Name this season** under the stage name gives the season a name ("Exam
block") and, if you like, an end day: "Season 3 · Exam block · ends in 12
days". **Start new season** asks for both names: the season that ends and the
one that begins (either can stay empty). The Grove thumbnail and the Stats
season table show the names. Past seasons can be renamed: open the tree in
the Grove, or press the name in Stats, which also covers old seasons without a
tree. Nothing ends a season automatically. Kept as the season's `goal`
(`domain/season-goal.ts`, schema v12), `renameSeason` in `treeGrowthStore.ts`.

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
`prefers-reduced-motion`, wind, falling leaves and the growth animation are
off: new growth and fruits appear at once.
