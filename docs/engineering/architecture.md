# Technical Recommendations

## Platform Strategy

Web-first. Task Tree is a static Vite build served from any static host;
installability comes from the PWA manifest ("Add to Home Screen"). No
desktop shell, background process, or auto-updater — the former Tauri app
was removed. Reminders poll in the foreground while the tab is open.

---

## Frontend

| Technology | Purpose |
|---|---|
| TypeScript | Strong typing as the project grows |
| React | UI framework |
| Tailwind CSS | Styling |

### State Management

Local-first with **Zustand 5** (`zustand/persist`, versioned `localStorage`
keys + `migrate` + `partialize`): tasks, task fruits, tree growth, streaks.
JSON backup export/import lives in the app header. A future cloud sync
would add a server/API layer then — none exists today.

---

## Distribution

Static hosting of `dist/` (any static host) + `public/manifest.webmanifest`
for installability. CI runs lint, typecheck, tests, and build on web
runners only.

---

## Procedural Tree Rendering

The core visual feature — a living, growing tree with rainbow task fruits, particles, and glowing effects — requires more than DOM/CSS.

| Option | Use Case |
|---|---|
| **PixiJS** (recommended) | 2D canvas, lightweight, mature library. Handles branch growth animation, leaf rendering, fruit glow, and particle effects. |
| Three.js | 3D rendering if desired, but adds significant complexity for what is primarily a 2D bonsai-style view. |
| Raw Canvas API | Simpler but requires more manual work for particle systems and animation loops. |

**PixiJS is the recommendation.** A small particle system module within PixiJS handles completion bursts and ambient motes.

### Animation

| Layer | Tool |
|---|---|
| UI animations (menus, modals, transitions) | CSS + Tailwind transitions |
| Canvas animations (tree growth, fruit glow, particles) | PixiJS built-in ticker |

---

## Backend

Initially, **no server needed.** Everything stored locally for offline use.

When cloud sync or multiplayer features are desired later:
- REST or GraphQL API
- PostgreSQL database
- User authentication

---

## Database

Local-first, no server:

- **Today:** versioned `localStorage` via `zustand/persist`
  (`task-store`, `tree-growth-store`, `fruit-store`, schema v5) + JSON
  backup export/import in the header.
- **If it outgrows localStorage:** IndexedDB (via `idb` or Dexie) —
  same document shape, no sidecar needed.

### Data model grows to include:
- Tasks (categories, difficulty, streaks, subtasks)
- Task fruits (one per completion: task ref, difficulty, timestamp)
- Tree data (nodes, attraction points, growth stage, season)
- Grove archive (past seasons with fruit snapshots, capped at 12)

---

## Game Loop / Scheduler

Streak tracking and event-driven tree progression do not need a full game engine. A lightweight **event system** suffices:

- Check and update on app open
- Run lightweight interval checks while the app is active
- Use React effects to trigger state updates on schedule

No external game loop library is needed.

---

## Testing

The game logic is the most important thing to test: fruit derivation, growth-curve mapping, season archiving, streak edge cases.

| Tool | Purpose |
|---|---|
| **Vitest** | Unit testing core game logic (fast, Vite-native) |
| React Testing Library | Component tests (tooltip wiring, Taskwood flag) |

Game logic functions (fruit derivation, growth stages, season archiving, due/reminder helpers) should be pure functions extracted from React components so they can be unit-tested in isolation. `vitest.config.ts` needs a `setupFiles` entry for `jest-dom` before component assertions grow.

---

## Recommended Stack Summary

```
TypeScript + React + Tailwind
├── State: Zustand 5 (persist, localStorage, schema v5)
├── Rendering: PixiJS (procedural tree & particles)
├── Animation: CSS/Tailwind (UI) + PixiJS ticker (canvas)
├── Distribution: static host + PWA manifest
├── Database: localStorage today, IndexedDB if it outgrows it
├── Scheduler: foreground interval pollers (reminders, repeats)
└── Testing: Vitest (logic) + React Testing Library (components)
```
