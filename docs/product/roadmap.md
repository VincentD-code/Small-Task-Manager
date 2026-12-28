# Development Roadmap

> **Pivot (2026-10):** the cultivation game (Qi, realms, rebirth, mutations,
> species, events, enlightenment, collections) was archived to
> `docs/archive/cultivation/` and the `archive/cultivation-system` branch
> (`spirit-bonsai-final` tag). It can be revived as a standalone game. The
> app is now a task-grown tree: completed tasks root rainbow fruits.
>
> **Web-only (2026-10):** the Tauri desktop shell was removed (tray,
> autostart, updater, native notifications). Hourwood (then Task Tree) is a static Vite
> build + PWA manifest; reminders poll in the foreground.

## Phase 1 — Foundation
- [x] Task creation and editing
- [x] Repeating tasks: come back on their next occurrence with due date and reminder moved (local days)
- [x] Streak tracking
- [x] Due dates, overdue styling, web reminders (foreground poller)
- [x] Local database (localStorage, versioned persist + backup/restore)
- [x] Basic UI

## Phase 2 — Task Tree
- [x] Rainbow difficulty spectrum (1-10, hue/size/shape/glow)
- [x] Fruits: one per completion, honest un-complete, garden remembers deletes
- [x] Canopy growth scaling: difficulty weights (1–10 pts) + quadratic
  diminishing thresholds (World Tree at 100 pts)
- [x] Manual seasons + Grove archive with fruit snapshots
- [x] Fruit tooltips on the live tree (tap a fruit → task name/difficulty/date)
- [x] Taskwood view (fade bark, fruits carry the tree)
- [x] More species: 9 unlockable through milestones (see [task-tree.md](task-tree.md))

## Phase 3 — Depth
- [x] Task list UX Phase 1: quick-add row, inline rename, row expander
  (shared fields), always-visible ⋯ menu
- [x] Task list UX Phase 2: manual order (order field, moveTask, HTML5
  drag + keyboard Move up/down, Manual/Due sort toggle)
- [x] Task list UX Phase 3: Overdue/Today/Upcoming/No-date groups (Due view),
  per-group empty states, Clear completed (fruits kept), list semantics
- [x] Task list UX Phase 4: slim form (More options collapse)
- [x] Achievements (16, Stats tab; unlock toasts app-wide)
- [x] Statistics tab: fruits per week, difficulty mix, hardest tasks, season summaries
- [x] Audio (opt-in, synthesized) and mobile/a11y polish
- [x] Task import (merge-only `task-tree-tasks` JSON keyed by `externalId`;
      first file: the exam study plan in `docs/examples/`)

## Phase 4 — Overhaul (2026-12, current)
Full review and the chosen improvements: `docs/sessions/overhaul-review.md`,
progress in `docs/sessions/overhaul-session.md`. Ideas not yet chosen:
[wild-ideas.md](wild-ideas.md).

- [x] Errors, doc fixes and reorganisation (v0.2.0)
- [x] Installable desktop app: shortcuts, file handler, persistent storage
- [x] Data safety: IndexedDB, automatic snapshots, restore preview, backup reminder (v0.3.0)
- [x] Task tools: undo, search/filters, categories, plan strip, quick-add parsing, timer, calendar + .ics, export, shortcuts (v0.3.0)
- [x] UX and accessibility: Settings tab, light theme, notification bell, first-run welcome, update notice, keyboard menu, tree fruit list, type scale and contrast (v0.4.0)
- [x] Game: season prompt, overflow carry, season goals, streak tiers, today's focus, weekly review, gentle wilt, more achievements, seasonal weather (v0.5.0)
- [x] Visuals: fruit labels on hover, bigger Grove, save picture, time-lapse, day/night sky (Auto/Day/Night), young trees by species (v0.6.0)
- [x] Reminder notifications while the app is minimised or in the background (P2; a closed web app can't schedule them)
- [x] Procedural pixel tree: continuous growth, spring-based wind, one renderer for every view; Pixi removed (v0.8.0)
- [x] Real ground under the tree and 18 unlockable backgrounds (v0.9.0)
- [x] Reliability: windows stay in sync, loads repaired, newer data protected (v0.9.1)
- [x] Focus mode with a swelling bud (W3), calmer rows, grouped Tree tab (v0.10.0)
- [x] Every past season keeps its tree in the Grove (v0.10.1)
- [x] "Study with": open links, VS Code and Claude from the focus bar (v0.11.0)
- [x] Focus tab; session length follows the task's estimate (v0.12.0)
- [x] Google Tasks sync: tasks in, ticks out (v0.13.0)
- [x] Renamed from Task Tree to Hourwood (v0.14.0)
- [x] Redesign: the tree's world behind every screen (v0.15.0)
- [x] Kanban board, by progress or category (v0.15.0)
- [x] Google Calendar: dated tasks out, events shown read-only (v0.15.0)
- [x] Calendar by month, week or day (v0.16.0)
- [x] 24-hour week and day, event colours and details (v0.17.0)
- [x] Several boards, suggested times, garden and sky theme (v0.18.0)
- [x] Categories on the board, growth by time (v0.19.0)
- [x] Subtasks grow the tree by their share (v0.20.0)
- [x] Adjustable sun and moon: get-up and sleep times (v0.21.0)
- [x] Movable categories: stacked, and to another board with their tasks (v0.22.0)
- [x] Inactive tasks, Do it again, and repeats that show when they return (v0.23.0)
- [x] Repeat on weekdays, weekly reset on Sunday night, 24-hour clock (v0.24.0)
- [x] Delete a finished task with its fruit and growth (v0.24.1)
- [x] Board tabs above the lists (v0.25.0)
- [x] Task bank with suggestions while typing; search and boards in Focus (v0.26.0)
- [x] Steps with their own day, time and difficulty; one way to type a task everywhere (v0.27.0)
- [x] Help and a guided tour (v0.28.0)
- [x] Events from .ics files, such as Apple Calendar's (v0.29.0)
- [x] Imported tasks land on their category's board; seasons can be named and renamed (v0.30.0)
- [x] Import with an AI: instructions to copy, answer to paste (v0.31.0)
- [ ] "Study with": PDFs on the computer ([brief](../briefs/study-with-brief.md))
- [ ] Floating focus timer (Chrome and Edge)

## Phase 5 — Online Features (Optional)
- [ ] Cloud save
- [ ] Multiple devices
- [ ] Friends
- [ ] Garden sharing
- [ ] Seasonal events
