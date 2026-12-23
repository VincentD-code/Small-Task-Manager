/**
 * Pixel-tree species recipes (docs/briefs/pixel-tree-brief.md). A species
 * is data: how it branches, how it bends, its leaves, palette and how it
 * moves. The generator (`skeleton.ts`) and the rasterizer (`raster.ts`)
 * read only this. Lengths are in buffer pixels at the reference height
 * (200 px); angles in radians, 0 = straight up, positive = to the right.
 */

export type ClumpShape = 'puff' | 'needle' | 'curtain'

export interface PixelRecipe {
  id: string
  // ── Trunk / leader ──
  /** Trunk length to its first fork or the top (px). */
  trunkLength: number
  /** Lean of the trunk's base angle (rad, seeded sign). */
  trunkLean: number
  /** A strong single leader runs to the top (conifers). */
  leader: boolean
  // ── Branching ──
  /** Side-limb angle off the parent (rad). */
  branchAngle: number
  angleJitter: number
  /** Child length = parent length × decay. */
  decay: number
  /** Deepest limb level (trunk = 0). */
  maxDepth: number
  /** Buds only break past this fraction along a limb. */
  branchStart: number
  /** Chance per segment joint that a bud breaks (past branchStart). */
  budChance: number
  /** Chance a limb ends by forking in two (else it stops). */
  forkChance: number
  /** Leader only: side-limb length shrinks toward the top by (1-h)^coneExp. */
  coneExp: number
  // ── Bending ──
  /** Per-joint random wander (rad). */
  wander: number
  /** Per-joint pull toward straight up (0..1 of the current angle). */
  upBias: number
  /** Per-joint pull downward, scaled by depth/maxDepth (rad). */
  droop: number
  // ── Growth timing ──
  /** Growth speed falls by this factor per depth level. */
  vigorDecay: number
  /** Birth curve: birth = frac^gamma (lower shows more tree early). */
  gamma: number
  // ── Leaves ──
  clump: ClumpShape
  /** Clump radius (px). */
  clumpSize: number
  /** Leaf clumps also along limbs of at least this depth. */
  leafDepth: number
  /** Chance per eligible segment of an along-limb clump. */
  leafChance: number
  // ── Wood ──
  /** Pipe-model scale: radius = sqrt(tips carried) × this. */
  thickness: number
  // ── Motion ──
  /** Spring stiffness (higher = stiffer). */
  stiffness: number
  /** How much wind moves it (higher = more). */
  flex: number
  // ── Palette (0xRRGGBB) ──
  bark: { outline: number; dark: number; base: number; light: number }
  leaf: { outline: number; shades: [number, number, number, number] }
}

export const PIXEL_RECIPES: Readonly<Record<string, PixelRecipe>> = {
  grove: {
    id: 'grove',
    trunkLength: 42,
    trunkLean: 0.06,
    leader: false,
    branchAngle: 0.7,
    angleJitter: 0.22,
    decay: 0.74,
    maxDepth: 6,
    branchStart: 0.4,
    budChance: 0.32,
    forkChance: 0.85,
    coneExp: 0,
    wander: 0.08,
    upBias: 0.03,
    droop: 0.02,
    vigorDecay: 0.82,
    gamma: 0.85,
    clump: 'puff',
    clumpSize: 8,
    leafDepth: 3,
    leafChance: 0.35,
    thickness: 0.62,
    stiffness: 1,
    flex: 1,
    bark: { outline: 0x1f140b, dark: 0x3d2817, base: 0x5c3a1e, light: 0x7d5532 },
    leaf: { outline: 0x15240f, shades: [0x2a4a22, 0x3d6b30, 0x56893f, 0x7cae55] },
  },
  willow: {
    id: 'willow',
    trunkLength: 38,
    trunkLean: 0.14,
    leader: false,
    branchAngle: 0.75,
    angleJitter: 0.25,
    decay: 0.78,
    maxDepth: 5,
    branchStart: 0.35,
    budChance: 0.3,
    forkChance: 0.8,
    coneExp: 0,
    wander: 0.1,
    upBias: 0.02,
    droop: 0.14,
    vigorDecay: 0.85,
    gamma: 0.85,
    clump: 'curtain',
    clumpSize: 6,
    leafDepth: 2,
    leafChance: 0.6,
    thickness: 0.6,
    stiffness: 0.55,
    flex: 1.6,
    bark: { outline: 0x22160c, dark: 0x4a3020, base: 0x6b4226, light: 0x8c6040 },
    leaf: { outline: 0x1e2c17, shades: [0x3c5530, 0x557a43, 0x6f9a58, 0x9cc27a] },
  },
  pine: {
    id: 'pine',
    trunkLength: 140,
    trunkLean: 0.02,
    leader: true,
    branchAngle: 1.35,
    angleJitter: 0.12,
    decay: 0.55,
    maxDepth: 2,
    branchStart: 0.12,
    budChance: 0.6,
    forkChance: 0.5,
    coneExp: 1.4,
    wander: 0.04,
    upBias: 0.12,
    droop: 0.06,
    vigorDecay: 0.8,
    gamma: 0.8,
    clump: 'needle',
    clumpSize: 9,
    leafDepth: 1,
    leafChance: 0.75,
    thickness: 0.55,
    stiffness: 1.5,
    flex: 0.6,
    bark: { outline: 0x150d08, dark: 0x2c1e14, base: 0x3d2b1f, light: 0x5a4030 },
    leaf: { outline: 0x0c1a0c, shades: [0x173a1a, 0x23522a, 0x31693a, 0x4a8a4c] },
  },
}

export const DEFAULT_PIXEL_RECIPE = PIXEL_RECIPES.grove

export function pixelRecipeFor(species: string): PixelRecipe {
  return PIXEL_RECIPES[species] ?? DEFAULT_PIXEL_RECIPE
}
