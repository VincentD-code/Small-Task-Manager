# Overhaul Review — 2026-12-23

A full pass over every source file, test, config, workflow and document.
How to use it: **tick the boxes you want** (`[x]`), cross out or delete the
ones you don't, and add notes inline. Every item has an ID so we can refer
to it ("do E1–E9, O1, I-G3").

- **Part 1 — Errors**: things that are wrong today. Fix-by-default; untick to skip.
- **Part 2 — Organisation**: the proposed new layout for code, docs, tests, CI.
- **Part 3 — Improvements**: everything that *could* be better, from every
  angle, including wild ideas. Opt-in; tick what you want.
- **Part 4 — Suggested order.**

Severity: 🔴 real bug users hit · 🟠 logic gap / latent bug · 🟡 inconsistency / cleanup.

---

## Deployment blocker (your action, not code)

"Branch `main` is not allowed to deploy to github-pages due to environment
protection rules": the `github-pages` environment only allows the branch
that was the default when Pages was turned on (the old `True`).

1. GitHub → Settings → **Environments → github-pages → Deployment branches
   and tags** → add `main` (or "No restriction").
2. Settings → **Branches** → set the default branch to `main`; then delete
   the remote `True` branch.
3. Re-run the failed "Deploy to GitHub Pages" workflow (or push anything).

---

## Part 1 — Errors

### 1a. Code and logic bugs

- [x] **E1 🔴 Repeats and streaks count days in UTC; everything else is local.**
  `taskStore.ts:202` (streak day) and `taskStore.ts:302` (repeat reset)
  use `toISOString().slice(0,10)`. In Berlin, a daily task completed at
  00:30 reappears at 01:30 the same day (verified). Evening completions also
  reset at 01:00 instead of midnight, and a streak can break or double-count
  around midnight. Fix: one shared local-day helper (see E10).
- [x] **E2 🔴 Repeating tasks never move their due date or reminder.** A
  daily task due 23 Dec is "Overdue" forever after day one, and its
  reminder fires once and never again. `checkRepeatingTasks` only
  un-completes. Fix: on recurrence, advance `dueDate`/`reminder` by the
  repeat rule (daily +1d, weekly +7d, monthly same day next month,
  every X +X days).
- [x] **E3 🔴 Weekly/monthly repeats come back the next day.** Documented
  as "minimal", but a weekly task completed Monday reappears Tuesday. Fix
  together with E2: recur on the next due date, not the next day.
- [x] **E4 🔴 Reminders and repeat resets only run while the Tasks tab is
  open.** The poller and `checkRepeatingTasks` live in `TaskList`
  (`TaskList.tsx:54,66`), which unmounts on the Tree/Stats tabs; a session
  left open past midnight never resets repeats. Fix: move both into an
  app-level `useTaskScheduler` (like `UnlockWatcher`), and re-check at
  local midnight and on window focus.
- [x] **E5 🔴 "Start new season" has no confirmation.** One click
  (`TreeDisplay.tsx:495`) permanently archives the season and clears its
  fruits. Fix: a confirm dialog naming the species to be planted, using
  the existing dialog pattern.
- [x] **E6 🟠 DevPanel "Complete D…" archives non-grove trees.** It calls
  `advance(GROVE_SPECIES, stage)` (`DevPanel.tsx:66`). If the season's
  species is maple, that takes the species-switch path, archives the maple
  tree with no fruits, and bumps the season. It also claims to use "the real
  pipeline" but duplicates it (no sound or burst, a different growth call).
  Fix: one shared `completeTask()` action used by both (see O3).
- [x] **E7 🟠 Dev canopy retunes silently change real trees.** Custom rows in
  `task-tree-custom-canopies` override the *built-in* species rows
  (`tree-growth.ts:142`). They load at import time (`:241`), are
  not in backups, and **Reset doesn't clear them** (`App.tsx:126`). A dev
  experiment permanently changes how your real tree grows. Fix: custom rows
  only for custom ids (or dev-mode only), include them in Reset, and
  document it.
- [x] **E8 🟠 The `general` category leaks.** `sanitizeTask` defaults a
  missing category to `'general'` (`taskStore.ts:34`); the form maps
  `'general'` → `''`, but rows display "general", and DevPanel creates
  `'general'` while QuickAdd creates `''`. Fix: `''` everywhere, migrate
  `'general'` → `''`.
- [x] **E9 🟡 Raw enum on rows:** "Repeats: every_x_days" with no interval
  (`TaskRow.tsx:209`). Fix: "Repeats every 3 days" / "Repeats weekly".
- [x] **E10 🟡 Five different "local day key" implementations**, two of
  them wrong in different ways: `achievements.localDay` (no zero padding,
  so it sorts wrong), `stats.totals` (`getMonth()` without +1, harmless
  but wrong), `task-dates.toLocalDayKey`, `task-fields.toDateInputValue`,
  `taskStore.toDayKey` (UTC). Fix: one `localDayKey()` in a dates module.
- [x] **E11 🟡 Five copies of the difficulty clamp** (`persist.ts`,
  `fruitStore.ts:7`, `treeGrowthStore.sanitizeFruits`,
  `difficulty-spectrum.spectrumFor`, `task-import`), and two fruit
  sanitizers (`fruitStore.sanitizeFruit` vs
  `treeGrowthStore.sanitizeFruits`) with different caps.
- [x] **E12 🟡 Species data scattered across six places that can drift:**
  growth rows `SPECIES_CANOPY` (14), colours `TRUNK/LEAF/GLOW_COLORS`
  (renderer), leaf shape/family (growth), `LEGACY_SPECIES` (store, a
  hand-copied list), `SPECIES_LADDER` (unlocks and names), and
  `sanitizeSpecies`. Fix: one species registry (id, name, canopy,
  colours, leaf, adornment, unlock rule, legacy flag).
- [x] **E13 🟡 Dead code and pre-pivot leftovers:** `VisualOverrides` /
  `NO_OVERRIDES` (always empty, used 5×), `_ignored` params on
  `getFoliageMarks`/`getTreeColors`, `BREAKTHROUGH_EVENT` and
  `dispatchBreakthroughBurst` aliases (cultivation term), the
  `LAYER_SOLOS` alias, and the `GROVE_SPECIES` comment "new growth always
  uses GROVE_SPECIES" (false since species unlocks).
- [x] **E14 🟡 The engine isn't pure, despite the CLAUDE.md rule.** The
  renderer reads `localStorage` (light, layer solo, wind) inside paint
  functions; `tree-growth.ts` reads/writes `localStorage` at module load.
  Fix: pass options in; keep storage in the app layer.
- [x] **E15 🟡 `TaskForm` hand-writes the task type and casts it**
  (`TaskForm.tsx:5–16`) instead of using `NewTaskInput`.
- [x] **E16 🟡 Toast timers aren't cleared** in `TaskList` (fruit toast,
  reminder): overlapping completions cut each other short, and setState can
  run after unmount.
- [x] **E17 🟡 `og:image` is relative** (`./icon-512.png`); link previews
  need an absolute URL.
- [x] **E18 🟡 Service-worker version hashes only file names +
  `index.html`:** a changed icon/manifest with the same name never
  refreshes from cache.
- [x] **E19 🟡 Quick-add tasks all get a 30-min estimate**, so every quick
  task now shows a "30 min" chip that nobody chose. Fix: quick-add uses 0
  (no estimate) and the chip hides.
- [x] **E20 🟡 Vocabulary collision:** stage names and difficulty names
  share words. Stage 0 is "Seed" and so is D1; stage 1 "Sprout" is D2.
  Stage names 8–9 ("Glowing", "Transcendent Tree") are cultivation-era.
  Fix: rename one set.

### 1b. Documentation that disagrees with the code (reunify)

- [x] **D1** `task-tree.md:10` loop says "canopy grows one stage per fruit, 10
  fruits"; it's quadratic points (100 pts).
- [x] **D2** `roadmap.md:21` Phase 2 still "(current)"; `:27` "Single universal
  grove tree" contradicts the 10 unlockable species two lines below.
- [x] **D3** `README.md:55,68`: "3 stores" (there are 4), "v5" (it's v6); the
  structure list misses `pwa/`, import, achievements and stats libs, and
  the docs list misses import docs.
- [x] **D4** `technical.md:74,116`: schema v5; "vitest.config.ts needs a
  setupFiles entry" (done long ago); no service worker; reads as old
  *recommendations* rather than the current architecture.
- [x] **D5** `art-style.md`: inspirations list xianxia, guqin music, and
  wind/rain/bird sounds (none exist; sound is synthesized chimes); `:84`
  "One universal grove tree".
- [x] **D6** `CLAUDE.md`: "SPECIES_CANOPY (14 rows, only grove live)" (10 are
  live); "Three stores" (four); step 8 sits before step 7; `src/lib`
  description is out of date; the two user actions are still open.
- [x] **D7** `task-system.md` streak table names streak tiers ("Warming up",
  "Rooted", "Legendary") that the UI never shows; says streaks use UTC
  days (true, but that's bug E1).
- [x] **D8** `features.md` and `task-system.md` repeat the same rules (fruit
  rules, reminders, Taskwood) in slightly different words; `task-tree.md`
  repeats them a third time.
- [x] **D9** `canopy-params.md` presents custom rows as safe ("never fatal")
  but not that they override built-in species for real play (E7).
- [x] **D10** Session logs and briefs sit in `docs/` next to product docs
  with no index; `canopy-polish-session.md` refers to branch `alternative`
  (gone).

---

## Part 2 — Organisation (proposed new layout)

The project grew by phases, so files are grouped by *when* they were made
(test files are literally `tasks-phase1..4`), and logic sits in components
(the completion pipeline, backup/restore, season rollover, thumbnail
painting). The target: **group by feature, keep rules pure, keep
side effects in one place.**

- [ ] **O1 Source tree by feature:**
  ```
  src/
    app/            App shell, tabs, header, main.tsx, error boundary
    domain/         pure rules, no React/Pixi/storage:
                    types, difficulty, dates (one localDayKey), recurrence,
                    growth curve, streaks, species registry, achievements,
                    stats, task-fields, task-import
    state/          zustand stores + persist plumbing + migrations,
                    actions (completeTask, uncompleteTask, startSeason, importTasks)
    engine/
      growth/       rng, space colonization, culms, presets (species rows)
      foliage/      leaves, blobs, vines, strands, adornments, ops budget
      render/       Pixi renderer, branch mesh, particles, thumbnail painter
    features/
      tasks/        list, row, form, fields, quick-add, import dialog
      tree/         tree view, grove, species panel, season dialog
      stats/        stats panel, bar chart, achievements
      dev/          dev panel
    platform/       storage keys + flags registry, backup/restore, sound, pwa
  ```
- [ ] **O2 One storage-key registry** (`platform/storage-keys.ts`): every
  `localStorage` key, its owner, whether it's backed up, and whether Reset
  clears it. Backup, Reset and the flag readers all use it, so nothing is
  forgotten (E7 happened because there was no list).
- [ ] **O3 Domain actions out of components:** `completeTask` /
  `uncompleteTask` (toggle → fruit → growth → effects), `startSeason`, and
  the scheduler (E4). Components call actions; DevPanel calls the same ones
  (E6).
- [ ] **O4 Split the two giant engine files:** `tree-growth.ts` (1638
  lines: types, presets, storage, RNG, growth, five foliage derivations) and
  `tree-renderer.ts` (1155). Move `ArchiveThumb`'s 170-line canvas painter
  out of the component into `engine/render/thumbnail.ts`, tested next to the
  live painter so parity is checked in one place.
- [ ] **O5 Species registry** (E12), presets formatted as readable
  multi-line data instead of 14 one-line objects.
- [ ] **O6 Tests by feature, not phase:** `tasks-phase1..4` →
  `quick-add.test`, `task-order.test`, `due-groups.test`, `task-form.test`.
  Co-locate with the code (already the pattern elsewhere).
- [ ] **O7 Shared UI kit:** `Button`, `Dialog` (focus, Escape, backdrop:
  three hand-rolled copies today), `Toast` (three systems today: fruit toast,
  unlock toasts, header status), `Chip`, and one `inputClass`. TaskFields
  repeats one long class string about 10×.
- [ ] **O8 Docs tree:**
  ```
  docs/
    README.md         index: what each doc is for
    product/          vision, task-tree (loop, growth, seasons, species),
                      tasks (fields, repeat, reminders, import), art-style, roadmap
    engineering/      architecture (was technical.md), data & storage
                      (stores, schema, migrations, keys, backup), canopy-params,
                      testing
    sessions/         canopy-polish, task-import, overhaul (resumable logs)
    briefs/           task-import-brief
    examples/         study-plan-tasks.json
    archive/          cultivation, python-prototype
  ```
  One source of truth per topic; the others link to it (fixes D8).
- [ ] **O9 CI:** `ci.yml` and `pages.yml` both run lint/typecheck/test/build
  on every push to `main` (twice the minutes). Make Pages deploy only after
  CI passes (`workflow_run`), or one workflow with a deploy job.
- [ ] **O10 Config:** merge `vitest.config.ts` into `vite.config.ts` (one
  plugin list); add `npm run check` (lint + typecheck + test + build) as
  the single pre-commit command.

---

## Part 3 — Improvements (tick what you want)

### Gameplay and motivation
- [ ] **I-G1** Growth balance for big plans: e.g. a soft cap per day, or
  "overflow" points that carry into the next season's seed so long plans
  don't max out by New Year.
- [ ] **I-G2** Season prompt: when the tree reaches World Tree, offer to
  archive and pick the next species (instead of a silent "fully grown").
- [ ] **I-G3** Seasons tied to goals: name a season ("Exam block GEE"), set
  an end date, and see it in the Grove and Stats.
- [ ] **I-G4** Streak tiers actually shown (the doc's Fresh … Legendary),
  maybe as a ring around the checkbox.
- [ ] **I-G5** Daily focus: pick 3 tasks for today; finishing all of them
  gives a bonus visual (sunrise or birds on the tree), not extra points.
- [ ] **I-G6** Weekly review card: fruits this week, hardest task, streaks
  kept, one-line reflection.
- [ ] **I-G7** Gentle "wilt" instead of punishment: overdue tasks show
  drooping leaves that recover when done (the tree never shrinks).
- [ ] **I-G8** More achievements around consistency and planning (e.g.
  "Planned a week ahead", "Cleared Today 5 days running").
- [ ] **I-G9** Seasonal weather tied to the real calendar (snow in winter,
  blossom in spring), cosmetic only.

### Task management
- [ ] **I-T1** Undo for delete / complete / clear completed (a toast with
  Undo), instead of no confirmation at all.
- [ ] **I-T2** Edit subtasks inline (rename, reorder, tick in the editor).
- [ ] **I-T3** Search and filter (by category/course, difficulty, due).
- [ ] **I-T4** Category as a first-class list with colours (your courses
  NV/GEE/TM3/QMM/GSM), with grouping by category.
- [ ] **I-T5** "Today" / "This week" view with time totals from estimates
  ("6 h planned today").
- [ ] **I-T6** Snooze / reschedule overdue tasks in bulk ("move all overdue
  to tomorrow").
- [ ] **I-T7** Time tracking: start/stop a timer on a task, compare with the
  estimate.
- [ ] **I-T8** Export tasks to the same `task-tree-tasks` format
  (round-trip with the spreadsheet, including completion state).
- [ ] **I-T9** Keyboard shortcuts (N new, / search, J/K move, X complete).
- [ ] **I-T10** Natural-language quick add ("GEE ch. 3 tomorrow 2h d7").
- [ ] **I-T11** Calendar view (month grid of due dates) and an `.ics`
  export for your calendar app.

### UX and visual design
- [ ] **I-U1** Header overflow: 6 buttons crowd the header. Group Backup /
  Restore / Import / Reset under a "Data" menu or a Settings page.
- [ ] **I-U2** A Settings page: sound, Taskwood, light, wind, particles,
  data, about/version.
- [ ] **I-U3** Light theme (and follow the system theme).
- [ ] **I-U4** Consistent toasts in one corner (O7), with a short history.
- [ ] **I-U5** Empty states with guidance (first-run: "Add your first task,
  pick a colour, watch it grow").
- [ ] **I-U6** First-run onboarding (three short steps).
- [ ] **I-U7** The row editor at phone width: a 3-column date/estimate/
  reminder grid is cramped; stack it on small screens.
- [ ] **I-U8** Show the app version and "update available — reload" when
  a new service worker is waiting.
- [ ] **I-U9** Typography and spacing pass: one type scale, consistent
  10/11/xs sizes (there are many tiny `text-[10px]`).

### Tree and visuals
- [ ] **I-V1** Bigger Grove: click a thumbnail to open that season's tree
  full-size (live renderer, read-only) with its fruits.
- [ ] **I-V2** Time-lapse: replay a season's growth from first to last
  fruit.
- [ ] **I-V3** Day/night sky matching the local time.
- [ ] **I-V4** Fruit labels on hover (desktop) in addition to tap.
- [ ] **I-V5** Export the tree as a PNG (or wallpaper size).
- [ ] **I-V6** Make species visually more distinct at low stages (all
  seedlings look alike today).
- [ ] **I-V7** Drop the Light toggle from the main UI (developer knob) or
  move it to Settings.

### Accessibility
- [ ] **I-A1** Proper menu keyboard support on the ⋯ menu (arrow keys,
  focus return), per the ARIA menu pattern.
- [ ] **I-A2** A text alternative for the tree: a list of fruits by
  difficulty and date (screen readers get only a summary label today).
- [ ] **I-A3** Respect reduced motion for the growth animation sweep too
  (wind already does).
- [ ] **I-A4** Colour-contrast audit of `text-stone-500/600` on near-black
  (some hints are below 4.5:1).

### Data safety and storage
- [ ] **I-D1** Ask for persistent storage (`navigator.storage.persist()`) so
  the browser never evicts your data (planned for the desktop-app step).
- [ ] **I-D2** Automatic local backups: keep the last N snapshots in
  IndexedDB, with "Restore from yesterday".
- [ ] **I-D3** A backup reminder ("last backup 14 days ago").
- [ ] **I-D4** Move from localStorage to IndexedDB (no 5–10 MB cap; the tree
  stores every attraction point each growth).
- [ ] **I-D5** Grove beyond 12 seasons: keep full fruit history forever
  (it's small) even if thumbnails are capped, so stats never lose data.
- [ ] **I-D6** Restore preview: show what a backup contains (counts, date)
  before replacing everything, like the import dialog.

### Desktop app / platform (the plan from last message)
- [ ] **I-P1** Installable app from GitHub Pages: persistent storage,
  `launch_handler` focus-existing, an "Install app" button, verified
  offline. *(Approved in principle; waiting on the Pages fix.)*
- [ ] **I-P2** Background reminders via Notification + service-worker
  scheduling where supported (works only while the browser runs).
- [ ] **I-P3** App shortcuts in the manifest ("New task", "Today").
- [ ] **I-P4** File handling: open `.json` task files directly with the
  installed app (`file_handlers`).

### Code quality and architecture
- [ ] **I-C1** Strict TypeScript extras: `noUncheckedIndexedAccess`,
  `exactOptionalPropertyTypes`.
- [ ] **I-C2** Stronger lint set (oxlint `correctness` + `suspicious`
  categories; jsx-a11y plugin).
- [ ] **I-C3** Replace the many `try { … } catch { /* ignore */ }` with a
  few named helpers (`safeStorage`, `safely(fn)`), so real errors aren't
  swallowed silently.
- [ ] **I-C4** A tiny event bus or store subscription for effects (sound,
  bursts, toasts) instead of `window` CustomEvents plus direct calls.
- [ ] **I-C5** Selector hooks for shared derived data (`useHistory()` for
  fruits + archive + stage), now duplicated in UnlockWatcher,
  AchievementsSection, SpeciesPanel and StatsPanel.

### Testing
- [ ] **I-Q1** Browser smoke test in CI (Playwright): open the app, add,
  complete, see a fruit, reload, still there, go offline.
- [ ] **I-Q2** Time-zone matrix in CI (run tests with TZ=UTC, Europe/Berlin,
  America/Los_Angeles); E1 would have been caught.
- [ ] **I-Q3** Visual regression snapshots of the tree at stages 0/5/10 per
  species.
- [ ] **I-Q4** Coverage report, plus a rule that new domain code needs
  tests.
- [ ] **I-Q5** Remove the jsdom canvas noise ("getContext not
  implemented") with a canvas stub in setup.

### Tooling, deploy, repo
- [ ] **I-R1** Releases: version bump + changelog per deploy; show the
  version in the app.
- [ ] **I-R2** Move the Python prototype out of `docs/archive` to its own
  branch/tag (it's code in a docs folder).
- [ ] **I-R3** Dependabot / Renovate for dependency updates.
- [ ] **I-R4** A pre-commit hook running `npm run check`.
- [ ] **I-R5** Fix line endings once (`.gitattributes` `* text=auto eol=lf`);
  every commit currently warns "LF will be replaced by CRLF".

### Wild ideas (possibly illogical, listed on purpose)
- [ ] **I-W1** Multiple trees at once: one per course/category, all growing
  in a shared garden.
- [ ] **I-W2** The tree as a desktop widget or wallpaper that updates live.
- [ ] **I-W3** Focus mode: a Pomodoro timer where the tree visibly grows
  during the session and wilts if you leave the tab.
- [ ] **I-W4** Sound garden: each fruit plays its chime when the wind
  passes over it, so a full tree becomes ambient music.
- [ ] **I-W5** Shareable tree card (static image + stats), no accounts.
- [ ] **I-W6** AI study planner: paste a syllabus and get a
  `task-tree-tasks` file (same import path you already use).
- [ ] **I-W7** Tree "genes": the species and shape of next season's tree
  are bred from what you completed this season (e.g. many hard tasks give
  a taller tree).
- [ ] **I-W8** Revive the archived cultivation game as an optional "mode"
  layered on top.
- [ ] **I-W9** Physical-world tie-in: print the season's tree as a poster
  at the end of an exam block.

---

## Part 4 — Suggested order

1. **Your action:** the Pages environment fix (top of this file).
2. **Errors E1–E5** (they affect daily use right now), each with tests,
   including a TZ test matrix (I-Q2).
3. **Docs reunification D1–D10** together with the docs tree (O8).
4. **Organisation O1–O7** in small moves (pure renames first, then
   splits), all checks green after each step; then O9–O10.
5. **Remaining errors E6–E20.**
6. **Desktop app (I-P1)** once Pages deploys.
7. **Your ticked improvements**, in the order you rank them.
