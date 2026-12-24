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

## Ground and backgrounds

- **Foot of the tree** (`raster.ts`: `trunkFoot`, `drawFoot`,
  `drawCover`): the trunk widens into buttresses, five surface roots run
  out and sink, and the scene's cover (grass, drift or stones) is drawn
  over them. All of it scales with the trunk's radius, so it grows with the
  tree. The crown lays a dithered shade on the ground. Nothing is drawn
  below the foot, and limbs level out above the ground (`LIMB_FLOOR`).
- **Frame**: the foot sits 30 tree px above the lower edge and the horizon
  22 px above the foot, so the ground reaches behind and in front of the
  tree. Views keep room for 240 × 236 tree px (`still.ts`).
- **Scenes** (`pixel/scenery/`): `painter.ts` has the brushes (dithered
  sky, clouds, ridges, tree lines, water, ground, props), `scenes.ts` one
  short recipe per background, back to front. Coordinates are tree px from
  the tree's middle, so wide views just show more at the sides. Colours are
  written for daylight; `inLight` tints them for dawn, dusk and night, and
  distance fades into the horizon, which keeps the tree in front readable.
- A scene is painted once per size, hour and light side; the tree is laid
  over it every frame.
- **Adding one**: a recipe in `scenes.ts` and a row in
  `domain/scene-unlocks.ts` (a test keeps them in step). Look at it in the
  Dev tab's pixel tree lab, which shows every scene at every hour.
