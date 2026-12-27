# Wild Ideas — for thinking about, not for building yet

Moved out of `docs/sessions/overhaul-review.md` (2026-12-23) so they can be weighed
on their own. Nothing here is scheduled. Each idea has: what it would feel
like, how it could work in *this* codebase, rough effort, the catch, and
the question that decides it. Effort: **S** < half a session, **M** one,
**L** 2–3, **XL** more.

When you decide on one, move it into `docs/product/roadmap.md`.

---

## W1 — A garden of trees, one per course
**Feels like:** instead of one tree, the Tree tab shows a small garden:
an NV tree, a GEE tree, a TM3 tree… each grows only from its own course's
tasks. You see at a glance which subject you've neglected.

**How:** the tree store already holds one growth state; it would become a
map `category → growth state`, each with its own species and seed. The
renderer draws several smaller trees side by side (the Grove thumbnail
painter already draws trees small). Seasons archive the whole garden.

**Effort:** L. **Catch:** five trees at once is five times the growth
work and memory, and the single big "World Tree" moment becomes five
smaller ones. Uncategorised tasks need a home ("general tree").

**Decide by:** do you want the motivation of *one* big tree, or the
overview of *balance* between courses?

## W2 — The tree on your desktop (widget / wallpaper)
**Feels like:** your current tree sits on the desktop or as the wallpaper,
updating when you finish a task.

**How:** a browser app can't set the wallpaper by itself. Options: (a)
export a wallpaper-sized PNG and set it by hand (I-V5 already does most of
this); (b) a small always-on-top installed-app window in "mini" mode;
(c) a real desktop widget needs a native helper (e.g. Tauri, which the
project removed).

**Effort:** (a) S, (b) M, (c) XL. **Catch:** (c) brings back a native
build and installer. **Decide by:** is a manual "set as wallpaper" export
enough?

## W3 — Focus mode (Pomodoro that grows the tree) — done in v0.10.0
*Built with the gentler rule; see [tasks.md](tasks.md#focus-mode).*

**Feels like:** press Focus on a task; a 25-minute timer runs; during it
a bud slowly swells on the tree; finish and it becomes the fruit; leave
the tab and the bud droops (but never dies).

**How:** builds on I-T7 time tracking. The bud is a temporary fruit mark
in the renderer; "leaving" uses the Page Visibility API.

**Effort:** M. **Catch:** punishing tab-switching can feel bad when you
need a PDF or a calculator open. A gentler rule: pause, don't wilt.
**Decide by:** do you study in timed blocks already?

## W4 — Sound garden
**Feels like:** when the wind passes over the tree, each fruit plays a
soft note matching its colour; a full tree becomes quiet ambient music.

**How:** the wind ticker already knows the sway phase; the synthesized
chime (`sound.ts`) already maps difficulty → pitch. Trigger a quiet note
when the gust peak crosses a fruit, with a cap on notes per second.

**Effort:** S–M. **Catch:** could get annoying; needs its own volume and
off switch. **Decide by:** do you study with background sound?

## W5 — Shareable tree card
**Feels like:** one button makes a nice image: your tree, the season
name, fruits, hardest task, streak — to send to a friend or study group.

**How:** I-V5 (PNG export) plus a stats strip drawn under it. No accounts
and no server: the image is downloaded and shared by you.

**Effort:** S after I-V5. **Catch:** almost none. **Decide by:** would
you share it?

## W6 — AI study planner
**Feels like:** paste a syllabus or exam dates; get a `task-tree-tasks`
file with sessions, estimates and difficulties; import it with the button
you already have.

**How:** the import format is the contract, so the planner can live
*outside* the app (e.g. a prompt you run in Claude, documented in the
repo), keeping the app serverless. An in-app version needs an API key and
network calls, which changes the "local-first, no server" promise.

**Effort:** S as a documented prompt + example; L in-app.
**Catch:** in-app means a key and privacy questions. **Decide by:** is
"a prompt I paste into Claude" good enough? (It's how the current study
plan was made.)

## W7 — Tree genes
**Feels like:** next season's tree is shaped by how you worked: many hard
tasks → a taller, sturdier tree; many small daily ones → a wide, bushy one;
long streaks → more blossoms.

**How:** the growth presets are numbers (height, spread, density). A pure
function `inheritTraits(seasonFruits) → preset tweaks` nudges them within
safe bounds, stored with the season.

**Effort:** M. **Catch:** must stay inside the bounds that look good (the
canopy art pass took real tuning). **Decide by:** do you want each tree
to be a record of *how* you worked, not just *how much*?

## W8 — Bring back the cultivation game as a mode
**Feels like:** the old xianxia layer (realms, breakthroughs) on top of
the tree, as an optional mode.

**How:** the code is archived on `archive/cultivation-system` /
`spirit-bonsai-final`. It was removed because it fought the task loop;
reviving it means re-deciding how the two loops share points.

**Effort:** XL. **Catch:** it's the design the project pivoted away from.
**Decide by:** what did you miss about it, specifically? That one part
might fit without the whole system.

## W9 — Print the season's tree
**Feels like:** at the end of an exam block, a poster of that season's
tree with dates and totals, printed and hung up.

**How:** a high-resolution render (the renderer can draw at any size)
plus a print-friendly page layout. Pairs with W5 and I-V5.

**Effort:** S–M. **Catch:** none in code; print quality depends on
resolution. **Decide by:** would a physical trophy motivate you?
