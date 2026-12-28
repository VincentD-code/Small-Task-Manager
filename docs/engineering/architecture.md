# Architecture

How Hourwood is built today. Product rules are in `docs/product/`; what
is saved and how is in [data-and-storage.md](data-and-storage.md).

## Platform

A static, local-first web app: React 19, TypeScript, Vite, Tailwind v4 and
Zustand 5; the tree is drawn on a plain 2D canvas. No server. GitHub Pages serves the build
(`.github/workflows/ci.yml` deploys `main` after lint, typecheck, build and
tests in four time zones pass). A generated service worker
(`src/platform/pwa/service-worker.ts` → `dist/sw.js`) precaches the app so
it opens offline. The manifest makes it installable (`launch_handler`
focus-existing, shortcuts, `.json` file handler); `platform/pwa/install.ts`
keeps the install prompt and asks for persistent storage, and
`platform/pwa/launch.ts` turns shortcut URLs and opened files into
take-once intents for the shell, quick add and Import tasks. The page has a
strict CSP (no `unsafe-eval`); the only outside addresses it allows are
Google's, for the optional Tasks and Calendar sync (`platform/google.ts`,
`platform/google-calendar.ts`).

`features/tree/Backdrop.tsx` draws the live tree behind every tab but Tree,
at 30 frames a second. Weather is one small canvas (`WeatherLayer`): an
animated element per flake under the glass panels cost most of the frame.

## Source layout (`src/`)

Grouped by feature; dependencies point downward only
(`app → features → state → engine/domain`, `platform` and `ui` beside them).

| Folder | What lives there | Rules |
|---|---|---|
| `app/` | Shell (`App.tsx`, tabs, header), boot (`main.tsx`), app-wide watchers: `TaskScheduler` (repeats + reminders), `UnlockWatcher` (species + achievements), `FocusSessionBar` (the running session; its clock is `useFocusClock` in `state/focus-session.ts`), `effects.ts` (event → sound, toasts), `ChunkErrorBoundary` | Wires things together; little logic |
| `domain/` | Pure rules: `types`, `dates` (local day keys), `recurrence`, `difficulty-spectrum` (+ stage names), `sanitize` (repair helpers), `task-dates`, `task-fields`, `task-import`, `achievements`, `stats`, `species-unlocks` | No React, storage or engine imports |
| `state/` | Zustand stores (`taskStore`, `fruitStore`, `treeGrowthStore`, `achievementStore`), `persist.ts` (schema version, storage), `actions.ts` (completeTask, uncompleteTask, startSeason …), `hooks.ts` (`useHistory`) | Cross-store changes go through `actions.ts` |
| `engine/` | Deterministic tree: `pixel/` (species recipes, skeleton generator, pose, wind, motion, fruit anchors, rasterizer, stills, `scenery/` (backgrounds); see [art-style.md](../product/art-style.md#tree-rendering)), `fruits.ts` (growth curve), `timelapse.ts`, `picture-layout.ts`, `rng.ts` | Pure and seeded; never reads storage (switches come in as arguments) |
| `features/` | Screens: `tasks/` (list, row, form, fields, quick add, filters, plan strip, calendar, import/export), `focus/` (Focus tab, session buttons), `tree/` (live view, Grove, species picker, season dialog), `stats/` (charts, achievements), `settings/` (sound, tree switches, data, app), `guide/` (Help, tour), `dev/` (Dev tab) | Components only (fast-refresh rule) |
| `platform/` | Browser glue: `storage.ts` (key registry + `safeStorage`), `durable.ts` + `idb.ts` (stores in IndexedDB), `backup.ts`, `flags.ts` (prefs), `events.ts` (typed event bus), `sound.ts` (Web Audio), `pixel-paint.ts` + `tree-picture.ts` (stills to canvas and PNG), `devmode.ts`, `pwa/` | The only place that touches localStorage, audio and the service worker |
| `ui/` | Shared kit: `ConfirmDialog`, `Toaster` + `toast-store` (one corner; polite/assertive regions), `NotificationHistory` (header bell: last 20 this session), `menu-keys` (ARIA menu keyboard), `styles.ts` class constants | Reused by every feature |

## Flow of a completion

1. The checkbox calls `toggleTaskCompletion(id)` (`state/actions.ts`).
2. `completeTask` marks the task done (local-day streak), roots one fruit,
   and grows the season's tree to the stage its points earn.
3. It emits `fruit-rooted`; `app/effects.ts` shows a toast, plays the
   chime. The Tree tab grows the tree and roots the fruit when next shown.
4. `UnlockWatcher` sees the new history and records species and
   achievements, emitting `unlocked` for toasts.

The Dev tab uses the same actions, so simulations follow real rules.

## Scheduler

`app/TaskScheduler.tsx` runs on any tab: on load, at local midnight, on
window focus and every minute it brings back repeating tasks
(`domain/recurrence.ts`) and fires due reminders as toasts. Nothing runs
while the app is closed.

## Testing

Vitest + Testing Library on jsdom (`npm test`); `vitest.setup.ts` adds
jest-dom and a quiet canvas stub. Pure modules have unit tests next to
them; components have behaviour tests; the engine has determinism, cap and
monotonic-growth tests. `npm run test:tz` runs the suite in UTC,
Europe/Berlin, America/Los_Angeles and Pacific/Auckland (CI does the same).
`npm run check` runs lint, typecheck, tests and build.

## Future

Cloud sync, accounts and sharing would need a backend; none exists and
none is planned (see the roadmap).

## Theming

The UI is written in dark-theme Tailwind classes. `platform/theme.ts`
sets `<html data-theme="light|dark">` from the `task-tree-theme` pref
(absent = follow the system) before anything renders, and
`app/theme-light.css` (generated from Tailwind's palette) redefines the
palette variables for light: neutrals mirror fully, accents mirror except
500–700 (solid fills under white text). Text on a fixed colour (spectrum
chips) uses `text-black`/`text-white`, which no theme remaps. The tree's
backgrounds are the same in both themes. Chart colours are
`--chart-*` variables in `index.css`.
