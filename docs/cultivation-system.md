# Cultivation System

## Dantian

The player's energy storage.

```
Qi: 530 / 1000
```

When full, a breakthrough becomes available. Breakthrough carries overflow into
the next dantian, and capacity follows one unified trajectory
(`capacityAtRank`: base 1000, ×1.1 floored per breakthrough) shared by the
store and the tree denominator, so tampered saves self-heal.

Completing tasks while the dantian is full is never wasted: the Qi cycles
directly to tree progress ("cycling"), and the toast says so.

## Breakthroughs & Layers

Leaving a rank takes as many breakthroughs as the realm has layers
(`sublevelsForRank` from the realm table: 9-layer/8-gate realms → 3, 3-stage
realms → 1, mortals → 1). The header shows `Rank N · Layer S/R`. Each
breakthrough still grows capacity ×1.1 and +2% task Qi; rank-ups are celebrated
in the overlay. Spirit Essence credits fractional ranks, so partial climbs count.

---

## Energy Quality

Instead of only gaining Qi, tasks can occasionally grant elemental Qi — a hidden resource randomly assigned per task that influences mutations on rebirth. Rarity determines how often a type appears.

### Common Qi (15 types)
Wood, Fire, Earth, Metal, Water, Ice, Lightning, Wind, Stone, Sand, Mud, Steam, Frost, Mist, Smoke

### Uncommon Qi (15 types)
Poison, Acid, Ash, Lava, Magma, Crystal, Glass, Salt, Spore, Thorn, Vine, Ember, Geyser, Quake, Gale

### Rare Qi (12 types)
Light, Shadow, Sound, Time, Space, Gravity, Magnetic, Plasma, Void, Arcane, Echo, Rime

### Very Rare Qi (6 types)
Life, Death, Creation, Destruction, Balance, Aether

### Transcendent Qi (4 types)
Fate, Dream, Soul, Miracle

### Absolute Qi (2 types)
Chaos, Primordial

**Total: 54 Qi types**

Rarity determines frequency:
- **Common** — appears frequently from any task
- **Uncommon** — appears occasionally, higher from longer tasks
- **Rare** — appears rarely, boosted by streaks
- **Very Rare** — very rarely, typically from milestones or breakthroughs
- **Transcendent** — extremely rare, from major achievements
- **Absolute** — special circumstances only (e.g., first rebirth, unique events)

The more of a specific Qi type you accumulate, the higher the chance that related mutations appear on rebirth.

---

## Qi Release

Players can actively **release stored elemental Qi** into their dantian at any time. This provides fine control over which Qi types influence mutations on the next rebirth, and converts the released stock into usable cultivation Qi.

### Release Interface

- Select a Qi type from the player's stored inventory
- Release a single unit, or release everything at once ("Release All")
- Each unit converts to dantian Qi by rarity (common 50 … absolute 1600, multiplied by Efficient Flow)
- The released elemental stock is removed from the player's accumulated totals (and stops weighting future mutation rolls)

### Strategic Use

Releasing Qi allows players to:
- **Prune unwanted types** — reduce the weight of undesired mutations by releasing Qi types accumulated from unrelated tasks
- **Concentrate affinity** — release all but a target type to heavily weight mutation rolls toward a specific theme
- **Reset for rebirth** — fully release everything before a rebirth to start with a neutral mutation pool (rebirth itself also clears the inventory)
- **Top up the dantian** — convert a large stock into breakthrough progress

### Restrictions

- Released elemental Qi is lost permanently — it cannot be recovered (only the converted dantian Qi remains)
- Release All purges the whole elemental inventory at once

| Rank | Realm Name | Sub-Levels | Description |
|---|---|---|---|
| 0 | Mortal | — | The starting state before any cultivation begins. A mundane person with no spiritual power, living a natural lifespan with no access to qi or supernatural abilities. |
| 1 | Body Tempering / Body Refining | 9 levels | The cultivator tempers their physical body through exercise, medicines, and energy baths, building the foundational vessel needed to withstand qi cultivation. |
| 2 | Meridian Opening | 8 gates | The cultivator opens and clears their energy meridians, removing blockages and establishing the circulatory pathways for qi to flow freely. |
| 3 | Revolving Reflection | 3 stages | An early meditative stage where the cultivator turns perception inward, training the mind to focus and reflect before engaging with external qi. |
| 4 | Enlightenment / Refinement | 3 stages | Gaining initial insight into cultivation principles and beginning to refine the mortal body and spirit, perceiving energy for the first time. |
| 5 | Qi Channeling | 3 stages | Learning to actively guide and circulate qi through the meridians, establishing the internal cycle needed to absorb ambient spiritual energy. |
| 6 | Qi Condensation | 9 levels | Condensing ambient qi into the body, transitioning from mortal to energy-being and building pressure for a stable qi reservoir. |
| 7 | Qi Sea | 3 stages | Forming a sea of qi within the dantian, creating a stable reservoir of energy to sustain all higher cultivation. |
| 8 | Qi Sensing | 3 stages | Meditating to sense the flow of qi in the environment and within the body, awakening the connection to spiritual energy. |
| 9 | Qi Gathering | 9 levels | The first step of cultivation, introducing qi into the body and beginning the refinement process. |
| 10 | Qi Refining / Qi Cultivation | 9-10 levels | Continuously refining and purifying qi to strengthen the cultivation base, increasing both quantity and quality of energy. |
| 11 | Foundation Establishment | 3-10 levels | Building a solid foundation platform within the dantian, stabilizing the base and determining the ultimate potential of all subsequent cultivation. |
| 12 | Purple Mansion Realm | 5 levels | Constructing a spiritual dwelling within the dantian, establishing a sophisticated internal structure for housing the nascent soul. |
| 13 | Core Formation / Core Bearing | 10 levels | Compressing qi into a solid rotating core at the center of the dantian, vastly amplifying power and forming the seed for higher spiritual development. |
| 14 | Golden Core / Jindan | 10 levels | The perfected core refined to a golden state, representing the pinnacle of core cultivation and serving as the engine for all higher techniques. |
| 15 | Dao Embryo Realm | 3 stages | Nurturing a seed of future dao understanding within the core, bridging physical cultivation and spiritual transcendence. |
| 16 | Nascent Soul / Original Infant / Yuanying | 10 levels | The golden core cracks open to birth a nascent soul — a miniature spiritual avatar that can leave the body and perceive the world at a higher level. |
| 17 | Heartbeat / Heart Energy | 3 stages | Synchronizing the heartbeat with the rhythm of the dao, aligning emotions, will, and life force into a harmonious pulse that stabilizes the spirit. |
| 18 | Infant Transformation / Soul Formation / Deity Transformation / Soul Separation | 10 levels | The nascent soul matures as cultivation evolves from qi-based to spirit-based, vastly expanding perception and power. |
| 19 | Leaving Aperture / Out of Body | 3 stages | The soul gains the ability to leave the body freely, exploring the world in pure spirit form and perceiving higher-dimensional truths. |
| 20 | Void Refining / Void Breaking / Void Refinement / Dongxu | 10 levels | Comprehending the nature of emptiness and void, learning to manipulate spatial energy and understand the fundamental emptiness underlying all existence. |
| 21 | Body Fusion / Body Integration / Dao Integration / Unity / Form Synthesis | 10 levels | Fusing body, soul, and comprehended dao into a unified harmonious whole, creating a perfected vessel ready to transcend mortality. |
| 22 | Mahayana / Great Ascension / Dacheng / Great Vehicle | 10 levels | The stage of great completion where all aspects of the self are fully integrated, standing at the peak of mortal potential. |
| 23 | Tribulation Transcendence / Crossing Calamity / Tribulation Passing | 10 levels | Facing heavenly tribulations — thunder, fire, wind, and heart demons — sent by the dao to test worthiness. Success means transcendence to immortality. |
| 24 | Half-Immortal / Loose Immortal / Red Dust Immortal / Tribulation Immortal | 3 stages | A transitional state having partially transcended death but not fully ascended, still bound to the mortal world or enduring ongoing tribulations. |
| 25 | Refine Void into Dao / Individual Immortal | 3 stages | Refining the understanding of the void into a personal dao, becoming self-contained and independent of external cultivation systems. |
| 26 | Human Immortal / Fairyland | 3 stages | The first formal immortal realm. Fully severed mortal ties, achieved eternal life, with an immortal body and powers far exceeding any mortal. |
| 27 | Earth Immortal / Dixian | 3 stages | An immortal bound to the earthly realm with dominion over terrestrial forces, drawing power from the land and guarding sacred earthly sites. |
| 28 | Heavenly Immortal / Heaven Immortal / Tianxian | 3 stages | An immortal who has ascended to the heavenly realm, governing celestial phenomena with authority over both heaven and earth. |
| 29 | True Immortal | 3 stages | A fully realized immortal with a perfected immortal body, complete mastery of their dao, and genuine eternal existence with the full suite of immortal abilities. |
| 30 | Golden Immortal / Jinxian | 3 stages | An immortal whose essence has been perfected to an indestructible golden state, high in the celestial hierarchy with a body resistant to all but the most extreme forces. |
| 31 | Mystic Immortal / Mysterious Immortal / Xuanxian / Taiyi Black Immortal | 3 stages | An immortal who has comprehended the profound mysteries and esoteric secrets of the universe, wielding powers that manipulate deeper layers of reality. |
| 32 | Taiyi Immortal / Great Principle Golden Immortal / Primordial Unity Immortal | 3 stages | An immortal who has grasped the Great Principle — the primordial unity underlying all differentiation — connecting to the fundamental oneness of existence. |
| 33 | Daluo Immortal / Heaven Encompassing Immortal | 3 stages | An immortal whose power encompasses the entire heavens, commanding vast cosmic territories and affecting multiple realms simultaneously. |
| 34 | Zenith Heaven Golden Immortal / Sage-to-be / Celestial Immortal | 3 stages | The pinnacle of golden immortal cultivation approaching sagehood, the highest possible state before fundamental transformation. |
| 35 | Primordial Chaos Zenith Heaven Golden Immortal | 3 stages | A transcendent golden immortal who has integrated primordial chaos into their being, combining the stability of immortality with the potential of chaos. |
| 36 | Nine Heaven Mystic Immortal / Highest Heaven Immortal | 3 stages | Exalted immortals dwelling in the nine highest heavens, commanding authority over the upper celestial realms with incomprehensible mystic powers. |
| 37 | Dao Immortal | 3 stages | An immortal merged so completely with a specific dao principle that they become its living embodiment, wielding authority over fundamental aspects of reality. |
| 38 | Immortal Lord | 3 stages | A lord among immortals ruling over immortal domains, commanding lesser immortals and administering celestial territories with immense political authority. |
| 39 | Immortal King / Celestial King / Fairy King | 3 stages | A sovereign among immortals ruling over multiple kingdoms and heavenly realms, commanding armies and shaping the political landscape of heaven. |
| 40 | Quasi-Sage / Half-Saint | 3 stages | Beginning the transition from the immortal path to the sage path, having comprehended that immortality is a stepping stone to higher existence. |
| 41 | Immortal Emperor / Celestial Emperor | 1 stage | The supreme mortal-immortal ruler wielding absolute authority over all heavenly realms, capable of creating worlds and rewriting the laws of reality. |
| 42 | Immortal Venerable / Celestial Prime | 4 stages | Ancient beings of unimaginable power cultivated for countless cosmic aeons, standing at the apex of the immortal hierarchy. |
| 43 | Sage / Saint / Heaven Sage | 3 stages | A being who has transcended the immortal path entirely, achieving sagehood through perfect understanding of the heavenly dao. |
| 44 | Heavenly Dao Sage | 3 stages | A sage who has merged with the heavenly dao itself, becoming the living embodiment of cosmic law and wielding authority over the fundamental rules of reality. |
| 45 | Great Dao Sage | 3 stages | A sage who comprehends the great dao in its totality, existing beyond any single principle and perceiving the full interconnected web of all existence. |
| 46 | Sovereign | 3 stages | A sovereign being ruling over sage-level entities with absolute authority across multiple cosmic dimensions, governing the great dao itself. |
| 47 | Hegemon | 3 stages | A being of supreme dominance who has conquered all rivals across multiple paths, enforcing their will through raw power and absolute authority. |
| 48 | Spiritual God | 3 stages | A god-level being of pure spirit and divine essence, unbound by physical constraints and existing as a concentrated embodiment of divine concepts. |
| 49 | False God / False Divinity | 3 stages | A being with god-like power through worship or external empowerment but lacking true inherent divinity, vulnerable to losing their power source. |
| 50 | True God / True Divinity | 3 stages | A genuine divine being with inherent inalienable godhood and natural authority over their domain that cannot be deposed or diminished. |
| 51 | Elder God | 3 stages | An ancient god existing since the dawn of creation, wielding primordial wisdom and power accumulated over cosmic ages. |
| 52 | Ancient God | 3 stages | A god from the ancient era holding unique authorities and domains from a bygone age, making them unpredictable and immensely powerful. |
| 53 | Ancestor God | 3 stages | A progenitor god who is the ancestor of entire lineages, whose authority extends through descendants and grows as their lineage spreads. |
| 54 | World God / World Divinity | 3 stages | A god governing an entire world as its supreme authority, controlling its geography, climate, spiritual energy, and the fate of all beings within it. |
| 55 | God King | 3 stages | The king of all gods ruling over the divine hierarchy with supreme authority, shaping the structure of the entire divine realm. |
| 56 | God Ruler | 3 stages | A supreme ruler governing the divine realm itself, judging all gods and maintaining the cosmic balance between divinity and mortality. |
| 57 | Realm Divinity | 3 stages | A being whose authority spans multiple realms and dimensions, determining the boundaries and rules that separate planes of existence. |
| 58 | God Creator | 3 stages | The ultimate creator god possessing absolute creative authority to bring forth entire universes from nothing. |
| 59 | Dao Venerable | 3 stages | A venerable being who has fully embodied a specific dao, governing its expression across all realms and granting or denying access to its power. |
| 60 | Dao Emperor | 3 stages | An emperor-level being ruling over a specific dao with absolute authority, commanding the principles of existence within their domain. |
| 61 | Dao Lord / Dao Saint / Dao Explorer / Dao Enforcer / Dao Ruler | 3 stages | A collective of dao-level entities governing the application, perfection, pioneering, enforcement, and rulership of universal principles. |
| 62 | Enlightened Being / True Lord | 3 stages | A being who has achieved perfect enlightenment, seeing the truth of all existence without distortion in a state of complete understanding. |
| 63 | Origin Core / Life Quintessence / Heart Energy | 3 stages | Beings who have reached the origin source of existence, containing the primal essence from which all things emerge. |
| 64 | Chaos Lifeform / Chaos Immortal | 3 stages | Beings born from or having mastered primordial chaos, existing beyond the laws of ordered reality and native to the primordial void. |
| 65 | Chaos Lord / Chaos Ruler / Chaos God | 3 stages | The highest beings of primordial chaos, governing chaotic forces and commanding the raw unstructured potential of the primordial void. |
| 66 | Transcendence | 3 stages | A state that has transcended all known paths and stages of cultivation, representing ultimate freedom from all limitations and definitions. |
| 67 | Apotheosis | 3 stages | The state of having achieved ultimate divinity, becoming one with the fundamental nature of reality itself. |
| 68 | Reality Bender / Reality Manipulator / Reality Controller / Reality Shaper / Reality Being / Transcending Reality | 6 stages | A progressive spectrum of reality mastery from local alteration to universal creation to existing beyond all possible states of being. |
| 69 | Creator | 1 stage | The ultimate creative force that brings all of existence into being — the uncaused cause from which everything originates. |
| 70 | Primordial | 1 stage | The original existence predating all of creation, the timeless formless undifferentiated state from which all duality arose. |

---

## Rebirth & Cap Unlocks

Each rebirth grants a chance to earn permanent stat upgrades that persist across all future cycles (see [Spending Spirit Essence](rebirth-system.md#spending-spirit-essence)).

### Cap Increase

Each rebirth raises the tree's maximum cultivation rank deterministically: `max(1, floor(rank / 5))` base sub-realms, plus **Sub-realm Gain** levels, plus **Realm Cap** levels (+1 max rank each). For example, a tree capped at rank 10 with Sub-realm Gain +5 increases by 2 + 5 = 7. Over multiple rebirths, these stack to push the cap higher and higher (realm ranks themselves cap at 70).

### Mutation Roll

Each rebirth triggers a **non-linear mutation roll** against the tree's accumulated elemental Qi history (see [Mutation System](plant-anatomy.md#mutation-system)). Mutations are individual modifiers drawn from a global pool — not fixed paths — and can be gained, lost, or replaced on future rebirths.

### Species Switching

Separately from mutations, the player may choose to **switch to a different tree species** before the next cycle. Different species have different base stat spreads, and switching replaces the current species entirely.

---

## Tree Growth Stages (Attunement vs Canopy)

The tree is the character. Instead of HP, you nurture a mystical plant. Two
numbers describe it, and the header shows both:

- **Attunement** (0–10): spirit progress from lifetime Qi (`cycleQi`) as a
  percent of the total Qi needed for the current cap. Reaching World Tree takes
  ~1.5x the nominal sum — tree credit diminishes as Attunement fills
  (`cycleQiFactor`: 1.0 → 0.4), uniformly across caps.
- **Canopy** (actual `growthStage`): how far the space-colonization branches
  really grew. Most species exhaust their attraction points around stage 5–7,
  so Canopy can lag Attunement — shown honestly instead of a single lying label.

This means a tree capped at rank 10 (Qi Gathering) will eventually reach high
Attunement just like one capped at rank 70 — it just takes a smaller absolute
journey. Tree growth is event-driven: every Qi gain nudges the tree, not the
render loop.

| Stage | Name | % of Max Cap |
|---|---|---|
| 0 | Mortal Seed | 0% |
| 1 | Germinated Seed | 1–10% |
| 2 | Sprout | 11–20% |
| 3 | Sapling | 21–30% |
| 4 | Young Tree | 31–40% |
| 5 | Maturing Tree | 41–50% |
| 6 | Mature Tree | 51–60% |
| 7 | Ancient Tree | 61–70% |
| 8 | Glowing Tree | 71–80% |
| 9 | Transcendent Tree | 81–90% |
| 10 | World Tree | 91–100% |

---

## Qi Scaling by Cap

Trees with a lower maximum cultivation rank earn proportionally less Qi per task, creating a natural incentive to pursue rebirths and raise the cap.

```
QiPerTask = max(1, BaseValue × Difficulty × Streak × RealmBonus × CapCurve × QiAbsorption)
CapCurve  = max(0.25, sqrt(CurrentCap / 70))
```

Where **QiAbsorption** is the tree's upgraded stat multiplier (default 1.0, up to 2.0 at max level). Every completed task pays at least 1 Qi, and the
square-root curve (cap 1 ≈ 0.25x, cap 10 ≈ 0.38x, cap 70 = 1x) keeps early caps
meaningful without flattening caps 1–10 identically. Task cards show an
estimated `~+N Qi` (each completion rolls fresh) and the toast reports the
actual roll.

---

## Insight System

After maintaining long streaks, users earn **Enlightenment** points that can be spent to customize their cultivation path rather than relying entirely on random mutations.
