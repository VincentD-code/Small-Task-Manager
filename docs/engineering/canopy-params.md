# Canopy Parameters

Every tree shape lives in one table: `SPECIES_CANOPY` in
`src/engine/tree-growth.ts`. Each row is a **preset** (GenTree-style):
tweak numbers, keep the simulation code untouched. Custom rows can be
registered at runtime from DevPanel (Tree → Export/Import preset) and
persist (via `src/platform/canopy-presets.ts`) in `localStorage` under `task-tree-custom-canopies` (versioned;
corrupt rows are skipped, never fatal).

A custom row with a built-in id (e.g. `maple`) is a **retune**: it applies
only in dev mode (`setBuiltinCanopyOverrides`, set at boot by
`platform/canopy-presets.ts`), so experiments never reshape real trees.
Brand-new ids always use their row. Rows are local only (not in backups)
and Reset clears them.

All rows pass through `clampCanopy()` on read: numbers are finited,
densities live in 0..1, counts are integers ≥ 0, envelopes keep positive
radii. Growth with a clamped row always terminates (fuzz-covered in
`tree-growth.test.ts`).

## Skeleton (space colonization)

| Knob | Range | What it does | Exemplars |
|---|---|---|---|
| `influenceRadius` | 1–60 | How far a branch feels attraction points; large = bushy reach | yggdrasil 38, bonsai 22 |
| `killRadius` | 0.5–20 | Colonized points die this close to wood; small = denser twigs | pine 3.5, baobab 4.5 |
| `segmentLength` | 0.5–12 | Branch step per iteration; large = coarse/fast crown | bamboo 4, bonsai 2.6 |
| `sunlightBias` | −1–1 | Upward pull on crown growth; negative weeps | pine 0.5, willow −0.2 |
| `jitter` | 0–1 | Random turn per step; high = gnarled | juniper 0.28, redwood 0.1 |
| `apical` | 0–1 | Leader straightness (jitter damping on order-0) | pine 0.9, maple 0.4 |
| `distribution` | even \| topHeavy \| random | Which lobes attract growth; conifers pile upward | pine/redwood topHeavy, willow random |
| `crownPoints` / `replenish` | 0–2000 / 0–500 | Initial + per-iteration attraction budget | yggdrasil 380/60, bonsai 220/30 |
| `trunkGuideTop` | 0–88 | How high trunk guides reach; low = tall trunk | redwood 24, bonsai 48 |

## Wood (renderer)

| Knob | Range | What it does | Exemplars |
|---|---|---|---|
| `maxThickness` / `thicknessScale` | 1–20 / 0.1–3 | Pipe-model trunk mass | baobab 7/0.9, bamboo 3/0.6 |
| `taperStart` / `taperEnd` | 0.2–2 / 0.1–2 | Base→tip width mults; equal = columnar | pine end 0.45, baobab 1.2/0.9 |

## Foliage (derived, never persisted)

| Knob | Range | What it does | Exemplars |
|---|---|---|---|
| `clusterSize` | 0.4–2 | Canopy blob radius mult (clump scale) | maple 1.1, pine 0.85 |
| `leafSize` | 0.4–2.5 | Leaflet length mult | willow 1.1, pine 0.9 |
| `fillDensity` | 0–2.5 | Blob/top-puff emission mult; 0 = no filler | sakura 1.15 |

Global (not per-species): `LEAF_CULL_DIST = 3` (ancestor walk),
`LEAF_DENSITY = 0.8`, `LEAVES_START_RATIO = 0.4` (outer-growth gate),
`foliageRamp(stage)` 0 → 0.55 → 0.8 → 0.9 → 1 (seedling to full),
`FOLIAGE_OP_BUDGET = 6000` paint ops (midribs auto-drop past 800 leaflets).

Leaf silhouette follows family: needle → needle, lance → triangle,
blossom → five-petal rosette, broadleaf → pointed oval. Light direction
(`task-tree-light`, ←/→ toggle on the Tree tab) mirrors all speculars.

## Grounding

| Knob | Range | What it does |
|---|---|---|
| `rootCount` / `rootDepth` / `rootSpread` | 0–12 / 0–30 / 0–60 | Roots from stage 1 stubs (2) to full ~stage 7 |

## Tuning guidance

- Start from the closest species preset, change one knob, regrow in
  DevPanel (Tree → species + stage). Foliage knobs (Cluster/Leaf/Fill) are
  editable inline via Tune canopy (clamped + regrown); deeper knobs still go
  through Export/Import. Use Render → Cycle layer solo to
  inspect blobs/back/front/vines/strands/adornments/fruits separately.
- Dense too fast: lower `replenish`, raise `killRadius`, or drop
  `fillDensity` before touching the skeleton.
- New species: Import preset validates atomically — bad files never
  half-apply. Keep `crown`/`lobes` inside 0..100 × 0..88.
