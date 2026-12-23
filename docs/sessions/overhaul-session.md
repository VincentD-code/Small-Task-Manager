# Overhaul — Session Log

> **Purpose:** resumable process log. If the session gets cut off, read this file
> and pick up from `Current status`. Keep it updated after every increment.

## Goal
A full review and overhaul of the project (user request, 2026-12-23):
1. organise everything logically;
2. find and fix errors in code, logic and docs so the whole project
   agrees;
3. list every possible improvement for the user to choose from.

The review and choices are in `docs/sessions/overhaul-review.md` (IDs E*, D*, O*, I-*).

## Baseline (2026-12-23)
- `main` at `e2fd350`: 278/278 tests, and lint, typecheck and build clean
  locally.
- CI green except deployment: the Pages environment protection only allows
  the old default branch (user action, see the review's top section).

## Ranked plan
User ticked (2026-12-23): all E, D, O; all I-G, I-T, I-U, I-V, I-A, I-D,
I-P. Delegated C/Q/R to Claude (decisions in the review). Wild ideas moved
to `docs/product/wild-ideas.md` (not scheduled).

1. [x] Repo hygiene: R5 `.gitattributes`, O10 `npm run check`, Q5 canvas stub.
2. [x] E1+E10 one `localDayKey`; E2+E3 recurrence advances due/reminder.
3. [x] E4 app-level scheduler; Q2 TZ matrix in CI; O9 CI dedupe.
4. [x] E5 season confirm.
5. [x] D1, D2, D5, D7–D10 + O8 + R2 (D3, D4, D6 = README/architecture/CLAUDE rewrite, after step 8) docs tree + R2 python prototype to a tag.
6. [x] O1 feature folders (pure moves), O6 test renames.
7. [x] O2 storage-key registry (+E7, C3); O3 actions (+E6, C4); C5.
8. [x] O5 species registry (+E12); O4 engine splits (+E14, E13).
9. [x] O7 UI kit (+E16); E8, E9, E11, E15, E17, E18, E19, E20; C2.
10. [x] I-P1 desktop app (+I-D1, P3, P4), R1 version, R3 Dependabot.
11. [ ] Improvements, in batches: data (D2, D3, D5, D6, D4) → tasks
    (T1, T3, T4, T5, T6, T2, T8, T9, T10, T7, T11) → UX (U1/U2/V7, U4,
    U5/U6, U7, U8, U9, U3, A1–A4) → game (G2, G1, G3, G4, G5, G6, G8, G7,
    G9) → visuals (V4, V1, V5, V2, V3+toggle, V6) → P2.

## Process log
- 2026-12-23 — Reviewed every file: config, CI, `src/**` (lib, store,
  components, engine outlines + hot spots), all docs. Verified E1 in
  Europe/Berlin (completed 00:30 → reset 01:30 the same day). Wrote
  `docs/sessions/overhaul-review.md`. No code changed yet.

- 2026-12-23 — Steps 1–6 done, each pushed green: vitest merged into
  vite config, `npm run check`, `npm run test:tz`, canvas stub; local-day
  `dates.ts` + `recurrence.ts` (E1–E3, E10); `TaskScheduler` in App (E4);
  `ui/ConfirmDialog` + season confirm (E5); one `ci.yml` with TZ matrix and
  deploy after checks (O9, Q2); docs tree + `data-and-storage.md`; source
  regrouped into app/domain/state/engine/features/platform/ui (O1, O6).

- 2026-12-23 — Steps 7–9 done, each pushed green: `platform/storage.ts`
  key registry + `safeStorage` (O2, E7, C3); `state/actions.ts` + typed
  event bus + `app/effects.ts` (O3, E6, C4); `useHistory` (C5); species
  registry (O5, E12); engine split into growth/foliage/render, Grove
  thumbnail moved into the engine with parity tests (O4, E13, E14); shared
  `ConfirmDialog` for season/import/reset + `ui/styles.ts` (O7, E16);
  `domain/sanitize` (E11); schema v7 drops the `'general'` leak (E8);
  repeat labels (E9); typed form (E15); no default estimate (E19);
  absolute og:image (E17); content-hashed SW version (E18); difficulty
  names are colours, stage names distinct (E20); stricter oxlint (C2).
  README, architecture and CLAUDE.md rewritten for the new layout (D3, D4,
  D6). Pages confirmed live with the latest build. 322 tests.

- 2026-12-23 — Step 10 done: manifest `id`, `launch_handler`
  focus-existing, shortcuts (New task, Tree), `.json` file handler;
  `platform/pwa/launch.ts` (take-once intents) and `install.ts` (install
  button, `storage.persist()`); version 0.2.0 shown under the title +
  `CHANGELOG.md` (R1); Dependabot monthly, grouped (R3). Checked on the
  dev server: `?tab=tree` opens Tree, `?new=1` focuses quick add, the URL
  is cleaned. The install prompt itself needs the live HTTPS site.
  329 tests.

- 2026-12-23 — Step 11, data batch done (each pushed green): restore
  preview via `platform/backup.ts` (D6); stores in IndexedDB behind an
  in-memory mirror, one-time migration from localStorage, `boot.tsx`
  loaded after storage is ready (D4); daily + safety snapshots and a
  Restore chooser (D2); weekly-at-most backup reminder + last-backup
  tooltip (D3); `pastSeasons` keeps history beyond the Grove, schema v8
  (D5). Production preview checked in Chrome: v0.2.0 boots, SW registered,
  opens offline. 351 tests.

- 2026-12-23 — Step 11, tasks batch done (each pushed green): Undo via
  toasts (T1); search/filters + coloured categories + Category view
  (T3, T4); plan strip + move overdue (T5, T6); inline subtasks (T2);
  export in task-tree-tasks format (T8); shortcuts N / J K X ? (T9);
  natural-language quick add (T10); task timer, schema v9 (T7); calendar
  view + .ics (T11). Released as 0.3.0. 384 tests.
  Slip: one commit (T9) was pushed with a failing typecheck in a test
  because the shell chain didn't stop on `npm run check`; fixed in the
  next commit. Commits now run only when the check exits 0.

- 2026-12-23 — Step 11, UX batch part 1 (each pushed green): Settings
  tab with sound, tree switches, Data and App; header slimmed; Light
  toggle moved off the tree view (U1, U2, V7). Notification bell (U4).
  First-run welcome + guiding empty states (U5, U6). Editor stacks at
  390 px, subtask row fixed (U7). Update toast with Reload (U8): a real
  two-build test in Chrome found Reload messaging a superseded worker;
  fixed to ask whichever worker waits now. 392 tests.

- 2026-12-23 — Step 11, UX batch part 2 (each pushed green): type scale
  (nothing below 12 px) + contrast (hints at stone-400, >= 4.5:1; stale
  Stats history note fixed) (U9, A4); ⋯ menu keyboard via `useMenuKeys`
  (A1); fruit list as the tree's text alternative (A2); growth sweep off
  under reduced motion (A3); light theme by palette-variable remap,
  System/Light/Dark in Settings, tree stage kept dark, chart colours
  per theme (U3). Checked in Chrome in both themes. Released 0.4.0.
  400 tests.

- 2026-12-23 — Step 11, game batch (each pushed green, checked in
  Chrome where visual): World Tree season prompt via a take-once intent
  (G2); overflow carry, max 16, schema v10 (G1, decision in CLAUDE.md);
  streak tiers + checkbox ring, tier table restored (G4); today's focus
  with birds (G5); weekly review + reflections, v11 (G6); four
  consistency/planning achievements (G8; "cleared Today N days" isn't
  provable from saved data, so day runs stand in); season goals, v12
  (G3); gentle wilt as a live-only render option (G7); seasonal weather
  with hemisphere choice (G9). Also on request: everyday examples in the
  add box and welcome. Found and fixed: due labels lacked the year for
  other-year dates. Released 0.5.0. 431 tests.

- 2026-12-23 — Step 12, visuals batch: V4 fruit labels on hover (mouse
  only, shared screen-space hit test `fruitAtScreenPoint`, checked in
  Chrome). V1 bigger Grove: thumbnails are buttons opening a wide dialog
  painted by the thumbnail painter at 520 px × DPR (chosen over a second
  Pixi app: exact parity, no live-only effects, nothing new under the
  CSP); `ConfirmDialog` gained `size="wide"`. V5 save picture: square
  1200 or screen wallpaper (≤4K), off-screen 2D painting + caption,
  `downloadBlob`; checked in Chrome by intercepting the download link.
  V2 time-lapse: pure `planTimelapse` (≤120 frames) + `nodesByStage`
  regrown from the seed, `TimelapsePlayer` (2D painter); a body component
  so the Grove view switches to it instead of stacking dialogs.
  V3 sky: DOM gradient behind the transparent canvas (no engine change was
  needed: checked day, dawn, dusk in Chrome at stage 5), Settings → Tree
  Auto/Day/Night (`task-tree-sky`), dark birds + outlined snow by day,
  no fireflies by day.
  V6 young trees: per-species seedling geometry shared by both painters
  (also the time-lapse's first frame) + sapling leaf scale; drawing only
  (growth untouched so saves/time-lapse stay exact). Stage 2 broadleaf
  greens still alike (growth-driven), noted in task-tree.md.

- 2026-12-23 — P2 reminder notifications: `platform/notify.ts` (pref
  `task-tree-notify`, permission only from a button, notify only when
  hidden), TaskScheduler hook, SW `notificationclick` (focus or open),
  Settings → Notifications with an honest limit. Permission prompt not
  clicked in Chrome (the user's browser decision); flow covered by tests.

## Current status
All ticked improvements done (v0.7.0, 466 tests). Left: the open checks
in CLAUDE.md step 10 (live offline check, streak ring, the "21.12."
quick-add question), then whatever the user picks next (wild ideas).
