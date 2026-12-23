# Task Import — Session Log

> **Purpose:** resumable process log. If the session gets cut off, read this file
> and pick up from `Current status`. Keep it updated after every increment.

## Goal
Merge-only import of tasks from a `task-tree-tasks` v1 JSON file into the
existing task list, keyed by `externalId`, without touching the tree, fruits,
achievements or any other store. A re-import updates what it imported before
instead of duplicating it. Spec: `docs/briefs/task-import-brief.md`. First file:
`docs/examples/study-plan-tasks.json` (107 tasks: 102 study sessions + 5 exams,
2026-12-23 → 2027-02-05), which is also the test fixture.

## Baseline (2026-12-22)
- Branch `main` at `1426e29`. Lint, typecheck and build clean; 240 tests pass.
- Review findings vs the brief:
  - The edit form read due dates/reminders back in UTC → one-day drift per
    edit east of UTC. Fixed first (`ab1be53`), with a TZ round-trip test.
  - The store is `src/store/taskStore.ts`. Backup code and the 20 MB cap
    live in `src/App.tsx`.
  - `externalId` stays optional on `addTask` input (default `null`), so
    the New Task form is untouched.
  - The pure planner creates no ids. The store action mints ids for new
    subtasks.
  - Due dates are compared by local day key, so a time-zone change does not
    turn a re-import into 107 updates.
- Game balance: the plan is worth 763 growth points and World Tree needs
  100. Decision (user, 2026-12-22): the importer stays difficulty-neutral, and
  the user archives a season after each exam (option B). No code change.

## Ranked plan
0. [x] Fix the due-date drift on edit.
1. [x] Session log + fixture in `docs/examples/`.
2. [x] Schema v5 → v6: `Task.externalId` (migrate, sanitizer, `updateTask` strips it, tests).
3. [x] `parseTaskImport` in `src/lib/task-import.ts`.
4. [x] `planTaskImport` (pure merge plan) + tests.
5. [x] `importTasks(plan)` store action.
6. [x] Header Import button + confirm dialog + status line (check in Chrome).
7. [x] Docs (task-system, roadmap, CLAUDE.md) + manual acceptance check.

## Process log
- 2026-12-22 — Step 0 committed (`ab1be53`). Step 1: fixture moved to
  `docs/examples/`, the brief kept as `docs/briefs/task-import-brief.md`.
- 2026-12-22 — Step 2: `Task.externalId`, `NewTaskInput` type, schema v6.
  `updateTask` strips it; `sanitizeExternalId` (trimmed, ≤200 chars) gives
  null for v5 saves. Tests: v5 rehydrate, persist round-trip, forged update.
- 2026-12-22 — Steps 3+4 (one commit; they share one module):
  `src/lib/task-import.ts` with `parseTaskImport`, `planTaskImport`,
  `mergeSubtasks`, `summarizeImportPlan`. `clampDifficulty` and the 20 MB
  cap (`MAX_JSON_FILE_BYTES`) moved to `store/persist.ts` and are shared with
  backups. Choices: items whose externalId lacks the `<sourceId>:` prefix are
  skipped (the missing-from-file count depends on the prefix); a duplicate id
  rejects the whole file; only *active* tasks count as missing; an update
  carries only the fields that differ; subtasks the file drops are removed
  (the file owns the subtask list). 16 tests, including the real fixture.
- 2026-12-23 — Step 5: `importTasks(plan)` in one `set()`. `addTask`
  and `updateTask` now share `buildNewTask`/`cleanUpdate` with it. Guards:
  stale updates (task completed or re-keyed since planning) and adds whose
  externalId already exists are skipped; a planned subtask keeps its tick
  only if its id still exists. Tests: order/append, in-place update with
  forged fields, stale guard, single write. (A power cut interrupted the
  session; the uncommitted edit survived intact.)
- 2026-12-23 — Step 6: the `ImportTasks` component (button, hidden input,
  confirm dialog with focus on Cancel, Escape and backdrop close) wired into
  the header. It re-plans on confirm against the live list. 3 component
  tests. Chrome check on a separate dev port (empty data): 2 own tasks +
  1 completed (stage 2, 1 fruit) → import showed "Add 107 · Update 0 ·
  Skip 0", then 109 tasks with stage and fruits unchanged; the Due view
  showed Today 3 / Upcoming 104; re-import showed Add 0 / Update 0; a
  renamed session updated in place (same id, order 3, subtask tick kept);
  it all survived a reload; the edit form showed 2026-12-26 (the date fix);
  a bad item showed in "Skipped entries"; no console errors. Found in the
  check: rows never showed the estimate. Added an `estimateLabel` chip
  (separate commit). Not checked: 390px width (Chrome refused the resize).
  The dialog reuses the Reset dialog's responsive classes.
- 2026-12-23 — Step 7: docs (task-system "Import (Phase 5)", roadmap,
  CLAUDE.md row, decision and step 8).

## Current status
All steps done. Open: none for the importer. Later ideas: an export from
the app, and a per-exam season prompt if archiving by hand gets tedious.
