# Art Style

## Visual Direction

Peaceful. Minimal. Soft.

### Inspirations
- Chinese ink painting
- Watercolor
- Bonsai gardens
- Studio Ghibli forests
- Xianxia landscapes

---

## Audio

### Nature Sounds
- Wind
- Rain
- Bamboo
- Birds

### Music
- Soft guqin music
- Flowing water

---

## Tree Rendering

Rather than drawing every tree by hand, trees are built with a **procedural growth system**:

1. Store branch nodes and their connections
2. Use growth rules to extend branches over time
3. Attach leaves, flowers, and fruit based on species and mutation
4. Apply color palettes and particle effects for different mutations

This approach gives potentially **thousands of unique trees** without creating thousands of art assets.

### Growth notes (see `src/engine/tree-growth.ts`)

- Seeded space-colonization: trunk guide + elliptical crown samples, nearest-node
  pull within `influenceRadius`, point kill within `killRadius`, averaged pull +
  `jitter` → `segmentLength` steps. `sunlightBias > 0` grows up, `< 0` weeps
  (willow). Crown sampler trims the bottom fringe so branches stay above ground.
- Pipe model: `thickness = sqrt(area) * thicknessScale`, order-independent.
- Nodes are clamped to `0..100 × 0..GROUND_Y`; stalled trees terminate instead of
  spinning. Roots emerge at stage 3 and scale to full size ~stage 7.
