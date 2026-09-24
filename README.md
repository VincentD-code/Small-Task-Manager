# Spirit Bonsai

Complete real-life tasks to cultivate a procedural spirit tree. Earn Qi, break through cultivation realms, gather 54 elemental Qi types, roll mutations on rebirth, and climb from Mortal Seed to World Tree.

## Gameplay loop

Create tasks → complete them → gain Qi + elemental Qi drops → fill the dantian → breakthrough → grow the tree → hit the realm cap → rebirth (keep permanent upgrades, raise the cap, roll a mutation from Qi history) → repeat. See [`docs/gameplay-loop.md`](docs/gameplay-loop.md).

## Quick start

```bash
npm install
npm run dev        # Vite dev server
npm run test       # vitest (100+ tests)
npm run typecheck  # tsc -b
npm run lint       # oxlint
npm run build      # tsc -b && vite build
```

## Developer mode

A **Dev** tab (energy cheats, simulated task completions, tree/collection/time controls, live state inspector) appears automatically in dev builds (`npm run dev`). In production builds, opt in from the devtools console with `localStorage.setItem('spirit-bonsai-dev','1')` + reload. Every cheat calls the real store actions, and a red DEV badge marks tainted state — wipe before real play.

## Project structure

- `src/types/` — domain types (`RealmRank` brand, `TaskUpdate`, `MutationId`, `EventEffect`)
- `src/lib/` — static data: 54 Qi types, 14 species, realms, events, mutation visuals
- `src/engine/` — pure game math + procedural tree growth (seeded space-colonization algorithm) + Pixi.js renderer
- `src/store/` — 8 versioned `zustand/persist` stores + atomic `performRebirthTransaction()`
- `src/components/` — tasks, dashboard, Pixi tree view (lazy-loaded), collections, rebirth, events, enlightenment, Qi inventory
- `docs/` — design docs (`cultivation-system`, `rebirth-system`, `task-system`, `roadmap`, …) plus `reference/python-prototype/` (archived Pygame experiment)

## Tech

React 19 + TypeScript + Vite + Tailwind v4 + Zustand 5 + Pixi.js 8. Local-first: all progress persists in `localStorage` under versioned keys (`*-store`, currently v2 with `migrate` + `partialize`). Export/import a JSON backup from the header before resetting.

## Desktop (Windows)

Native app via Tauri 2 (`src-tauri/`): NSIS installer, tray icon, startup toggle, notifications, single-instance, signed auto-updates. Setup, terminal troubleshooting, and the release process are documented in [`docs/desktop-app.md`](docs/desktop-app.md).

## Docs

- Gameplay: [`gameplay-loop`](docs/gameplay-loop.md) · [`cultivation-system`](docs/cultivation-system.md) · [`rebirth-system`](docs/rebirth-system.md) · [`task-system`](docs/task-system.md) · [`features`](docs/features.md)
- Reference: [`cultivation-realms-reference`](docs/cultivation-realms-reference.md) · [`plant-anatomy`](docs/plant-anatomy.md) · [`art-style`](docs/art-style.md) · [`roadmap`](docs/roadmap.md) · [`technical`](docs/technical.md)
