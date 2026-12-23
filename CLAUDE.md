# CLAUDE.md — Task Tree

Local-first web app: completing real tasks roots rainbow fruits on a
procedurally grown Pixi.js tree (Seed → World Tree at 100 growth points).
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
npm run build      # tsc -b && vite build -> dist/
```

CI (`.github/workflows/ci.yml`) runs lint → typecheck → build, tests in four
time zones, then deploys `main` to GitHub Pages. **All checks must stay
green before a commit.** As of 2026-12-23: 431/431 tests pass, and lint,
typecheck and build are clean.

## Architecture

Full map: `docs/engineering/architecture.md`. Docs index: `docs/README.md`.

| Path | What |
|---|---|
| `src/app/` | Shell, boot, `TaskScheduler` (repeats + reminders, any tab), `UnlockWatcher`, `effects.ts` (events → sound/particles/toasts) |
| `src/domain/` | Pure rules: types, `dates` (local day keys), `recurrence`, `difficulty-spectrum` (+ stage names), `sanitize`, task dates/fields/import, achievements, stats, species unlocks |
| `src/state/` | Four `zustand/persist` stores, **schema v12**, `actions.ts` (completeTask, startSeason …), `hooks.ts` |
| `src/engine/` | Seeded tree: `growth/` (incl. `species-registry.ts`, one entry per species), `foliage/`, `render/` (Pixi + Grove `thumbnail`), `fruits.ts`; facades `tree-growth.ts`, `tree-renderer.ts` |
| `src/features/` | `tasks/`, `tree/`, `stats/`, `dev/` screens |
| `src/platform/` | `storage.ts` (every key + `safeStorage`), `flags.ts`, `events.ts`, `sound.ts`, `pwa/` |
| `src/ui/` | `ConfirmDialog`, `Toaster` + `toast-store`, `styles.ts` |

## Conventions

- **Engine code stays pure and deterministic** (seeded) and never reads
  storage; switches arrive via `engine/render/options.ts`. The live view
  and the Grove thumbnail share the same derivations; keep them in parity
  (`render/thumbnail.test.ts`).
- **Domain code is pure**: no React, Pixi, storage or engine imports.
- **Days are local.** Use `domain/dates.ts` for every day key; never
  `toISOString().slice(0, 10)`.
- **Every localStorage key is registered** in `platform/storage.ts`
  (a test enforces it), so Backup/Restore/Reset can't miss one.
- Cross-store changes go through `state/actions.ts`; effects (sound,
  particles, toasts) subscribe to `platform/events.ts`.
- Every derivation has a hard cap (`MAX_CANOPY_BLOBS`, `MAX_LEAF_MARKS`,
  `FOLIAGE_OP_BUDGET`, …). New mark types need a cap and a test.
- Persisted shape changes need a **version bump + `migrate` + sanitizer +
  test**. Never break old saves (legacy species ids and pre-rebrand
  `spirit-bonsai-*` keys must still load).
- Component files export only components (fast-refresh rule). Put shared
  helpers in `src/domain/`, `src/platform/` or `src/ui/`.
- Pixi runs under a strict CSP (no `unsafe-eval`, see commit `4155ecc`).
  Check that new libraries still work under it.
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
  picked freely. Details are in step 3 below as they're designed.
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
- 2026-12-23 — **Species registry** lives in the engine
  (`growth/species-registry.ts`: canopy, colours, leaf, legacy); unlock
  rules and display names stay in `domain/species-unlocks.ts`; a test keeps
  the id lists in step.

## Steps to completion

Effort: **S** ≈ under half a session, **M** ≈ one session, **L** ≈ 2–3 sessions
(one session = one focused Claude Code sitting with tests + docs).

### 0. Housekeeping and ship what exists — S
- [x] Add `repomix-output.xml` to `.gitignore`.
- [x] Fix the 5 TaskFields lint warnings (helpers moved to what is now `src/domain/task-fields.ts`).
- [x] Rename `True` → `main` and push it. Delete the stale `main`. Push the
      `archive/cultivation-system` branch and the `spirit-bonsai-final` tag.
- [x] **User action:** default branch set to `main`, remote `True` deleted
      (confirmed 2026-12-23).

### 1. Archive `order` persistence — S
- [x] `ArchivedTree.nodes[].order` is persisted, and the schema is now v5.
      Older archives get orders from the shared `deriveMissingOrders` (BFS depth).
- [x] `ArchiveThumb` passes `order` through, so thumbnail ambient occlusion
      matches the live view exactly. Tests are in `treeGrowthStore.test.ts`.

### 2. Offline PWA + deploy — S–M
- [x] Service worker: the pure generator `src/platform/pwa/service-worker.ts` is
      emitted as `dist/sw.js` by a Vite plugin in `vite.config.ts`.
      Navigations are network-first with a cached-shell fallback; assets are
      cache-first; there is no `skipWaiting`. It registers in production only
      (`src/platform/pwa/register.ts`). Tests run the generated script against a fake
      worker environment.
- [x] `base: './'` (relative) plus a deploy job in `.github/workflows/ci.yml`
      that runs after every green push to `main`.
- [x] **User action:** Pages enabled and the `github-pages` environment
      allows `main`; live at https://vincentd-code.github.io/Small-Task-Manager/
      (confirmed 2026-12-23).
- [x] Offline verified on a local production build (2026-12-06): with
      `vite preview` stopped, reload and the lazy Tree chunk/Pixi load from
      cache. This found and fixed a bug: hosts send `Vary: Origin`, so module
      requests missed the precache; lookups now use `ignoreVary`. A
      `ChunkErrorBoundary` now contains a failed lazy load instead of blanking
      the app.
- [ ] Re-check offline on the live Pages URL once Pages is enabled.

### 3. More grove species — L (roadmap Phase 2, last open item)
- [x] UX: species are unlocked by milestones, and the player chooses next
      season's tree from the unlocked ones. The ladder is in
      `src/domain/species-unlocks.ts` (pure), with 9 species beyond grove.
- [x] Store: `unlockedSpecies` (only grows, sanitized), `grow(stage)` (keeps
      the season's species), and `startNewSeason(fruits, nextSpecies)`
      (a locked species falls back to grove). UI: `SpeciesPanel.tsx`.
- [x] Visual art pass (2026-12-06, in Chrome at stage 10, live view and Grove
      thumbnail): all 10 read well. Pine and Redwood were reshaped from
      top-heavy puffs into stacked-lobe cones with the leader guided to the tip.

### 4. Statistics — M (Phase 3)
- [x] Pure selectors in `src/domain/stats.ts`: fruits per week (local Monday
      weeks, DST-safe), difficulty histogram, hardest tasks (one per task),
      season summaries, and totals.
- [x] Stats tab (`src/features/stats/`). `BarChart` is a dependency-free
      SVG with a single validated hue (#10b981 on dark), a per-bar
      hover/focus tooltip, a peak-only direct label, and a "Show as table"
      view. Checked visually in Chrome.

### 5. Achievements — M (Phase 3)
- [x] 16 achievements (20 since I-G8) in `src/domain/achievements.ts` (pure, computed from
      history: fruits, difficulty, per-day, active days, streaks, stages,
      seasons, species).
- [x] `achievement-store` (id → unlock date, only grows, sanitized; added to
      backup/reset `STORE_KEYS`). `UnlockWatcher` (mounted in App)
      records species and achievement unlocks from any tab and shows toasts.
      The grid lives in the Stats tab.

### 6. Audio and polish — M (Phase 3)
- [x] Opt-in sound (`src/platform/sound.ts`): synthesized with Web Audio (no
      assets, CSP-safe). The completion chime scales with difficulty; there is
      also an unlock fanfare and a new-season swell. `task-tree-sound` is off by
      default, with a header toggle whose preview chime unlocks audio.
- [x] Mobile/a11y pass at 390px in Chrome: fixed sideways overflow (`<main>`
      lacked `w-full`), the quick-add row wraps, all buttons are at least
      24px touch targets, and every control has an accessible name.
- [x] Bug found in the pass: tasks due *today* showed "Overdue" from
      midnight. `isOverdue`/`dueLabel` now compare local days ("Due today").

### 7. Online features — XL, optional (Phase 4)
Cloud save, multiple devices, friends, garden sharing, seasonal events. This
needs a backend and auth (see `docs/engineering/architecture.md`). **Out of scope unless the
user asks for it.** The JSON export/import already covers manual moves
between devices.

### 8. Task import — M (Phase 5)
- [x] Fixed first: the edit form read due dates/reminders back in UTC, so
      every save moved a task a day earlier east of UTC.
- [x] `Task.externalId` (schema v6), pure parser + planner, `importTasks`,
      header **Import tasks** with a confirm step, estimate chip on rows.
      Checked in Chrome with the 107-task study plan.

### 9. Overhaul — L (2026-12)
- [x] Errors E1–E20 and doc fixes D1–D10 from the review.
- [x] Reorganisation O1–O10 (feature folders, key registry, actions,
      engine splits, species registry, UI kit, docs tree, CI, config).
- [x] Desktop app (I-P1, P3, P4, D1): install button, focus-existing,
      shortcuts, `.json` file handler, persistent storage; v0.2.0 +
      `CHANGELOG.md`; Dependabot.
- [ ] The improvements the user ticked (step 11 in
      `docs/sessions/overhaul-session.md`).
