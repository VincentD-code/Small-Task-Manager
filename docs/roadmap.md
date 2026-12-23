# Development Roadmap

> **Pivot (2026-10):** the cultivation game (Qi, realms, rebirth, mutations,
> species, events, enlightenment, collections) was archived to
> `docs/archive/cultivation/` and the `archive/cultivation-system` branch
> (`spirit-bonsai-final` tag). It can be revived as a standalone game. The
> app is now a task-grown tree: completed tasks root rainbow fruits.
>
> **Web-only (2026-10):** the Tauri desktop shell was removed (tray,
> autostart, updater, native notifications). Task Tree is a static Vite
> build + PWA manifest; reminders poll in the foreground.

## Phase 1 — Foundation
- [x] Task creation and editing
- [x] Daily/repeating tasks (minimal daily reset; weekly/monthly recur next-day)
- [x] Streak tracking
- [x] Due dates, overdue styling, web reminders (foreground poller)
- [x] Local database (localStorage, versioned persist + backup/restore)
- [x] Basic UI

## Phase 2 — Task Tree (current)
- [x] Rainbow difficulty spectrum (1-10, hue/size/shape/glow)
- [x] Fruits: one per completion, honest un-complete, garden remembers deletes
- [x] Canopy growth scaling: difficulty weights (1–10 pts) + quadratic
  diminishing thresholds (World Tree at 100 pts)
- [x] Manual seasons + Grove archive with fruit snapshots
- [x] Single universal grove tree (legacy species ids still render)
- [x] Fruit tooltips on the live tree (tap a fruit → task name/difficulty/date)
- [x] Taskwood view (fade bark, fruits carry the tree)
- [x] More species: 9 unlockable through milestones (see `task-tree.md`)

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

## Phase 4 — Online Features (Optional)
- [ ] Cloud save
- [ ] Multiple devices
- [ ] Friends
- [ ] Garden sharing
- [ ] Seasonal events
