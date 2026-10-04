# Plant Anatomy

This is the coolest part — mapping cultivation concepts to plant anatomy.

## Mapping

| Cultivation | Plant |
|---|---|
| Dantian | Seed |
| Meridians | Branches |
| Qi Flow | Sap |
| Acupoints | Leaves |
| Soul | Roots |
| Core | Tree Heart |
| Spirit Root | Root System |
| Dao | Tree Species |

---

## Tree Species

Implemented roster (14):
- Oak
- Willow
- Cherry Blossom
- Pine
- Bamboo
- Maple
- Juniper
- Redwood
- Bonsai
- Ginseng
- Lotus
- Yggdrasil
- Baobab
- Sakura

Each species has different:
- Branch shapes (procedural canopy parameters)
- Leaf / trunk / glow colors
- Root spread and depth
- Stat bonuses and tradeoffs (some bonuses are negative by design, e.g. fragile streaks or lower absorption, floored so they can never invert rewards)

Further species (Birch, Cedar, Wisteria, Peach Tree, Plum Blossom, Banyan) are roadmap candidates, not yet implemented.

---

## Tree Stats

Each tree species has base stat values that determine its playstyle. Stats can be upgraded across rebirths by spending Spirit Essence.

| Stat | Description |
|---|---|
| **Realm Cap** | Maximum cultivation rank the tree can reach before needing a cap increase |
| **Qi Absorption** | Multiplier on Qi earned per task |
| **Streak Grace** | Extra grace days before the streak resets (base: 0, plus species bonus and stored event days) |
| **Sub-realm Gain** | Extra sub-realms gained per rebirth beyond the base (base: max(1, rank/5) + realmCap levels) |
| **Mutation Weight** | Probability bonus toward rolling rarer mutation tiers |
| **Insight Rate** | How fast Enlightenment points accumulate |
| **Luck** | Affects all random rolls — rewards, events, mutation rolls |
| **Rebirth Essence** | Bonus Spirit Essence earned on each rebirth |
| **Difficulty Bonus** | Extra multiplier for tasks at difficulty 8+ |

---

## Mutation System

Mutations are **non-linear**. There are no fixed paths — each rebirth, the tree has a chance to gain a mutation modifier drawn from a global pool. Mutations can go forward, backward, or sideways.

### Mutation Tiers

| Tier | Rarity | Visual Impact |
|---|---|---|
| Common | High | Minor color shift, slightly different leaves |
| Uncommon | Moderate | New leaf shape, subtle glow, different flowers |
| Rare | Low | Major color change, particle effects, bark texture |
| Legendary | Very Low | Full visual overhaul, unique particles, aura |
| Mythic | Extremely Low | Completely unique form, animated effects, custom sounds |

### Mutation Examples (Not a Path — full roster is 15)

- Thorned Bark — adds defensive-looking spines to branches
- Frost Bloom — leaves take on an icy blue hue
- Ember Core — leaves glow with ember-like particles
- Void Canopy — dark, star-speckled leaf canopy
- Crystal Bark — bark appears as translucent crystal
- Ironwood — dark metallic appearance to branches
- Moon Blossom — pale blossoms that glow softly at night (adds flowers to any species)
- Lightning Crown — branches crackle with electricity
- Shadow Root — roots extend into shadow energy
- Solar Flare — golden radiant leaves with warm particles (adds golden blossoms)
- Silver Leaf — silver-white foliage
- Bloodwood — deep red bark with a red glow
- Starfall — white glow with star-white blossoms on any species
- Whisperwind — pale cyan foliage with a soft glow
- Timber Giant — much thicker trunk and branches (1.3x)

These are individual modifiers — a tree could have any combination, or none at all. A tree could mutate to Thorned Bark one rebirth, lose it the next, and gain Frost Bloom instead.

### Qi Influence

The type of elemental Qi you accumulate during a lifetime influences which mutations roll. For example:

- High **Fire, Lava, Ember, Magma** Qi → higher chance of fire-aspect mutations
- High **Water, Ice, Frost, Mist** Qi → higher chance of water-aspect mutations
- High **Light, Solar, Lightning** Qi → higher chance of radiant mutations
- High **Shadow, Void, Space** Qi → higher chance of dark/void mutations
- High **Chaos, Primordial** Qi → chance at Mythic-tier mutations

Each rebirth rolls mutations against a weighted pool based on your collected Qi history.

### Going Backward

A mutation can be lost on a future rebirth — the tree may revert to a previous appearance or gain something entirely different. Nothing is permanent except the tree species itself (until you choose to switch).

---

## Spirit Garden

Trees from previous rebirths remain in a tranquil garden as monuments to past progress, giving users a visual history of their productivity journey regardless of which mutations came and went.
