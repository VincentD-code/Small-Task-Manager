# Task Tree

Complete real-life tasks to grow a living tree. Every completion roots a
rainbow fruit on the branches — its color, size, and shape set by the
task's difficulty — and every fruit adds growth points toward the next
canopy stage, from Seed to World Tree. When the season is done, archive
the tree to the Grove and start fresh.

## Core loop

```
Create Tasks (name + rainbow difficulty 1-10)
    ↓
Complete Tasks
    ↓
A fruit roots on the tree (color/size/shape = difficulty)
    ↓
Every fruit → growth points toward the next canopy stage (0-10, World Tree at 100 pts)
    ↓
Start a new season (manual)
    ↓
Tree + fruits archive to the Grove; a fresh seed is planted
    ↓
Repeat — the Grove fills with past seasons
```

See [`task-tree`](docs/task-tree.md) for the full loop,
[`task-system`](docs/task-system.md) for tasks, streaks, and reminders.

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
from the devtools console with `localStorage.setItem('task-tree-dev','1')`
+ reload.

## Project structure

- `src/types/` — domain types (`Task`, `TaskUpdate`, `TreeStage`)
- `src/lib/` — `difficulty-spectrum` (rainbow 1-10 mapping), `task-dates`
  (due/reminder helpers), `flags` (persisted view flags)
- `src/engine/` — procedural tree growth (seeded space-colonization) +
  Pixi.js renderer + `task-ornaments` (fruit derivation, growth curve)
- `src/store/` — 3 versioned `zustand/persist` stores: tasks, tree growth,
  fruits
- `src/components/` — tasks, Pixi tree view (lazy-loaded) + species panel,
  stats (SVG charts), dev panel
- `docs/` — design docs (`task-tree`, `task-system`, `roadmap`, …) plus
  `archive/cultivation/` (the pre-pivot cultivation game, kept on the
  `archive/cultivation-system` branch / `spirit-bonsai-final` tag)

## Tech

React 19 + TypeScript + Vite + Tailwind v4 + Zustand 5 + Pixi.js 8.
Local-first: all progress persists in `localStorage` under versioned keys
(`task-store`, `tree-growth-store`, `fruit-store`, `achievement-store`,
currently v5 with
`migrate` + `partialize`). Export/import a JSON backup from the header
before resetting. Legacy cultivation keys from older installs are cleared
on reset. UI pref keys (`task-tree-tab`, `task-tree-taskwood`,
`task-tree-dev`, `task-tree-wind`, `task-tree-particles`,
`task-tree-branch-mesh`) are local-only; pre-rebrand `spirit-bonsai-*`
keys are read once as fallback, then migrated.

## Hosting (web-only)

Task Tree is a static Vite build (`npm run build` → `dist/`) with a
relative `base`, so it can be served from any static host and any path.
It deploys to **GitHub Pages** from `main` via
`.github/workflows/pages.yml`. That needs a one-time setup: Settings → Pages →
Source: "GitHub Actions".

Installability comes from the PWA manifest
(`public/manifest.webmanifest` — "Add to Home Screen"). Production builds
also register a generated service worker (`dist/sw.js`, see
`src/pwa/service-worker.ts`) that precaches the app, so it loads offline
after the first visit. A new version takes over once every old tab is
closed. Reminders and the
reminder poller run only while the tab is open; there is no background
process, tray icon, or auto-updater (the former Tauri shell was removed —
see the `archive/cultivation-system` branch era docs for history).

## Docs

- [`task-tree`](docs/task-tree.md) · [`task-system`](docs/task-system.md) ·
  [`features`](docs/features.md)
- Reference: [`art-style`](docs/art-style.md) · [`roadmap`](docs/roadmap.md) ·
  [`technical`](docs/technical.md)
- Archive: [`cultivation game`](docs/archive/cultivation/README.md)
