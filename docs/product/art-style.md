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

Trees are **procedural pixel art**: nothing is drawn by hand or stored as a
shape. A species recipe, a seed and a number of growth points (0–100)
always give the same tree. The full design is in
[pixel-tree-brief.md](../briefs/pixel-tree-brief.md); the code is in
`src/engine/pixel/`:

| File | Step |
|---|---|
| `recipes.ts` | Species as data: branching, bending, leaves, palette, stiffness, how readily leaves fall |
| `skeleton.ts` | Grows the full-size tree once: limbs of short segments that wander, reach for light and droop, buds and forks, leaf clumps. Each part gets a **birth value** in growth points |
| `pose.ts` | The tree at `P` points: what is born, how thick (pipe model), where it sits once the wind is added |
| `wind.ts` | Breeze and uneven gusts; every segment is an angular spring |
| `motion.ts` | Swinging fruits, their pop-in, loose leaves, sparks |
| `fruits.ts` | Which branch each fruit hangs from |
| `raster.ts` | Draws the pose into a pixel buffer: outlined bark with a light side, leaf masses in four dithered tones, fruits |
| `still.ts` | Windless pictures for the Grove and saved PNGs |

Rules of the look:

- A tree is about 200 pixels tall, always enlarged by a whole number so
  pixels stay square and crisp.
- Light comes from one side (Settings → Tree), across bark, leaves and
  fruits.
- A fruit's colour and size show its difficulty; D9–10 fruits have a halo.
- Hard caps: 1600 segments, 400 leaf clumps, 300 fruits, 90 loose particles.

To try a species, seed or growth value, use the **Pixel tree lab** on the
Dev tab. To add a species: a recipe in `recipes.ts` and a milestone in
`domain/species-unlocks.ts` (a test keeps the two lists in step).

The earlier vector style (Pixi.js, space colonization) is on branch
`archive/pixi-tree`, tag `pixi-tree-final`.
