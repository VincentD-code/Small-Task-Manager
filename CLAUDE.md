# CLAUDE.md — Task Tree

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
npm run build      # tsc -b && vite build -> dist/
```

CI (`.github/workflows/ci.yml`) runs lint → typecheck → build, tests in four
time zones, then deploys `main` to GitHub Pages. **All checks must stay
green before a commit.** As of 2026-12-24: 416/416 tests pass, and lint, typecheck
and build are clean.

## Architecture

Full map: `docs/engineering/architecture.md`. Docs index: `docs/README.md`.

| Path | What |
|---|---|
| `src/app/` | Shell, boot, `TaskScheduler` (repeats + reminders, any tab), `UnlockWatcher`, `effects.ts` (events → sound/particles/toasts) |
| `src/domain/` | Pure rules: types, `dates` (local day keys), `recurrence`, `difficulty-spectrum` (+ stage names), `sanitize`, task dates/fields/import, achievements, stats, species and background unlocks |
| `src/state/` | Four `zustand/persist` stores, **schema v14**, `actions.ts` (completeTask, startSeason …), `hooks.ts` |
| `src/engine/` | Seeded tree: `pixel/` (recipes, skeleton, pose, wind, motion, fruits, raster, still, `scenery/` backgrounds), `fruits.ts` (growth curve), `timelapse.ts`, `rng.ts` |
| `src/features/` | `tasks/`, `tree/`, `stats/`, `dev/` screens |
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
- 2026-12-23 — **Pixel tree:** the user wants the tree rebuilt as a
  procedural pixel tree that grows organically (no stage jumps) with
  spring-based wind. Decided: fine-ish (~200 px tall buffer), Grove
  regrown in the new style, Taskwood kept, own spring skeleton (no physics
  engine), one CPU pixel renderer for all views, Pixi removed at the end.
  Old style archived on `archive/pixi-tree` / tag `pixi-tree-final`
  (v0.7.0). Plan: `docs/briefs/pixel-tree-brief.md`, step 11 below.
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
- [x] Improvements, step 11 in `docs/sessions/overhaul-session.md`:
      data batch, tasks batch (v0.3.0), UX + accessibility batch (v0.4.0),
      game batch (v0.5.0).
- [x] Visuals batch (v0.6.0).
- [x] P2 reminder notifications (v0.7.0).

### 10. Remaining plan (written 2026-12-23; now history, see step 11)

**Where things stand:** v0.7.0 is on `main` and deployed. Schema is
**v12**. 466/466 tests pass and lint, typecheck and build are clean.
**Every ticked review item is done** (visuals in v0.6.0, P2 in v0.7.0).
What's left is the "Also open" list below; after that, ask the user
which wild ideas or new work they want. Wild ideas
(`docs/product/wild-ideas.md`) stay parked until the user picks some.

**How to work (unchanged):**
- Read this step and `docs/sessions/overhaul-session.md`'s "Current
  status" first.
- One item per commit, imperative subject, straight on `main`, pushed.
- Commit only when the check passes:
  `npm run check > /tmp/check.log 2>&1; st=$?; ... [ $st -eq 0 ] && git commit ... && git push`.
- Check every visual change in Chrome on the dev server, port **5199**
  (`npx vite --port 5199 --strictPort`), or a production preview on
  port **5198**. Never use the user's real profile. Stop the server and
  close the tab when done.
- Per item: tests, docs (`docs/product/*.md`, and architecture if the
  structure changes), a `CHANGELOG.md` entry under "Unreleased", and a
  line in the session log.
- At the end of the batch: release as **0.6.0** (both version spots in
  `package-lock.json`), tick the roadmap, update the test count here.
- Persisted shape change → bump `STORE_SCHEMA_VERSION`, add `migrate`, a
  sanitizer and a test, add a row to the schema table in
  `docs/engineering/data-and-storage.md`, and update the schema number
  here and in README.

**Visuals batch, in this order:**

- [x] **V4: fruit labels on hover** (S). Done. On desktop, hovering a fruit
      on the canvas shows its task name and difficulty, as tapping does.
      - `TreeDisplay.tsx` already has `nearestFruitMark` for tap.
      - Add a throttled `pointermove` that sets a hover id, plus a small
        tooltip positioned from the mark's x/y. Only when
        `matchMedia('(hover: hover)')`.
      - Keep tap and the keyboard chips as they are.
- [x] **V1: bigger Grove** (M). Done with the 2D thumbnail painter at
      full size instead of Pixi (exact parity, no live-only effects). Clicking a Grove thumbnail opens that
      season's tree full size, read-only, with its fruits.
      - Reuse the live renderer (`drawWindTree` / `drawTree` from
        `engine/render/scene.ts`) with the archived `nodes`.
      - Archives keep nodes only (no attraction points). Build a
        `TreeGrowthState` from them: see how `thumbnail.ts` derives
        marks, and keep parity.
      - Show it in a dialog with the season title (goal name), species,
        stage and the `FruitList`.
      - Never wilt or birds (wilt is a live-only render option: pass
        `wilt: 0`, or restore it after).
- [x] **V5: export the tree as PNG** (S–M). Done (2D painter, off screen). A "Save picture" button on
      the Tree tab, with an optional wallpaper size (e.g. 1920×1080).
      - Use Pixi `app.renderer.extract.base64` or `canvas`. Check it
        works under the strict CSP (no eval). A data URL should be
        fine; reuse the anchor-download helper in
        `platform/download.ts`.
      - For wallpaper size, render offscreen at that size, then destroy
        it.
- [x] **V2: time-lapse** (M). Done. Replay a season's growth from the first
      fruit to the last.
      - Growth is deterministic and seeded: replay by re-growing from
        `createNewTree(species, seed)` stage by stage
        (`advanceTreeToStage`), adding fruits in `completedAt` order.
      - Cap the frames, e.g. one per stage plus one per fruit, at most
        about 120.
      - Play / pause / scrub control. Under reduced motion, show steps
        instead of animating.
      - Available for the live season and, after V1, for Grove seasons.
- [x] **V3: day/night sky** (M). Done; no engine change was needed. The user asked for a **manual setting
      in Settings**.
      - Settings → Tree gets "Sky: Auto / Day / Night", pref key
        `task-tree-sky`, registered in `platform/storage.ts`.
      - Auto follows local time: dawn, day, dusk, night.
      - Today the stage is a fixed dark backdrop: `bg-[#0c0a09]` in
        `TreeDisplay.tsx`, kept dark on purpose for the light theme.
        Replace it with a sky gradient behind the canvas (DOM, not
        engine).
      - Engine colours are tuned for dark. For day, check leaf, fruit
        and glow contrast and, if needed, add a render option (e.g.
        `skyLight`) that adjusts ground and glow alpha. Keep thumbnail
        parity.
      - Weather (`WeatherLayer`) and birds must stay visible on a day
        sky: the white snow and birds need a darker tint by day.
- [x] **V6: species distinct at low stages** (M). Done (drawing only;
      stage-2 broadleaf greens still alike, see task-tree.md). Today all seedlings
      look alike.
      - In `engine/growth/species-registry.ts`, give each species an
        early signature: leaf shape and colour from the start, the stem
        habit (bamboo culm joints, pine single leader, willow arch), and
        a sapling silhouette.
      - Check all 10 species at stages 1–3, in the live view and the
        Grove thumbnail (`render/thumbnail.test.ts` parity).
      - Keep the derivation caps (`MAX_LEAF_MARKS` etc.) and the
        determinism.

**Then P2: background reminders** (M). Done: notifications while the
app is minimised/background; closed-app scheduling isn't possible.
- Today reminders fire only while the app is open (`TaskScheduler`).
- Add Notification-permission UI in Settings (an explicit button, never
  on load).
- When supported, schedule through the service worker: the
  Notification Triggers API is not widely available. Otherwise, have
  the SW show notifications when the page posts upcoming reminders, and
  use `periodicSync` where the installed app allows it.
- Be honest in the UI: "works while your browser is running".
- The generated worker is `platform/pwa/service-worker.ts`. Extend its
  test harness (`service-worker.test.ts` fakes `self`) for any new
  events.

**Also open:**
- [ ] Re-check offline on the live Pages URL (step 2).
- [ ] Possible follow-ups noticed:
      - The streak ring has not been seen on screen yet: it needs a real
        multi-day streak. Glance at it when one exists.
      - Quick add reads "21.12." as next year once it is more than 60
        days past. That is by design, but the user's "QMM review" landed
        in 2027; ask if that's intended.

### 11. Pixel tree with organic growth — L/XL (done 2026-12-24, v0.8.0)
Spec: `docs/briefs/pixel-tree-brief.md`. Session log:
`docs/sessions/pixel-tree-session.md`. Same working rules as step 10.
- [x] 0. Archive the old style: `archive/pixi-tree`, tag `pixi-tree-final`.
- [x] 1. Spike on the Dev tab (grove, willow, pine): generator with birth
      values, rasterizer, springs + wind, lab with growth/wind sliders and
      an infuse button. **Stop for the user's review of the look.**
- [x] 2. All ten species + tests (determinism, caps, monotonic growth,
      stable fruit anchors).
- [x] 3. Switch every view (live with infusion, fruits, hover/tap, wilt,
      Taskwood; Grove; full-size; time-lapse; pictures).
- [x] 4. Motion polish (gusts, tap to shake, fruit bounce, falling leaves).
- [x] 5. Schema v13 migration, remove Pixi + old engine/painter, docs,
      release.

### 12. Ground and backgrounds — L (done 2026-12-24, v0.9.0)
- [x] Trunk foot, surface roots, cover and crown shade; full ground plane.
- [x] 18 backgrounds at four hours, in every view and in saved pictures.
- [x] Milestone unlocks, picker with previews, schema v14, tests, docs.

**Next:** the "Also open" items in step 10, then ask the user which wild
ideas (`docs/product/wild-ideas.md`) or new work they want.
