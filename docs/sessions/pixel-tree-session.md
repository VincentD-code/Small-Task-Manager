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

- 2026-12-24 — Phase 3a, live Tree tab switched (`PixelTreeCanvas`):
  whole-pixel scale fitted to 215 tree px, wind, tap shakes the tree,
  completion infuses growth over 2.5 s with sap glow (also growth earned
  on another tab since the tree was last shown), fruits anchored to
  branches grown when earned (`pixel/fruits.ts`, stable, cap 300),
  hover/tap labels, Taskwood ghost bark, wilt tints leaves olive, a seed
  at 0 points. The store still grows the old nodes for the Grove until
  phase 5. Checked in Chrome. 482 tests.

- 2026-12-24 — Phase 3b: Grove thumbnails and saved pictures use the
  still renderer (`pixel/still.ts` + `platform/pixel-paint.ts`, whole-pixel
  scale); the full-size Grove view and the time-lapse reuse the live
  canvas (wind; time-lapse grows smoothly between frames via
  `framePoints`). Archives show `archivePoints` (fruit points, floored at
  the final stage's threshold) until v13 stores final points. Checked in
  Chrome (thumbs, full size, time-lapse, 1600×900 picture off screen).

- 2026-12-24 — Phase 4, motion (`pixel/motion.ts`, pure and capped): uneven
  gusts (`gustAt`), fruits as pendulums, new fruits pop in once their
  branch has grown and bounce it (also those earned on another tab),
  sparks for D9–10 and World Trees, leaves loosened by gusts and taps
  (`shed` per species, cap 90 particles). Fixed: the Wind and Particles
  settings did nothing on the pixel tree; the completion burst had no
  listener; a 0 ms infusion (scrubbing the time-lapse) could flash the
  seed for a frame. Checked in Chrome.

- 2026-12-24 — Phase 5: schema v13 (live tree = species, seed,
  `grownPoints`; archives = `finalPoints` + `carry`, no nodes). Restored
  "the tree never shrinks" (phase 3 let it shrink on undo). Removed Pixi,
  the old growth / foliage / render code, canopy presets and their Dev
  tools; species ids now come from `pixel/recipes.ts`. A real v12 save
  (119 KB) migrated in Chrome to the same tree and Grove (2.4 KB).
  Released as 0.8.0.

- 2026-12-24 — Follow-up, ground and backgrounds (user: the trunk clips
  into a ground strip that is far too small; wants a proper pixel-art merge
  and many unlockable backgrounds; a roots *system* was offered and
  declined). Cause: trunk stamps were centred on the ground line, so half
  of a thick base hung below a 3 px strip. Now the trunk flares into
  surface roots with cover over them, on a full ground plane; 18 scenes in
  `pixel/scenery/`; unlocks in `domain/scene-unlocks.ts`; schema v14.
  Tuned on contact sheets (all scenes × four hours), then checked in
  Chrome. Released as 0.9.0.

## Current status
Done. All phases shipped in 0.8.0, ground and backgrounds in 0.9.0; the
old style stays on `archive/pixi-tree` / tag `pixi-tree-final`.
