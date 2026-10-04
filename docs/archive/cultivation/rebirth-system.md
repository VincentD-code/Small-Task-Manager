# Rebirth System

Once a tree reaches its current maximum cap, the player may choose to **Rebirth**.

The tree dies. A seed remains.

All tree stats and ownership of mutations are retained. The cultivation realm resets to rank 0 (Mortal).

---

## Spirit Essence

On rebirth, the player gains **Spirit Essence** — a persistent currency that never resets.

### Base Gain

Spirit Essence earned = `BaseAmount × (HighestRealmReached / 70) × RebirthCount`

Higher climbs and repeated rebirths yield more Essence.

---

## Spending Spirit Essence

Spirit Essence is spent to **upgrade tree stats** permanently (see [Tree Stats](plant-anatomy.md#tree-stats) for descriptions).

| Stat | Cost Scaling | Max Level | Effect per Level |
|---|---|---|---|
| Realm Cap | 10 × level | 20 | +1 rank to max cultivation cap |
| Qi Absorption | 15 × level | 20 | +5% Qi per task |
| Streak Grace | 50 × level | 10 | +1 grace day before streak resets |
| Sub-realm Gain | 20 × level | 15 | +1 extra sub-realm per rebirth |
| Mutation Weight | 30 × level | 15 | +2% toward higher mutation tiers |
| Insight Rate | 15 × level | 20 | +5% Enlightenment gain rate |
| Luck | 25 × level | 15 | +2% to all random rolls |
| Rebirth Essence | 40 × level | 10 | +10% Spirit Essence earned per rebirth |
| Difficulty Bonus | 20 × level | 15 | +3% multiplier for difficulty 8+ tasks |

Stat upgrades are permanent across all future rebirths and apply even if the player switches to a new tree species.

---

## Cap Increase

On rebirth, the tree's maximum cultivation rank increases deterministically: `max(1, floor(rank / 5))` base sub-realms, plus **Sub-realm Gain** levels, plus **Realm Cap** levels (+1 each). For example:

- Base rebirth at rank 10: +2 sub-realms
- With Sub-realm Gain +5: +7 sub-realms per rebirth

---

## Mutation Roll

Each rebirth triggers a mutation roll against the tree's collected Qi history. The **Mutation Weight** stat increases the probability of rolling Rare, Legendary, or Mythic tier mutations. Collected Qi types weight the mutation pool toward related visuals and effects.

---

## Lore Unlocks (roadmap)

Short xianxia-inspired lore pieces per rebirth are planned but not yet implemented — see the roadmap. Flowers and Fruits unlock by archiving fully-grown trees (see features.md); Leaves, Relics, Titles, and Achievements remain reserved for future content.
