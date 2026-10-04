# Task Tree

Complete real-life tasks to grow a living tree. Every completion roots a
rainbow fruit on the branches — its color, size, and shape set by the
task's difficulty — and every 5 fruits grow the canopy one stage, from
Seed to World Tree. When the season is done, archive the tree to the
Grove and start fresh.

## Core loop

```
Create Tasks (name + rainbow difficulty 1-10)
    ↓
Complete Tasks
    ↓
A fruit roots on the tree (color/size/shape = difficulty)
    ↓
Every 5 fruits → canopy grows one stage (0-10)
    ↓
Start a new season (manual)
    ↓
Tree + fruits archive to the Grove; a fresh seed is planted
    ↓
Repeat — the Grove fills with past seasons
```

See [`task-tree`](task-tree.md) for the full loop,
[`task-system`](task-system.md) for tasks and streaks.

## Quick start

```bash
npm install
npm run dev        # Vite dev server
npm run test       # vitest
npm run typecheck  # tsc -b
npm run lint       # oxlint
npm run build      # tsc -b && vite build
```

## Developer mode

A **Dev** tab (simulated task completions, tree/stage controls) appears
automatically in dev builds (`npm run dev`). In production builds, opt in
from the devtools console with `localStorage.setItem('spirit-bonsai-dev','1')`
+ reload.

## Project structure

- `src/types/` — domain types (`Task`, `TaskUpdate`, `TreeStage`)
- `src/lib/` — `difficulty-spectrum` (rainbow 1-10 mapping)
- `src/engine/` — procedural tree growth (seeded space-colonization) +
  Pixi.js renderer + `task-ornaments` (fruit derivation, growth curve)
- `src/store/` — 3 versioned `zustand/persist` stores: tasks, tree growth,
  fruits
- `src/components/` — tasks, Pixi tree view (lazy-loaded), dev panel
- `docs/` — design docs (`task-tree`, `task-system`, `roadmap`, …) plus
  `archive/cultivation/` (the pre-pivot cultivation game, kept on the
  `archive/cultivation-system` branch / `spirit-bonsai-final` tag)

## Tech

React 19 + TypeScript + Vite + Tailwind v4 + Zustand 5 + Pixi.js 8.
Local-first: all progress persists in `localStorage` under versioned keys
(`task-store`, `tree-growth-store`, `fruit-store`, currently v4 with
`migrate` + `partialize`). Export/import a JSON backup from the header
before resetting. Legacy cultivation keys from older installs are cleared
on reset.

## Desktop (Windows)

Native app via Tauri 2 (`src-tauri/`): NSIS installer, tray icon, startup
toggle, notifications, single-instance, signed auto-updates. Setup, terminal
troubleshooting, and the release process are documented in
[`docs/desktop-app.md`](docs/desktop-app.md).

## Docs

- [`task-tree`](docs/task-tree.md) · [`task-system`](docs/task-system.md) ·
  [`features`](docs/features.md)
- Reference: [`art-style`](docs/art-style.md) · [`roadmap`](docs/roadmap.md) ·
  [`technical`](docs/technical.md)
- Archive: [`cultivation game`](docs/archive/cultivation/README.md)
