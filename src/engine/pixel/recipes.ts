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
  /** Along-limb leaves only past this fraction of the limb (default 0). */
  leafStart?: number
  // ── Conifer tiers ──
  /** Leader only: spacing (px) between rings of side limbs; 0/absent = random buds. */
  tierSpacing?: number
  /** Limbs per ring (2 = left/right; 3+ adds shorter front/back limbs). */
  whorl?: number
  // ── Wood ──
  /** Pipe-model scale: radius = tips^0.35 × this. */
  thickness: number
  /** Trunk base flare (0 = none; default 0.3). */
  rootFlare?: number
  /** Bottle trunk: extra radius at ~35% of the trunk's height (baobab). */
  trunkSwell?: number
  /** Accent pixels in the leaves: blossoms, berries or glow. */
  sparkle?: { color: number; density: number }
  // ── Motion ──
  /** Spring stiffness (higher = stiffer). */
  stiffness: number
  /** How much wind moves it (higher = more). */
  flex: number
  /** How readily leaves come loose in the wind (default 1). */
  shed?: number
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
    decay: 0.5,
    maxDepth: 2,
    branchStart: 0.15,
    budChance: 0.3,
    forkChance: 0.5,
    coneExp: 1.4,
    wander: 0.04,
    upBias: 0.12,
    droop: 0.06,
    vigorDecay: 0.8,
    gamma: 0.8,
    clump: 'needle',
    clumpSize: 5,
    leafDepth: 1,
    leafChance: 0.6,
    thickness: 0.55,
    leafStart: 0.45,
    tierSpacing: 11,
    whorl: 3,
    stiffness: 1.5,
    flex: 0.6,
    shed: 0.25,
    bark: { outline: 0x150d08, dark: 0x2c1e14, base: 0x3d2b1f, light: 0x5a4030 },
    leaf: { outline: 0x0c1a0c, shades: [0x173a1a, 0x23522a, 0x31693a, 0x4a8a4c] },
  },
  maple: {
    id: 'maple',
    trunkLength: 36,
    trunkLean: 0.06,
    leader: false,
    branchAngle: 0.85,
    angleJitter: 0.22,
    decay: 0.74,
    maxDepth: 5,
    branchStart: 0.4,
    budChance: 0.34,
    forkChance: 0.85,
    coneExp: 0,
    wander: 0.08,
    upBias: 0.03,
    droop: 0.02,
    vigorDecay: 0.82,
    gamma: 0.85,
    clump: 'puff',
    clumpSize: 7,
    leafDepth: 3,
    leafChance: 0.35,
    thickness: 0.62,
    stiffness: 1,
    flex: 1,
    shed: 1.5,
    bark: { outline: 0x1f140b, dark: 0x3d2817, base: 0x5c3a1e, light: 0x7d5532 },
    leaf: { outline: 0x3a1606, shades: [0x8a3a12, 0xb8541c, 0xd4722a, 0xf0a050] },
  },
  cherry_blossom: {
    id: 'cherry_blossom',
    trunkLength: 32,
    trunkLean: 0.12,
    leader: false,
    branchAngle: 0.85,
    angleJitter: 0.22,
    decay: 0.74,
    maxDepth: 5,
    branchStart: 0.4,
    budChance: 0.3,
    forkChance: 0.85,
    coneExp: 0,
    wander: 0.08,
    upBias: 0.02,
    droop: 0.03,
    vigorDecay: 0.82,
    gamma: 0.85,
    clump: 'puff',
    clumpSize: 6,
    leafDepth: 3,
    leafChance: 0.35,
    thickness: 0.62,
    sparkle: { color: 0xfff4f6, density: 0.07 },
    stiffness: 1,
    flex: 1,
    shed: 2,
    bark: { outline: 0x1c0f08, dark: 0x33200f, base: 0x4a2c1a, light: 0x6a4430 },
    leaf: { outline: 0x5a2436, shades: [0xb05a74, 0xd97f98, 0xf4a4b8, 0xffd0d8] },
  },
  juniper: {
    id: 'juniper',
    trunkLength: 38,
    trunkLean: 0.3,
    leader: false,
    branchAngle: 0.95,
    angleJitter: 0.22,
    decay: 0.72,
    maxDepth: 5,
    branchStart: 0.4,
    budChance: 0.38,
    forkChance: 0.85,
    coneExp: 0,
    wander: 0.2,
    upBias: 0.015,
    droop: 0.03,
    vigorDecay: 0.82,
    gamma: 0.85,
    clump: 'needle',
    clumpSize: 7,
    leafDepth: 1,
    leafChance: 0.45,
    leafStart: 0.4,
    thickness: 0.66,
    sparkle: { color: 0x7f93d8, density: 0.035 },
    stiffness: 1.3,
    flex: 0.7,
    shed: 0.3,
    bark: { outline: 0x130c05, dark: 0x2d1f0e, base: 0x47331f, light: 0x6a5038 },
    leaf: { outline: 0x0f2015, shades: [0x1f3d2a, 0x2e5a3c, 0x3f7a4f, 0x5f9a6a] },
  },
  redwood: {
    id: 'redwood',
    trunkLength: 155,
    trunkLean: 0.01,
    leader: true,
    branchAngle: 1.45,
    angleJitter: 0.1,
    decay: 0.3,
    maxDepth: 2,
    branchStart: 0.2,
    budChance: 0.25,
    forkChance: 0.3,
    coneExp: 1,
    wander: 0.03,
    upBias: 0.12,
    droop: 0.05,
    vigorDecay: 0.82,
    gamma: 0.8,
    clump: 'needle',
    clumpSize: 5,
    leafDepth: 1,
    leafChance: 0.6,
    leafStart: 0.3,
    tierSpacing: 8,
    whorl: 2,
    thickness: 0.72,
    rootFlare: 1,
    stiffness: 1.8,
    flex: 0.5,
    shed: 0.25,
    bark: { outline: 0x2a120a, dark: 0x55281a, base: 0x7a3b22, light: 0x9c5232 },
    leaf: { outline: 0x0a1f0e, shades: [0x123a1a, 0x1a4a1e, 0x26602a, 0x3a7a3a] },
  },
  baobab: {
    id: 'baobab',
    trunkLength: 58,
    trunkLean: 0.03,
    leader: false,
    branchAngle: 0.95,
    angleJitter: 0.22,
    decay: 0.62,
    maxDepth: 5,
    branchStart: 0.82,
    budChance: 0.22,
    forkChance: 0.85,
    coneExp: 0,
    wander: 0.08,
    upBias: 0.05,
    droop: 0.02,
    vigorDecay: 0.82,
    gamma: 0.85,
    clump: 'puff',
    clumpSize: 5.5,
    leafDepth: 3,
    leafChance: 0.35,
    thickness: 1.15,
    rootFlare: 0.6,
    trunkSwell: 1.3,
    stiffness: 1.6,
    flex: 0.6,
    shed: 0.6,
    bark: { outline: 0x2a1c16, dark: 0x4a342a, base: 0x6d5244, light: 0x8f7262 },
    leaf: { outline: 0x1c2c14, shades: [0x3f5f30, 0x557a40, 0x6b9b5a, 0x93c07a] },
  },
  sakura: {
    id: 'sakura',
    trunkLength: 34,
    trunkLean: 0.1,
    leader: false,
    branchAngle: 0.75,
    angleJitter: 0.22,
    decay: 0.74,
    maxDepth: 5,
    branchStart: 0.4,
    budChance: 0.3,
    forkChance: 0.85,
    coneExp: 0,
    wander: 0.08,
    upBias: 0.02,
    droop: 0.05,
    vigorDecay: 0.82,
    gamma: 0.85,
    clump: 'puff',
    clumpSize: 7,
    leafDepth: 3,
    leafChance: 0.35,
    thickness: 0.62,
    sparkle: { color: 0xffffff, density: 0.09 },
    stiffness: 1,
    flex: 1,
    shed: 2.2,
    bark: { outline: 0x170c0a, dark: 0x2b1915, base: 0x3e2723, light: 0x5e4038 },
    leaf: { outline: 0x6a2a40, shades: [0xc8708a, 0xe898b0, 0xffb7c5, 0xffe0e8] },
  },
  yggdrasil: {
    id: 'yggdrasil',
    trunkLength: 50,
    trunkLean: 0.06,
    leader: false,
    branchAngle: 0.78,
    angleJitter: 0.22,
    decay: 0.72,
    maxDepth: 6,
    branchStart: 0.4,
    budChance: 0.3,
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
    thickness: 0.8,
    rootFlare: 1.2,
    sparkle: { color: 0xc8ff9a, density: 0.05 },
    stiffness: 1.4,
    flex: 0.8,
    bark: { outline: 0x140a06, dark: 0x2c1810, base: 0x4a3020, light: 0x6a4a30 },
    leaf: { outline: 0x10260e, shades: [0x22501e, 0x357a2c, 0x4a8f3f, 0x80c86e] },
  },
}

/** Every player's first species, and the fallback for unknown ids. */
export const GROVE_SPECIES = 'grove'

/** Legacy (pre-pivot) species ids still load, and draw with the nearest living recipe. */
export const LEGACY_PIXEL: Readonly<Record<string, string>> = { oak: 'grove', bamboo: 'willow', bonsai: 'juniper', ginseng: 'grove', lotus: 'sakura' }

export function pixelRecipeFor(species: string): PixelRecipe {
  const id = Object.hasOwn(LEGACY_PIXEL, species) ? LEGACY_PIXEL[species] : species
  return PIXEL_RECIPES[Object.hasOwn(PIXEL_RECIPES, id) ? id : GROVE_SPECIES]
}

/** True for playable and legacy ids (what a save may contain). */
export function isKnownSpecies(id: unknown): id is string {
  return typeof id === 'string' && (Object.hasOwn(PIXEL_RECIPES, id) || Object.hasOwn(LEGACY_PIXEL, id))
}
