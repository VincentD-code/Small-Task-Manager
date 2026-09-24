# Core Gameplay Loop

```
Create Tasks
    ↓
Complete Tasks
    ↓
Gain Spiritual Qi + elemental Qi
    ↓
Qi fills Dantian
    ↓
Breakthrough
    ↓
Cultivation realm advances
    ↓
Tree grows toward max cap
    ↓
Manage elemental Qi (release or keep)
    ↓
Hit current cap
    ↓
Rebirth
    ↓
Permanent stat upgrades
    ↓
Cap increased by max(1, rank/5) + Sub-realm Gain + Realm Cap
    ↓
Mutation roll against Qi history
    ↓
Continue climbing
    ↓
Repeat
```

## Overview

The player creates real-life tasks, completes them to earn Qi (spiritual energy), which fills their Dantian. When full, they can attempt a breakthrough — each realm takes as many breakthroughs as it has layers (see cultivation-system.md). Every Qi gain nudges the tree: Attunement tracks lifetime Qi, Canopy tracks actually-grown branches, and both are shown in the tree header.

When the tree hits its current maximum cap, the player may Rebirth — resetting progress while retaining permanent stat upgrades and increasing the realm cap by `max(1, floor(rank / 5))` base sub-realms plus Sub-realm Gain and Realm Cap levels.

## Mutation System

Each rebirth triggers a **mutation roll** against the tree's collected elemental Qi history (see [Plant Anatomy](plant-anatomy.md#mutation-system)). Mutations are non-linear modifiers that change the tree's appearance and can be gained, lost, or replaced on future rebirths — there is no fixed path.

The amount of cap increase per rebirth is determined deterministically (`max(1, floor(rank / 5))` + **Sub-realm Gain** + **Realm Cap** levels), not by whether a mutation occurs. Mutations are cosmetic and flavor modifiers, not the source of stat progression.

## Choosing a New Species

Separately from the mutation roll, the player may choose to **switch to a new tree species** before starting a new cycle. This replaces the current species entirely. Different species have different base stat spreads, and switching is a permanent strategic decision for the next cycle.
