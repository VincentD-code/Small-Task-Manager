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

- 2026-12-24 — User approved the look; asked for more detail and said
  pine's leaves hid its branches ("a trunk with a bush on it"). Added:
  conifer tiers (rings of limbs, `tierSpacing`/`whorl`), `leafStart`
  (needles on outer limbs only), contours between leaf clumps (owner
  layer), stray single leaves, bark streaks, trunk flare/bottle swell from
  rest heights (keeps growth monotonic), accent pixels (blossom, berries,
  glow). Phase 2: all ten recipes (+ legacy mapping), tuned in Chrome;
  pipe exponent 0.35 and flare 0.3 (broadleaf trunks bulged). 12 tests.

## Current status
Phases 1–2 done. Next: phase 3, switch every view to the pixel tree
(live with infusion, fruits, hover/tap, wilt, Taskwood; Grove;
full-size; time-lapse; pictures).
