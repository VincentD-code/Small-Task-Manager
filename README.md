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

See [`task-tree`](docs/product/task-tree.md) for the full loop,
[`tasks`](docs/product/tasks.md) for tasks, streaks, and reminders.

## Quick start

```bash
npm install
npm run dev        # Vite dev server (Dev tab on)
npm run check      # lint + typecheck + tests + build (run before committing)
npm test           # tests only
npm run test:tz    # tests in four time zones
```

## Developer mode

A **Dev** tab (simulated completions, growth tools, pixel tree lab) appears in
dev builds (`npm run dev`). In production builds, opt in from the
devtools console with `localStorage.setItem('task-tree-dev','1')` and
reload.

## Project layout

Code in `src/` is grouped by feature: `app/` (shell, scheduler, effects),
`domain/` (pure rules), `state/` (stores and game actions), `engine/`
(the procedural pixel tree), `features/` (tasks, tree, stats,
dev screens), `platform/` (storage, sound, PWA) and `ui/` (shared kit).
Details: [`docs/engineering/architecture.md`](docs/engineering/architecture.md).

## Data

Everything stays on your device: four stores (schema v17) in IndexedDB,
plus a few preferences in `localStorage`. **Settings → Data** has
**Backup** (download everything as a JSON file), **Restore** (from a file
or an automatic daily snapshot), **Import / Export tasks** (task lists) and
**Reset**. Optionally, **Settings → Google Tasks** syncs with your Google
Tasks ([setup](docs/google-tasks-setup.md)). See
[`docs/engineering/data-and-storage.md`](docs/engineering/data-and-storage.md).

## Hosting

A static build with a relative `base`, deployed to **GitHub Pages** by
`.github/workflows/ci.yml` after every green push to `main`
(https://vincentd-code.github.io/Small-Task-Manager/). A service worker
precaches the app, so it opens offline after the first visit; a new
version shows a "Reload" notice (it also takes over once every old tab
is closed). Reminders fire only while
the app is open.

## Install as a desktop app

Open the live site in Chrome or Edge and press **Install app** in the
header or in Settings (or the install icon in the address bar). Task Tree then has its own
window and a desktop/Start-menu icon, opens offline, and keeps everything
between launches: data is saved on every change, and the browser is asked
never to evict it. Opening it again focuses the open window. Right-click
the icon for **New task** and **Tree** shortcuts; "Open with → Task Tree"
on a `.json` task list imports it. The version is shown under the title;
changes are in [`CHANGELOG.md`](CHANGELOG.md).

## Docs

Start at [`docs/README.md`](docs/README.md). The main ones:
[the game](docs/product/task-tree.md) · [tasks](docs/product/tasks.md) ·
[architecture](docs/engineering/architecture.md) ·
[data and storage](docs/engineering/data-and-storage.md) ·
[roadmap](docs/product/roadmap.md).
