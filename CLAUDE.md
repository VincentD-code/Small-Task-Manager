# CLAUDE.md — Task Tree

Local-first web app: completing real tasks roots rainbow fruits on a
procedurally grown Pixi.js tree (Seed → World Tree at 100 growth points).
Seasons archive the tree to the Grove. Pivoted (2026-10) from a cultivation
game, now archived on `archive/cultivation-system` / tag `spirit-bonsai-final`.
Web-only (the Tauri shell was removed).

## Commands

```bash
npm run dev        # Vite dev server (Dev tab auto-enabled)
npm run lint       # oxlint
npm run typecheck  # tsc -b
npm test           # vitest run (jsdom; "getContext not implemented" noise is expected)
npm run build      # tsc -b && vite build -> dist/
```

CI (`.github/workflows/ci.yml`) runs lint → typecheck → test → build on Node 22.
**All four must stay green before a commit.** As of 2026-12-23: 278/278 tests
pass, and lint, typecheck and build are clean.


## Architecture

| Path | What |
|---|---|
| `src/types/index.ts` | Domain types (`Task`, `TaskUpdate`, `TreeStage`) |
| `src/lib/` | Pure helpers: `difficulty-spectrum` (1–10 rainbow), `task-dates`, `flags` (localStorage UI flags, `task-tree-*`), `devmode` |
| `src/engine/tree-growth.ts` | Seeded space-colonization growth + all foliage derivations (`deriveLeafClusters`, `deriveCanopyBlobs`, `deriveVines`, `deriveStrands`, `deriveAdornments`), `SPECIES_CANOPY` table (14 rows, only `grove` live) |
| `src/engine/tree-renderer.ts` | Pixi painting (`paintFoliage`, wind ticker, `shadeCss`) |
| `src/engine/task-ornaments.ts` | Fruit derivation + growth curve (quadratic thresholds) |
| `src/engine/branch-mesh.ts`, `tree-particles.ts` | Tapered branch strips, particle layer |
| `src/store/` | Three `zustand/persist` stores (`task-store`, `tree-growth-store`, `fruit-store`), **schema v6**, with `migrate` + `partialize` + sanitizers; `persist.ts` is shared plumbing |
| `src/components/tree/TreeDisplay.tsx` | Lazy-loaded live Pixi view + `ArchiveThumb` (Grove 2D thumbnails) |
| `src/components/tasks/` | QuickAdd, TaskList/Row/Form/Fields, ImportTasks (header button + confirm) |
| `src/lib/task-import.ts` | Pure `task-tree-tasks` v1 parser + merge planner (`parseTaskImport`, `planTaskImport`); applied by `taskStore.importTasks` |
| `src/components/dev/DevPanel.tsx` | Dev tools (simulate completions, stage, canopy tuning, layer solo, presets) |
| `docs/` | Design docs; `canopy-params.md` documents canopy knobs |

## Conventions

- **Engine code stays pure and deterministic** (seeded). The live view and
  the Grove thumbnail share the same derivations; keep them in parity.
- Every derivation has a hard cap (`MAX_CANOPY_BLOBS`, `MAX_LEAF_MARKS`,
  `FOLIAGE_OP_BUDGET`, …). New mark types need a cap and a test.
- Persisted shape changes need a **version bump + `migrate` + sanitizer +
  test**. Never break old saves (legacy species ids and pre-rebrand
  `spirit-bonsai-*` keys must still load).
- Component files export only components (fast-refresh rule). Put shared
  helpers in `src/lib/` or the engine.
- Pixi runs under a strict CSP (no `unsafe-eval`, see commit `4155ecc`).
  Check that new libraries still work under it.
- Larger workstreams keep a **resumable session log** in
  `docs/<topic>-session.md` (Goal / Baseline / Ranked plan / Process log /
  Current status). Update it after each increment. Commits are small,
  one item each, with imperative subjects.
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

## Steps to completion

Effort: **S** ≈ under half a session, **M** ≈ one session, **L** ≈ 2–3 sessions
(one session = one focused Claude Code sitting with tests + docs).

### 0. Housekeeping and ship what exists — S
- [x] Add `repomix-output.xml` to `.gitignore`.
- [x] Fix the 5 TaskFields lint warnings (helpers moved to `src/lib/task-fields.ts`).
- [x] Rename `True` → `main` and push it. Delete the stale `main`. Push the
      `archive/cultivation-system` branch and the `spirit-bonsai-final` tag.
- [ ] **User action:** on GitHub, Settings → Branches, set the default branch
      to `main`. Then delete the remote `True`
      (`git push origin --delete True`).

### 1. Archive `order` persistence — S
- [x] `ArchivedTree.nodes[].order` is persisted, and the schema is now v5.
      Older archives get orders from the shared `deriveMissingOrders` (BFS depth).
- [x] `ArchiveThumb` passes `order` through, so thumbnail ambient occlusion
      matches the live view exactly. Tests are in `treeGrowthStore.test.ts`.

### 2. Offline PWA + deploy — S–M
- [x] Service worker: the pure generator `src/pwa/service-worker.ts` is
      emitted as `dist/sw.js` by a Vite plugin in `vite.config.ts`.
      Navigations are network-first with a cached-shell fallback; assets are
      cache-first; there is no `skipWaiting`. It registers in production only
      (`src/pwa/register.ts`). Tests run the generated script against a fake
      worker environment.
- [x] `base: './'` (relative) plus `.github/workflows/pages.yml`, which
      deploys on every push to `main`.
- [ ] **User action:** on GitHub, Settings → Pages → Source:
      "GitHub Actions". The site URL will be
      https://vincentd-code.github.io/Small-Task-Manager/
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
      `src/lib/species-unlocks.ts` (pure), with 9 species beyond grove.
- [x] Store: `unlockedSpecies` (only grows, sanitized), `grow(stage)` (keeps
      the season's species), and `startNewSeason(fruits, nextSpecies)`
      (a locked species falls back to grove). UI: `SpeciesPanel.tsx`.
- [x] Visual art pass (2026-12-06, in Chrome at stage 10, live view and Grove
      thumbnail): all 10 read well. Pine and Redwood were reshaped from
      top-heavy puffs into stacked-lobe cones with the leader guided to the tip.

### 4. Statistics — M (Phase 3)
- [x] Pure selectors in `src/lib/stats.ts`: fruits per week (local Monday
      weeks, DST-safe), difficulty histogram, hardest tasks (one per task),
      season summaries, and totals.
- [x] Stats tab (`src/components/stats/`). `BarChart` is a dependency-free
      SVG with a single validated hue (#10b981 on dark), a per-bar
      hover/focus tooltip, a peak-only direct label, and a "Show as table"
      view. Checked visually in Chrome.

### 5. Achievements — M (Phase 3)
- [x] 16 achievements in `src/lib/achievements.ts` (pure, computed from
      history: fruits, difficulty, per-day, active days, streaks, stages,
      seasons, species).
- [x] `achievement-store` (id → unlock date, only grows, sanitized; added to
      backup/reset `STORE_KEYS`). `UnlockWatcher` (mounted in App)
      records species and achievement unlocks from any tab and shows toasts.
      The grid lives in the Stats tab.

### 6. Audio and polish — M (Phase 3)
- [x] Opt-in sound (`src/lib/sound.ts`): synthesized with Web Audio (no
      assets, CSP-safe). The completion chime scales with difficulty; there is
      also an unlock fanfare and a new-season swell. `task-tree-sound` is off by
      default, with a header toggle whose preview chime unlocks audio.
- [x] Mobile/a11y pass at 390px in Chrome: fixed sideways overflow (`<main>`
      lacked `w-full`), the quick-add row wraps, all buttons are at least
      24px touch targets, and every control has an accessible name.
- [x] Bug found in the pass: tasks due *today* showed "Overdue" from
      midnight. `isOverdue`/`dueLabel` now compare local days ("Due today").

### 8. Task import — M (Phase 5)
- [x] Fixed first: the edit form read due dates/reminders back in UTC, so
      every save moved a task a day earlier east of UTC.
- [x] `Task.externalId` (schema v6), pure parser + planner, `importTasks`,
      header **Import tasks** with a confirm step, estimate chip on rows.
      Checked in Chrome with the 107-task study plan.

### 7. Online features — XL, optional (Phase 4)
Cloud save, multiple devices, friends, garden sharing, seasonal events. This
needs a backend and auth (see `docs/engineering/architecture.md`). **Out of scope unless the
user asks for it.** The JSON export/import already covers manual moves
between devices.
