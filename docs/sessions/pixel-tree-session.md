# Pixel tree — session log

## Goal
A procedural pixel tree that grows organically from completed tasks and
moves with spring-based wind, replacing the Pixi space-colonization tree.
Spec: `docs/briefs/pixel-tree-brief.md`.

## Baseline
v0.7.0, 466 tests, schema v12. Old style archived on `archive/pixi-tree`
/ tag `pixi-tree-final`.

## Ranked plan
See CLAUDE.md step 11 (phases 0–5).

## Process log
- 2026-12-23 — Phase 0: archive branch + tag pushed; brief written.

- 2026-12-23 — Phase 1 spike: `src/engine/pixel/` (recipes, skeleton
  generator with birth values, pose + pipe model, wind springs, raster) and
  the Dev-tab lab (`features/dev/PixelTreeLab.tsx`). Tuned in Chrome:
  breadth-first growth so caps trim twigs evenly (depth-first left one side
  bare), even clump thinning, pipe exponent 0.4 (√ made trunks too fat),
  wood never thins when a twig is born (found by the monotonic test).
  Perf: generate ≤ 2 ms, full frame 2–5.5 ms at 320×200. 10 tests.

## Current status
Phase 1 done; **waiting for the user's review of the look** (Dev tab →
"Pixel tree (spike)"). Known spike gaps: pine's cone not sharp yet, big
crowns read as one mass (inner clump contours would help), no fruits,
no tap-to-shake on the canvas (button only).
