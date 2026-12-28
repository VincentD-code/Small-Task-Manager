# CLAUDE.md — Hourwood

Local-first web app: completing real tasks roots rainbow fruits on a
procedural pixel tree (Seed → World Tree at 100 growth points).
Seasons archive the tree to the Grove. Pivoted (2026-10) from a cultivation
game, now archived on `archive/cultivation-system` / tag `spirit-bonsai-final`.
Web-only (the Tauri shell was removed).

## Commands

```bash
npm run dev        # Vite dev server (Dev tab auto-enabled)
npm run check      # lint + typecheck + test + build: run before every commit
npm run lint       # oxlint (correctness + suspicious + jsx-a11y)
npm run typecheck  # tsc -b
npm test           # vitest run (jsdom)
npm run test:tz    # the suite in UTC, Berlin, Los Angeles, Auckland
node scripts/make-icon.mjs  # redraw the app icon (all sizes) in public/
npm run build      # tsc -b && vite build -> dist/
```

CI (`.github/workflows/ci.yml`) runs lint → typecheck → build, tests in four
time zones, then deploys `main` to GitHub Pages. **All checks must stay
green before a commit.** As of 2026-12-28: 641/641 tests pass, and lint, typecheck
and build are clean.

## Architecture

Full map: `docs/engineering/architecture.md`. Docs index: `docs/README.md`.

| Path | What |
|---|---|
| `src/app/` | Shell, boot, `TaskScheduler` (repeats + reminders, any tab), `UnlockWatcher`, `FocusSessionBar`, `effects.ts` (events → sound/particles/toasts) |
| `src/domain/` | Pure rules: types, `dates` (local day keys), `recurrence`, `difficulty-spectrum` (+ stage names), `sanitize`, task dates/fields/import, achievements, stats, species and background unlocks |
| `src/state/` | Four `zustand/persist` stores, **schema v26**, `actions.ts` (completeTask, startSeason …), `focus-session.ts`, `window-sync.ts`, `hooks.ts` |
| `src/engine/` | Seeded tree: `pixel/` (recipes, skeleton, pose, wind, motion, fruits, raster, still, `scenery/` backgrounds), `fruits.ts` (growth curve), `timelapse.ts`, `rng.ts` |
| `src/features/` | `tasks/`, `focus/`, `tree/`, `stats/`, `settings/`, `guide/`, `dev/` screens |
| `src/platform/` | `storage.ts` (every key + `safeStorage`), `flags.ts`, `events.ts`, `sound.ts`, `pwa/` |
| `src/ui/` | `ConfirmDialog`, `Toaster` + `toast-store`, `styles.ts` |

## Conventions

- **Engine code stays pure and deterministic** (seeded) and never reads
  storage; switches arrive as arguments. Every view (live, Grove,
  time-lapse, pictures) draws through `pixel/raster.ts`.
- **Domain code is pure**: no React, storage or engine imports.
- **Days are local.** Use `domain/dates.ts` for every day key; never
  `toISOString().slice(0, 10)`.
- **Every localStorage key is registered** in `platform/storage.ts`
  (a test enforces it), so Backup/Restore/Reset can't miss one.
- Cross-store changes go through `state/actions.ts`; effects (sound,
  particles, toasts) subscribe to `platform/events.ts`.
- Every derivation has a hard cap (`MAX_PIXEL_SEGMENTS`,
  `MAX_PIXEL_CLUMPS`, `MAX_PIXEL_FRUITS`, `MAX_TREE_PARTICLES`, …). New mark types need a cap and a test.
- Persisted shape changes need a **version bump + `migrate` + sanitizer +
  test**. Never break old saves (legacy species ids and pre-rebrand
  `spirit-bonsai-*` keys must still load).
- Component files export only components (fast-refresh rule). Put shared
  helpers in `src/domain/`, `src/platform/` or `src/ui/`.
- The page has a strict CSP (no `unsafe-eval`). Check that new libraries
  work under it.
- Larger workstreams keep a **resumable session log** in
  `docs/sessions/<topic>-session.md` (Goal / Baseline / Ranked plan / Process log /
  Current status). Update it after each increment. Commits are small,
  one item each, with imperative subjects.
- User-visible change → bump `package.json` version + `CHANGELOG.md` entry.
- Update `docs/product/roadmap.md` checkboxes and the relevant doc when a feature lands.

## Decisions log

- 2026-12-06 — **Branches:** the default branch is `main` (renamed from `True`).
  The stale July `main` line was deleted, and `alternative` was folded into
  the new `main`. There is no `gh` CLI on this machine, so the workflow is:
  small green commits straight on `main`, pushed, with CI as the gate.
- 2026-12-06 — **Hosting:** GitHub Pages, serverless, deployed by GitHub
  Actions from `main`.
- 2026-12-06 — **Species:** species are unlocked through milestones, not
  picked freely. See `domain/species-unlocks.ts`.
- 2026-12-06 — **Scope:** steps 0–6 run autonomously. Step 7 (online) stays
  out of scope.
- 2026-12-23 — **Task import:** import is merge-only, keyed by
  `externalId`; Restore stays whole-store. Completion is never imported.
  The importer stays neutral about difficulty, even though the study plan
  (763 pts) overshoots World Tree (100) by about New Year. The user
  archives a season after each exam instead. Spec and log:
  `docs/briefs/task-import-brief.md`, `docs/sessions/task-import-session.md`.

- 2026-12-23 — **Overhaul:** the user ticked every error, organisation item
  and most improvements in `docs/sessions/overhaul-review.md`, and
  delegated code quality, testing and tooling (decisions recorded there:
  no noUncheckedIndexedAccess, no Playwright/visual snapshots/coverage gate
  or pre-commit hook for now; TZ matrix, stricter lint, Dependabot,
  version + changelog yes). Wild ideas are parked in
  `docs/product/wild-ideas.md`. Progress: `docs/sessions/overhaul-session.md`.
- 2026-12-23 — **Growth balance (I-G1):** overflow carry, not a daily
  cap (a cap would punish productive days). Points past World Tree start
  the next season, capped at 16 (stage 4); `carryPoints`, schema v10.
- 2026-12-23 — **Pixel tree:** the user wants the tree rebuilt as a
  procedural pixel tree that grows organically (no stage jumps) with
  spring-based wind. Decided: fine-ish (~200 px tall buffer), Grove
  regrown in the new style, Taskwood kept, own spring skeleton (no physics
  engine), one CPU pixel renderer for all views, Pixi removed at the end.
  Old style archived on `archive/pixi-tree` / tag `pixi-tree-final`
  (v0.7.0). Plan: `docs/briefs/pixel-tree-brief.md`.
- 2026-12-24 — **Tree data (v13):** besides species and seed, the live tree
  keeps `grownPoints` (only rises), so "the tree never shrinks" survives
  un-completing; archives also keep `carry`, so fruits stay on the branch
  they had live.
- 2026-12-24 — **Ground and backgrounds (v0.9.0, schema v14):** the user
  declined a root *system*, but wanted the trunk merged into real ground
  and many unlockable backgrounds. Scenes are code-painted recipes in
  `engine/pixel/scenery/` (no image assets); milestones in
  `domain/scene-unlocks.ts`. Archived seasons keep their background.
- 2026-12-23 — **Species recipes** live in the engine
  (`pixel/recipes.ts`, with the legacy ids); unlock
  rules and display names stay in `domain/species-unlocks.ts`; a test keeps
  the id lists in step.
- 2026-12-27 — **Reliability (v0.9.1, schema v15):** open windows share
  saves over a BroadcastChannel (`state/window-sync.ts`); every load is
  repaired through `merge`; data from a newer version makes the stores
  read-only instead of being overwritten.
- 2026-12-27 — **Lint:** the React Compiler rules of newer oxlint (`refs`,
  `purity`, `set-state-in-effect`, `immutability`,
  `exhaustive-effect-dependencies`) are off: the app doesn't use the
  compiler, and the canvas frame loop reads a ref on purpose.
- 2026-12-27 — **Dependencies:** Dependabot groups minor and patch updates;
  each major version comes as its own PR.
  Majors done the same day: Actions, TypeScript 7, Vitest 5 + jest-dom 8
  (these two only work together). Later that day: Node 26 here and in CI,
  `@types/node` 26 (keep all three in step) and jsdom 31.
- 2026-12-27 — **Grove (v0.10.1, schema v16):** seasons past the newest 12
  keep their tree data and are drawn on request. Never drop a season's seed.
- 2026-12-27 — **Focus mode (W3, v0.10.0):** gentle rules. Leaving the
  window never pauses or punishes (studying needs PDFs); a session runs on
  the task's own timer; the bud becomes the task's fruit in the same place.
  "Focus session" is this; "today's focus" is the three daily picks.
- 2026-12-27 — **"Study with" (v0.11.0, schema v17):** links per task and
  per category, in the task store. Only the address types allowed in
  `domain/study-links.ts` get in, also on load.

- 2026-12-27 — **Focus tab (v0.12.0):** the user wants focus as its own tab
  with a free choice of time, tied to how long the task takes. A session
  defaults to estimate minus tracked time (whole estimate for repeating
  tasks), from every entry point; the usual length is only the fallback.
  Every session still belongs to a task (the tab can create one), and the
  estimate changes only when the user presses the button.

- 2026-12-28 — **Google Tasks (v0.13.0):** the user asked for a sync and
  chose the browser-only version (own OAuth client ID, no server). Tasks come
  in, only ticks go out, nothing is deleted on either side, and tasks done in
  Google need a confirm before they grow fruits. The CSP allows Google's
  sign-in script and Tasks API for this; the token stays in memory.

- 2026-12-28 — **Name (v0.14.0):** the user renamed the app from Task Tree to
  Hourwood. Only the visible name changed. Keep the repo name, the Pages URL
  (saves and the Google client ID are tied to it), the `task-tree-*` keys,
  the `TaskTree` database, the backup `app: 'task-tree'` tag and the
  `task-tree-tasks` format: old saves and files depend on them.
- 2026-12-28 — **Redesign (v0.15.0):** the user wanted the page "neat, hidden
  and animated" and themed around trees and time. The live tree is the
  backdrop of every tab; controls hide (`.quiet`, `.drawer` in `index.css`)
  but stay reachable by keyboard and visible on touch. Dialogs portal to
  `body`, because glass panels trap `position: fixed`.
- 2026-12-28 — **Board (v0.15.0, schema v18):** `Task.doing` is the only new
  state; Harvest goes through `completeTask`, categories stand in for
  Google's lists.
- 2026-12-28 — **Google Calendar (v0.15.0):** writes only to a calendar the
  app made (`calendar.app.created`); the user's own calendars are read-only.
  Events are never turned into tasks and never saved.
- 2026-12-28 — **Several boards (v0.18.0, schema v19):** a board is a named
  set of tasks (`Task.boardId`), not a second tree; one tree stays the reward.
- 2026-12-28 — **Suggested times (v0.18.0):** always visible and easy to turn
  down, the user's own times first; no match means no time (review E19).
- 2026-12-28 — **Theme:** pictures must carry meaning (plant = progress, fruit =
  finished, sky = time of day), never only decorate.
- 2026-12-28 — **Growth by time (v0.19.0, schema v20):** the user wants growth
  to scale with difficulty and the time a task takes. Difficulty × √hours,
  factor 0.5–3 (`domain/growth.ts`); tracked time before the estimate, no time
  = factor 1. Not applied to old fruits, so no tree changes size.
- 2026-12-28 — **Categories (v0.19.0):** still just text on the task; the
  `categories` list only keeps order and empty ones. Rename and delete go
  through `state/actions.ts` and are undoable.
- 2026-12-28 — **Steps (v0.20.0, schema v21):** the user wants long tasks
  split into subtasks that each give part of the points. Derived from the
  ticks (`stepGrowth`), never stored as a sum; the total stays the task's
  worth, and a step counts in one season only.
- 2026-12-28 — **Sun and moon (v0.21.0):** they stand for the user's get-up and
  sleep times, not the astronomical ones (no location needed); one pair of
  times drives the calendar and the tree's Auto sky.
- 2026-12-28 — **Movable categories (v0.22.0, schema v22):** a category moves to
  a board with its tasks, and columns can be stacked. One order and stacking for
  all boards; the category itself stays text on the task.
- 2026-12-28 — **Active and inactive (v0.23.0, schema v23):** inactive = set
  aside (`Task.paused`) or a repeating task waiting for its next round. Use
  `isActive`, not `!isCompleted`, for "to do now". Clear never removes a
  waiting repeating task.
- 2026-12-28 — **Weekly repeats (v0.24.0, schema v24):** chosen weekdays, else the
  due date's weekday, else once per calendar week (Monday first, reset at the
  end of Sunday). Unfinished rounds are never reset.
- 2026-12-28 — **Times:** format every time with `domain/clock.ts` and `useClock`;
  24-hour is the default.
- 2026-12-28 — **Shrinking (v0.24.1):** the user wants deleting a finished task to
  take its fruit and growth back. `shrinkBy`, only through `deleteWithGrowth`;
  everywhere else the tree still never shrinks.
- 2026-12-28 — **Task bank (v0.26.0, schema v25):** saved on completion, once per
  name, and kept after the task is cleared; older work is read from fruits.
- 2026-12-28 — **One way in (v0.27.0, schema v26):** every place that takes a new
  task uses `use-task-entry.ts`; every typed name goes through
  `domain/typed-details.ts`; time spent is `roundSeconds`, "when is it due" is
  `nextDueDay`, dated things are `dueItems`. Extend these, don't write a second one.
  Steps have optional details and are called "steps" in the UI.
- 2026-12-28 — **Help and tour (v0.28.0):** the tour points at real elements by
  `data-tour`. A moved or renamed feature needs its stop and Help text updated.
- 2026-12-28 — **Calendar files (v0.29.0):** Apple has no browser sign-in for
  calendars, so the user chose .ics import over a server. Read-only, replaced by
  name, never in backups. ical.js (MPL-2.0) is the one runtime library besides
  React and Zustand; import `domain/ics.ts` only dynamically.
- 2026-12-28 — **Import and boards (v0.30.0):** the import fills an empty board
  from the file's `board` name or the category's board, and never moves a
  placed task. The format stays v1.
- 2026-12-28 — **Season names (v0.30.0):** a season's name is its `goal.name`
  (no new field). Every season can be renamed, past ones through `renameSeason`.
- 2026-12-28 — **Import with an AI (v0.31.0):** the app only gives text to copy
  and reads the answer; it never talks to an AI itself. Keep
  `domain/ai-import.ts` in step with the import format.

## Working notes

- One item per commit, imperative subject, straight on `main`, pushed once
  `npm run check` passes.
- Check visual changes in Chrome on a dev server (port **5199**,
  `npx vite --port 5199 --strictPort`) or a production preview (port
  **5198**). Never use the user's real profile. Stop the server and close
  the tab when done.
- Release: bump both version spots in `package-lock.json` too, date the
  `CHANGELOG.md` entry, tick the roadmap, update the test count above.

## What's next

Everything planned so far is done; the finished steps 0–12 are in
`docs/sessions/completed-steps.md`. Open:

- [ ] Try the Google Calendar sync with a real account (tests use a fake Google;
      Tasks sync is confirmed by the user).
- [ ] Re-check offline on the live Pages URL.
- [ ] Look at the streak ring once a real multi-day streak exists.
- [ ] **"Study with", steps 2 and 3:** PDFs on the computer, then a floating
      timer (step 1, links, is in v0.11.0). Plan and open questions:
      `docs/briefs/study-with-brief.md`.
- [ ] No automated test covers the live canvas or real IndexedDB; ask the
      user before adding a browser test tool.
- [ ] Ask the user what comes next from `docs/product/next-ideas.md`.
- [ ] Ask the user which wild idea (`docs/product/wild-ideas.md`) is next.
      Online features (roadmap Phase 5) stay out of scope unless asked for.
