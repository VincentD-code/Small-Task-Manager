# Canopy Polish — Session Log

> **Purpose:** resumable process log. If the session gets cut off, read this file
> and pick up from `Current status`. Keep it updated after every increment.

## Goal
Canopy polish follow-up to `b5c845f` (centered puff + detached-blob cull).
Make live Pixi canopy and Grove archive thumbnails read as the same tree,
fix small visual bugs, and keep derivations cheap + tested.

## Baseline
- Branch: `alternative` (since folded into `main` and deleted, 2026-12-06)
- Committed: `b5c845f Center canopy puff on crown centroid with detached-blob cull`
- Verified clean at session start: 179/179 vitest pass, `tsc -b` clean,
  `oxlint` only pre-existing TaskFields warnings, `vite build` ok.

## Audit (2026-10-06)
Full system (see code refs in log):
- Presets: `SPECIES_CANOPY` in `src/engine/tree-growth.ts:125-140`, 14 rows,
  only `grove` live. Foliage knobs: `clusterSize`, `leafSize`, `fillDensity`.
- Derivations (pure, deterministic): `deriveCanopyBlobs:1479`,
  `deriveLeafClusters:1358`, `deriveVines:732`, `deriveAdornments:1609`,
  `deriveStrands:658`. Caps: `MAX_CANOPY_BLOBS=140`, `MAX_LEAF_MARKS=1100`,
  `MAX_VINES=16`, `MAX_ADORNMENTS=240`, `FOLIAGE_OP_BUDGET=6000`.
- Live: `paintFoliage` in `src/engine/tree-renderer.ts:248-436`.
  Order: blobs → back leaflets → glow → front → strands → vines → adornments → fruits.
  AO per leaflet: `shade * canopyShade(order) * backDim * facing`.
- Thumb: `ArchiveThumb` in `src/components/tree/TreeDisplay.tsx:21-175`.
  Same derivations, deliberate parity, but drift:
  1. No AO/light model (flat `leafColor`, ignores `m.shade/order/angle`).
  2. Oval/needle leaves are ellipses; live draws pointed-oval poly + petiole + midrib.
  3. Missing glow/petiole/midrib/vine riders/strand dots/adornment shapes.
  4. Archive nodes lack `order` (`treeGrowthStore.ts:239`) so thumb AO falls
     back to order 2 (`canopyShade=0.9`) unless we persist order later.
- Tests: `tree-growth.test.ts` foliage 231-296, blobs 386-420, vines 422-432.
  Renderer tests are smoke-only (no pixels).
- DevPanel: foliage readout, export/import/reset preset, wind toggle,
  layer-solo (no strands/adornments isolation), light flip.

## Ranked plan
1. **[DONE] Thumb oval-leaf + AO parity** — shade blobs + leaflets
   (`shade*canopyShade*backDim*facing`), pointed-oval poly for `oval` shape,
   petiole stub. Fixes "archive looks flat vs live". Small diff.
2. **[DONE] Adornment sway lockstep — per-mark sway instead of shared `swayOffset(-1,…)`**.
3. **[DONE] Solo-layer gaps — add `strands`/`adornments` to layer-solo.**
4. **[DONE] Preset tuning UX — DevPanel sliders for cluster/leaf/fill.**
5. **[DONE as investigated-no-change] Perf** — measured; derivation runs
   once per paint, worst case 0.52ms; memoization rejected (stale-mark risk).

## Process log
- 2026-10-06: session started, committed `b5c845f`, verified suite green.
  Created this file. Starting item 1: thumb AO + oval parity.
  Approach: add tiny pure helpers (shade + pointed-oval geometry) reusable by
  thumb; pass `order` through leafNodes when present (future-proof, no
  migration yet); shade blobs with `b.shade`; keep 96px thumb cheap
  (no midribs).
- 2026-10-06 item 1 done: `ArchiveThumb` now shades blobs (`shadeCss(b.shade)`)
  and leaflets (`shade*canopyShade(order)*backDim*facing`, shared `canopyShade`
  import); `oval` thumbs draw pointed-oval poly + petiole stub instead of
  ellipse; alphas match live (`0.85*dim` oval/tri, `0.9*dim` round).
  Shared `shadeCss` lives in `tree-renderer.ts` (exported, tested) so the
  component file adds no fast-refresh exports. Archive nodes still lack
  `order`, so derivation falls back to order 2 — noted as future migration.
  Verified: `tsc -b` clean, lint clean (pre-existing warnings only),
  `tree-renderer` + `tree-growth` 60/60 pass (incl. new `shadeCss` test).
- 2026-10-06 item 1 committed as `c98edf2`.
- 2026-10-06 item 2 done: adornment sway lockstep fixed. `AdornmentMark` gains
  `tipId` (anchor tip node id, set in `deriveAdornments`); `paintFoliage` now
  sways each adornment with `swayOffset(m.tipId, …)` instead of the shared
  `swayOffset(-1, …)` (same pattern as task fruits). New growth test:
  sakura stage-6 marks are deterministic, anchored to real node ids, one per
  tip (distinct phases guaranteed). Verified: `tsc -b` clean, growth+renderer
  61/61 pass.
- 2026-10-06 item 2 committed as `91d6187`.
- 2026-10-06 item 3 done: solo-layer gaps closed. `LayerSolo` gains
  `strands` + `adornments`; `getFoliageMarks` gates them like vines/blobs;
  cycle order lives in exported `LAYER_SOLO_ORDER` shared by `DevPanel`
  (no more duplicated list to drift). Tests: solo-order round-trip in
  `flags.test.ts`, strands/adornments isolation in `tree-renderer.test.ts`
  (willow strands, sakura adornments, paint smoke). Doc touch:
  `canopy-params.md` solo line now lists all layers.
- 2026-10-06 item 3 committed as `7f35ee2`.
- 2026-10-06 item 4 done: preset tuning UX. DevPanel Tree section gains
  Cluster/Leaf/Fill number inputs (ranges 0.4–2 / 0.4–2.5 / 0–2.5, fill 0 =
  no blobs) preloaded from the current species row and reloaded on species
  change; Tune canopy registers the clamped row, echoes clamped values, and
  regrows to the target stage. Engine test covers the exact merge:
  fill 0 → no blobs, out-of-range knobs clamp, cluster 2 grows clumps vs
  baseline. Doc touch: `canopy-params.md` tuning guidance mentions Tune.
- 2026-10-06 item 4 committed as `08acacb`.
- 2026-10-06 item 5 done as investigated-no-change: `startFoliageWind`
  (`tree-renderer.ts:939`) derives marks ONCE per paint setup; the per-frame
  ticker only repaints cached marks — the O(m·n) cull never runs per frame.
  Measured `deriveCanopyBlobs` (200-run avg, stage-10 trees): grove 140
  nodes/38 marks 0.36ms, yggdrasil 175/33 0.38ms, sakura 126/39 0.28ms,
  worst case custom fill 2.5: 175 nodes/121 marks 0.52ms. Memoization would
  risk stale marks (custom rows, solo flag, light, fruits all feed the
  derivation) to save ~0.5ms on rare events (growth, season change, dev
  actions). No code change; bounds already enforced by `MAX_CANOPY_BLOBS`
  (tested) + growth-termination fuzz (tested). Scratch benchmark deleted.

## Current status
- All 5 items DONE. Items 1–4 committed (`c98edf2`, `91d6187`, `7f35ee2`,
  `08acacb`); item 5 is a no-change investigation, only this log is new.
- Working tree: only `docs/sessions/canopy-polish-session.md` modified (this file).
- Next: commit this log, then pick the next workstream (e.g. trunk/bark
  follow-up, or archive `order` persistence for exact thumb AO).
- How to resume: read this file → `git log --oneline -5` → `git status --short`
  → run `npm run typecheck` + `npm test` → continue at Next above.
