# Technical Recommendations

## Platform Strategy

Desktop-first, mobile later. Desktop is ideal for task management during work/study and allows faster iteration. A mobile companion app can follow once core gameplay is polished.

---

## Frontend

| Technology | Purpose |
|---|---|
| TypeScript | Strong typing as the project grows |
| React | UI framework |
| Tailwind CSS | Styling |

### State Management

The app has two distinct state layers:

- **Server/API state**: Handled by **React Query** (future cloud sync)
- **Local game state**: Handled by **Zustand** or **Jotai** — this covers the dantian, elemental qi inventory (54 types), tree stats, active mutations, rebirth progress, and streak data. These are all interconnected local values that React Query is not designed for.

---

## Desktop App

| Option | Pros | Cons |
|---|---|---|
| Electron | Ecosystem, simplicity | Larger installer, more RAM |
| **Tauri** (recommended) | **Small installer, low RAM, good performance** | Smaller ecosystem |

Tauri remains the recommended choice. It handles WebGL and canvas rendering without issue, so the procedural tree system runs smoothly.

---

## Procedural Tree Rendering

The core visual feature — a living, growing tree with mutations, particles, and glowing effects — requires more than DOM/CSS.

| Option | Use Case |
|---|---|
| **PixiJS** (recommended) | 2D canvas, lightweight, mature library. Handles branch growth algorithm, leaf rendering, particle effects for qi types, and mutation visual overrides. |
| Three.js | 3D rendering if desired, but adds significant complexity for what is primarily a 2D bonsai-style view. |
| Raw Canvas API | Simpler but requires more manual work for particle systems and animation loops. |

**PixiJS is the recommendation.** A small particle system module within PixiJS handles qi effects, breakthrough animations, and mutation transitions.

### Animation

| Layer | Tool |
|---|---|
| UI animations (menus, modals, transitions) | Framer Motion |
| Canvas animations (tree growth, qi particles, mutations) | PixiJS built-in ticker |

---

## Backend

Initially, **no server needed.** Everything stored locally for offline use.

When cloud sync or multiplayer features are desired later:
- REST or GraphQL API
- PostgreSQL database
- User authentication

---

## Database

For local storage:

| Option | Notes |
|---|---|
| **SQLite** (recommended) | Robust, reliable, fits relational data well. Accessed via `tauri-plugin-sql` or `better-sqlite3` as a Tauri sidecar. |
| IndexedDB | Web-first alternative, less suitable for the complex relational queries the game logic requires. |

### Data model grows to include:
- Tasks (categories, difficulty, streaks, subtasks)
- Cultivation progress (realm rank, sub-level, dantian capacity)
- Elemental Qi inventory (54 types with accumulated amounts)
- Tree data (species, active mutations, base stats, current cap)
- Rebirth history (past trees, spirit essence earned and spent)
- Stat upgrade levels (9 upgradeable tree stats)
- Collection progress (species, mutations, qi types, achievements)

All of this fits naturally into SQLite relational tables.

---

## Game Loop / Scheduler

Streak tracking, daily events, and timed tree progression do not need a full game engine. A lightweight **tick system** suffices:

- Check and update on app open
- Run lightweight interval checks while the app is active
- Use React effects to trigger state updates on schedule

No external game loop library is needed.

---

## Testing

The game logic is the most important thing to test: qi formulas, mutation roll probabilities, rebirth calculations, streak edge cases.

| Tool | Purpose |
|---|---|
| **Vitest** | Unit testing core game logic (fast, Vite-native) |
| React Testing Library | Component tests if needed later |

Game logic functions (formulas, roll systems, stat calculations) should be pure functions extracted from React components so they can be unit-tested in isolation.

---

## Recommended Stack Summary

```
TypeScript + React + Tailwind
├── State: Zustand (game state) + React Query (future API)
├── Rendering: PixiJS (procedural tree & particles)
├── Animation: Framer Motion (UI) + PixiJS ticker (canvas)
├── Desktop: Tauri
├── Database: SQLite (tauri-plugin-sql)
├── Scheduler: Custom tick system
└── Testing: Vitest (logic) + React Testing Library (components)
```
