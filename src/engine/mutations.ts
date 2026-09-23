import type { Mutation } from '../types'

export const MUTATION_POOL: Omit<Mutation, 'tier'>[] = [
  { id: 'thorned_bark', name: 'Thorned Bark', description: 'Bark grows defensive-looking spines' },
  { id: 'frost_bloom', name: 'Frost Bloom', description: 'Leaves take on an icy blue hue' },
  { id: 'ember_core', name: 'Ember Core', description: 'Leaves glow with ember-like particles' },
  { id: 'void_canopy', name: 'Void Canopy', description: 'Dark, star-speckled leaf canopy' },
  { id: 'crystal_bark', name: 'Crystal Bark', description: 'Bark appears as translucent crystal' },
  { id: 'ironwood', name: 'Ironwood', description: 'Dark metallic appearance to branches' },
  { id: 'moon_blossom', name: 'Moon Blossom', description: 'Flowers glow softly at night' },
  { id: 'lightning_crown', name: 'Lightning Crown', description: 'Branches crackle with electricity' },
  { id: 'shadow_root', name: 'Shadow Root', description: 'Roots extend into shadow energy' },
  { id: 'solar_flare', name: 'Solar Flare', description: 'Golden radiant leaves with warm particles' },
  { id: 'silver_leaf', name: 'Silver Leaf', description: 'Leaves turn metallic silver' },
  { id: 'bloodwood', name: 'Bloodwood', description: 'Sap glows deep red through the bark' },
  { id: 'starfall', name: 'Starfall', description: 'Tiny lights fall from the canopy' },
  { id: 'whisperwind', name: 'Whisperwind', description: 'Leaves rustle with harmonic tones' },
  { id: 'timber_giant', name: 'Timber Giant', description: 'Trunk grows thicker and more majestic' },
]

export type QiAffinity =
  | 'fire'
  | 'water'
  | 'earth'
  | 'air'
  | 'lightning'
  | 'cold'
  | 'dark'
  | 'light'
  | 'chaos'

const QI_AFFINITY: Record<QiAffinity, string[]> = {
  fire: ['Fire', 'Lava', 'Magma', 'Ember', 'Smoke', 'Ash', 'Plasma'],
  water: ['Water', 'Ice', 'Frost', 'Mist', 'Steam', 'Rime', 'Geyser', 'Salt', 'Mud', 'Acid'],
  earth: ['Earth', 'Stone', 'Sand', 'Mud', 'Crystal', 'Salt', 'Quake', 'Wood', 'Metal', 'Glass', 'Thorn', 'Vine', 'Spore', 'Poison'],
  air: ['Wind', 'Gale', 'Sound', 'Echo', 'Spore', 'Mist', 'Steam', 'Smoke'],
  lightning: ['Lightning', 'Plasma', 'Magnetic'],
  cold: ['Ice', 'Frost', 'Rime'],
  dark: ['Shadow', 'Void', 'Space', 'Night', 'Death', 'Destruction', 'Gravity'],
  light: ['Light', 'Lightning', 'Solar', 'Life', 'Creation', 'Miracle', 'Balance', 'Aether', 'Soul'],
  chaos: ['Chaos', 'Primordial', 'Fate', 'Dream', 'Soul', 'Time', 'Space', 'Gravity', 'Arcane', 'Balance', 'Aether', 'Poison', 'Acid', 'Destruction'],
}

const MUTATION_AFFINITY: Record<string, QiAffinity[]> = {
  thorned_bark: ['earth'],
  frost_bloom: ['water', 'cold'],
  ember_core: ['fire'],
  void_canopy: ['dark', 'chaos'],
  crystal_bark: ['earth'],
  ironwood: ['earth'],
  moon_blossom: ['light', 'dark'],
  lightning_crown: ['lightning', 'air'],
  shadow_root: ['dark', 'earth'],
  solar_flare: ['light', 'fire'],
  silver_leaf: ['light', 'air'],
  bloodwood: ['dark', 'fire'],
  starfall: ['light', 'chaos'],
  whisperwind: ['air'],
  timber_giant: ['earth'],
}

export function getWeightedRarity(
  mutationWeight: number,
  rng: () => number = Math.random,
): Mutation['tier'] {
  const baseChances = [
    { tier: 'common' as const, weight: 50 },
    { tier: 'uncommon' as const, weight: 30 },
    { tier: 'rare' as const, weight: 15 },
    { tier: 'legendary' as const, weight: 4 },
    { tier: 'mythic' as const, weight: 1 },
  ]

  const adjusted = baseChances.map(c => ({
    ...c,
    weight: c.weight + (c.tier === 'rare' ? mutationWeight * 2 : c.tier === 'legendary' ? mutationWeight * 3 : c.tier === 'mythic' ? mutationWeight * 4 : 0),
  }))

  const total = adjusted.reduce((a, b) => a + b.weight, 0)
  let roll = rng() * total
  for (const { tier, weight } of adjusted) {
    roll -= weight
    if (roll <= 0) return tier
  }
  return 'common'
}

export function rollMutations(
  qiHistory: string[],
  mutationWeight: number,
  rng: () => number = Math.random,
): Mutation[] {
  if (qiHistory.length === 0) return []

  const tier = getWeightedRarity(mutationWeight, rng)

  const affinityScores: Record<string, number> = {}
  for (const qi of qiHistory) {
    for (const [affinity, types] of Object.entries(QI_AFFINITY)) {
      if (types.includes(qi)) {
        affinityScores[affinity] = (affinityScores[affinity] ?? 0) + 1
      }
    }
  }

  const topAffinity = new Set(
    Object.entries(affinityScores)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 2)
      .map(e => e[0]),
  )

  let candidates: typeof MUTATION_POOL = []
  if (topAffinity.size === 0) {
    candidates = MUTATION_POOL
  } else {
    candidates = MUTATION_POOL.filter(m =>
      (MUTATION_AFFINITY[m.id] ?? []).some(a => topAffinity.has(a)),
    )
  }

  const pool = candidates.length > 0 ? candidates : MUTATION_POOL
  const selected = pool[Math.floor(rng() * pool.length)]

  return [{ ...selected, tier }]
}
