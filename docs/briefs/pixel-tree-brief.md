# Pixel tree — brief (2026-12-23)

Replace the Pixi space-colonization tree with a **procedural pixel tree
that grows organically** and moves with a light spring simulation. The
old style is archived on branch `archive/pixi-tree` / tag
`pixi-tree-final` (v0.7.0).

## What the user asked for

- Procedurally generated, pixel art, "fine-ish" resolution.
- Flexible motion: leaves and branches shaking in the wind, species that
  feel different.
- **Organic growth instead of jumping between stages**: completing a task
  infuses growth and the tree visibly grows from it.
- Archive the old style first (done).

## Decisions

| Question | Decision |
|---|---|
| Pixel size | Fine-ish: the stage is drawn into a buffer about **200 px tall**, scaled up by a whole number with crisp pixels |
| Existing Grove trees | **Regrown in the new style** from their seed and species, fruits kept (consistent Grove; the old look stays in the archive branch) |
| Look | Original, procedural, no reference to copy |
| Taskwood view | **Kept**: in pixels it's just a ghost bark palette (cheap) |
| Physics | **Our own spring skeleton**, not a rigid-body engine (Matter/Rapier would be floppy, heavier, and Rapier's WASM is blocked by the CSP) |
| Renderer | **One CPU pixel rasterizer** for every view (live, Grove, full-size, time-lapse, pictures); Pixi is removed at the end |

## Organic growth model

The core change: growth is a **continuous number**, not 11 stages.

1. **Growth points `P`** stay as today: the sum of each fruit's growth plus
   carry, World Tree at 100. Stages remain as *milestones*
   (`stage = floor(√P)`): stage names, "pts to next stage", achievements and
   unlocks keep working unchanged.
2. **The full-grown skeleton is generated once** from `(species, seed)`:
   every segment and leaf clump gets a **birth value** in points (0–100),
   from a growth simulation that spends "biomass" in a natural order: the
   trunk first, then main limbs, then twigs, tips extending outward.
3. **Drawing at `P`** shows each segment born before `P`, its length easing
   in over a short span after its birth (tips elongate smoothly), and
   thickness following the pipe model over what is visible (the trunk
   thickens as the crown fills). Leaf clumps bud, then open. `P` near 0
   shows the species' seedling, from the same generator.
4. **Infusion:** when a task is completed, `P` animates from the old value
   to the new one over a few seconds (eased), with a light pulse of sap
   travelling up from the roots, so new growth visibly unfurls. On load the
   tree simply appears at its current `P`.
5. **Fruits are anchored at completion:** each fruit hangs on a segment
   chosen (by its id) among those born before the `P` reached when it was
   completed, so it never moves as the tree grows, and swings with its
   branch.
6. **Monotonic and deterministic:** everything visible at `P` is visible at
   any larger `P`; the same species, seed and `P` always draw the same tree.
   Time-lapse becomes a smooth animation of `P` over the season.

## Motion (visual only, never saved)

- Each segment is an **angular spring** toward its rest angle relative to
  its parent; stiffness and mass per species (willow whips, pine barely
  moves). Fixed 60 Hz step, positions by forward kinematics from the root.
- **Wind**: a smooth gust field travelling across the stage, plus a base
  breeze.
- **Leaf clumps and fruits**: small springs and pendulums on top of the
  branch motion, so they flutter.
- **Particles** (falling leaves, petals, a fruit's bounce): Verlet points
  with gravity and a ground line.
- **Interactions**: tap shakes the tree; a rooted fruit bounces its branch.
- **Gentle wilt** becomes droop on the rest angles plus a palette shift.
- Reduced motion: no simulation (still tree). Hidden tab: paused.

## Rendering

- Per frame: posed skeleton → pixel buffer (`Uint32Array`) → `ImageData`
  on a small canvas → drawn scaled up with smoothing off.
- Branches: thick pixel lines with light-side shading and a 1 px darker
  outline; leaf clumps: noisy blobs with a 3–4 shade palette ramp and
  dithering; fruits: small sprites in their difficulty colour with a
  highlight.
- The same function draws thumbnails and pictures (smaller or larger
  buffers), so the live view and the Grove match by construction (no
  parity tests between two painters any more).
- Sky, weather and birds stay as DOM layers.

## Species as recipes

Each species is data: branching (angles, decay, apical dominance, single
leader), trunk shape (bottle, straight, leaning), droop, leaf-clump shape
and size, palette, extras (blossoms, needles, hanging strands, glow),
spring stiffness and mass. Ten playable species; legacy ids map to the
nearest recipe.

## Data

- Schema **v13**: the live tree stores `species` and `seed` (no node
  arrays); archive entries store `species`, `seed`, `finalPoints`, fruits
  and goal. Migration computes `finalPoints` for old archives from their
  fruits (at least their old stage's points, at most 100) and drops node
  arrays. Old backups still import; a v13 backup won't load in v0.7.
- Caps: segments, leaf clumps, particles, simulated joints (with tests).

## Phases

0. **Archive** the old style (done).
1. **Spike** (Dev tab only, current tree untouched): generator with birth
   values, rasterizer, springs and wind for grove, willow and pine; a lab
   with growth and wind sliders and an "infuse" button. **The user reviews
   screenshots/GIF before anything is replaced.**
2. **All ten species** + tests: determinism, caps, monotonic growth, stable
   fruit anchors.
3. **Switch the views**: live tree (infusion, fruits, hover/tap, wilt,
   Taskwood), Grove, full-size view, time-lapse, pictures.
4. **Motion polish**: gusts, tap to shake, fruit bounce, falling leaves.
5. **Migration and cleanup**: v13, remove Pixi and the old engine and
   painter, docs, release.
