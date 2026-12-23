# Art Style

## Visual Direction

Peaceful. Minimal. Soft.

### Inspirations
- Chinese ink painting
- Watercolor
- Bonsai gardens
- Studio Ghibli forests

---

## Audio

Sound is opt-in and synthesized with Web Audio (no audio files): soft
chimes on completion (brighter with difficulty), a short fanfare on
unlocks, and a low swell for a new season. There is no ambient music or
nature sound today (ideas: [wild-ideas.md](wild-ideas.md), W4).

---

## Tree Rendering

Rather than drawing every tree by hand, trees are built with a **procedural growth system**:

1. Store branch nodes and their connections
2. Use growth rules to extend branches as tasks complete
3. Attach leaves plus one rainbow fruit per completed task (hue/size/shape = difficulty)
4. Apply glow halos and particle effects for the hardest tasks (D9-10)

This approach gives potentially **thousands of unique trees** without creating thousands of art assets.

### Growth notes (see `src/engine/tree-growth.ts`)

- Seeded space-colonization skeleton + recursive twig detail (hybrid model).
  Trunk guides + multi-lobe crown envelopes (pines grow stacked tiers, oaks
  three lobes), nearest-node pull within `influenceRadius`, point kill within
  `killRadius`, averaged pull + `jitter` → `segmentLength` steps.
  `sunlightBias > 0` grows up, `< 0` weeps (willow). Crown sampler trims the
  bottom fringe so branches stay above ground.
- Branch orders 0 (trunk) → 3 (twig): forks step up a level, capped at 3.
  Apical control damps leader jitter for pines/redwoods, bushes out oaks.
- Continuous growth: per-iteration drip (interior + envelope shell + trunk
  guides) plus a self-organizing loop — pre-shed opens gaps, SCA regrows,
  twig fill guarantees late-stage detail, interior thinning with reparenting
  keeps crowns airy. Every stage changes geometry through stage 10.
- Pipe model: `thickness = sqrt(area) * thicknessScale`, order-independent.
- Nodes are clamped to `0..100 × 0..GROUND_Y`; twigs stay inside the envelope
  and off the sky clamp. Fully-grown means stage-capped; corrupt trees heal
  via targeted trunk rebuild. Roots emerge at stage 3, full size ~stage 7.
- Rendering (`tree-renderer.ts` + `branch-mesh.ts`): tapered curved strips
  with root flare instead of uniform strokes (flag-gated spike).
  Species taper (`taperStart/taperEnd`), bark grain lines flanking the
  trunk (highlight follows the light flag), and seedling stub roots from
  stage 1. Smoother arcs via subdivided strips with stronger turn response.
- Foliage is recursive clusters, not tip dots: golden-angle leaflets with
  petioles, midribs, and per-leaf shading in four families (needle, lance,
  blossom, broadleaf), one soft halo per tip when glowing. Same derivation
  feeds live rendering, growth animation (reveal-gated), and thumbnails.
- Canopy volume (see `docs/engineering/canopy-params.md`): along-branch fill up to 3
  ancestors behind each tip with an outer-growth density gate, soft blob
  filler plus a guaranteed top puff, back/front depth layers, sagging
  vines between branch points, and leaf-shape silhouettes per family
  (needle, triangle, five-petal rosette, pointed oval). Density ramps
  explicitly with stage (`foliageRamp`: seedlings airy, full from stage 4).
  Directional light (`task-tree-light`, Tree-tab toggle) mirrors every
  specular and biases leaflet facing shade. Paint-op budget (6000) with
  automatic midrib dropout past 800 leaflets; layer-solo debug lens in
  DevPanel. Canopy rows are versioned presets with import/export,
  guardrail clamping, and custom species support.
- Bark and depth without textures: fissure lines + fork collars on trunk and
  main limbs; canopy AO darkens older inner wood. Wind is two layers: a
  GPU-cheap container breeze plus per-tip-phase foliage sway (leaves, strands,
  adornments) on a cached derivation — branches never repaint for wind.
  Reduced-motion and the `task-tree-wind` flag fall back to static.
- Ten playable species (grove plus nine unlocked by milestones, see
  [task-tree.md](task-tree.md#the-tree)); `oak`, `bamboo`, `bonsai`,
  `ginseng` and `lotus` are render-only legacy rows for old archives.
  Bamboo's jointed-culm mode stays in the engine for a future species.
