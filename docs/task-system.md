# Task System

## Task Structure

Each task contains:

### Basic
- Name
- Description
- Category
- Difficulty (1-10)
- Estimated Time

### Scheduling
- Due Date
- Deadline
- Reminder

### Repeat Options
- None
- Daily
- Weekly
- Monthly
- Every X Days
- Custom Schedule

### Subtasks

Example:

```
Study Physics
  □ Review Notes
  □ Solve Problems
  □ Flashcards
  □ Summary
```

---

## Task Difficulty

The player chooses a difficulty from 1-10.

| Difficulty | Example |
|---|---|
| 1 | Drink Water |
| 2 | Make Bed |
| 3 | Brush Teeth |
| 4 | Laundry |
| 5 | 30 min Study |
| 6 | Workout |
| 7 | 2 hour Study |
| 8 | Deep Cleaning |
| 9 | Write Research Paper |
| 10 | Major Personal Goal |

Difficulty affects:
- Base Qi range (higher difficulty = higher range)
- Elemental Qi rarity weight (harder tasks can roll rarer types)
- Bonus rewards

---

## Streak System

Every consecutive completion increases rewards.

| Streak | Bonus |
|---|---|
| 1 day | 100% |
| 5 days | 110% |
| 15 days | 130% |
| 30 days | 150% |
| 100 days | 250% |

Missing a repeat task resets streak.

---

## Random Qi Reward

Instead of fixed rewards, Qi is randomized within a range per difficulty for a more exciting feel.

**Example — Difficulty 5:**
- Base Range: 40-60 Qi
- Results: 43, 58, 51, 46

### Modifiers

```
QiPerTask = BaseValue × Difficulty × Streak × RealmBonus × (CurrentCap / 70) × QiAbsorption
```

Where **RealmBonus** scales with the player's current cultivation rank, **(CurrentCap / 70)** reduces rewards for low-cap trees, and **QiAbsorption** is the tree's upgraded stat multiplier.

### Elemental Qi

Each completed task also has a chance to grant one of 54 elemental Qi types (listed in [Energy Quality](cultivation-system.md#energy-quality)). The type is random, and the rarity tier depends on task difficulty and streaks — harder tasks can roll rarer types. Accumulated elemental Qi influences mutations on rebirth.

---

## Balancing Philosophy

Avoid punishing missed tasks too harshly. While streaks can reset, preserve some long-term progress so the app encourages consistency without making users feel they've "ruined" months of effort.
