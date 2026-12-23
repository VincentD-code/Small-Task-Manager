# Overhaul — Session Log

> **Purpose:** resumable process log. If the session gets cut off, read this file
> and pick up from `Current status`. Keep it updated after every increment.

## Goal
A full review and overhaul of the project (user request, 2026-12-23):
1. organise everything logically;
2. find and fix errors in code, logic and docs so the whole project
   agrees;
3. list every possible improvement for the user to choose from.

The review and choices are in `docs/overhaul-review.md` (IDs E*, D*, O*, I-*).

## Baseline (2026-12-23)
- `main` at `e2fd350`: 278/278 tests, and lint, typecheck and build clean
  locally.
- CI green except deployment: the Pages environment protection only allows
  the old default branch (user action, see the review's top section).

## Ranked plan
(see the review's Part 4; waits for the user's ticks)
1. [ ] User: Pages environment + default branch.
2. [ ] E1–E5 with tests (+ TZ matrix I-Q2).
3. [ ] D1–D10 with the docs tree (O8).
4. [ ] O1–O7 in small renames/splits, then O9–O10.
5. [ ] E6–E20.
6. [ ] I-P1 desktop app.
7. [ ] Ticked improvements.

## Process log
- 2026-12-23 — Reviewed every file: config, CI, `src/**` (lib, store,
  components, engine outlines + hot spots), all docs. Verified E1 in
  Europe/Berlin (completed 00:30 → reset 01:30 the same day). Wrote
  `docs/overhaul-review.md`. No code changed yet.

## Current status
Review delivered. Waiting for the user to tick and annotate the review.
Next: step 2 (E1–E5) once confirmed.
