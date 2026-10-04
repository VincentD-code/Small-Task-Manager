# Additional Features

## Rainbow Difficulty

10 difficulties sweep red → magenta, each with a name (Seed … Radiant),
a shape family (dot → leaf → diamond → star), and a size. D9–10 fruits
glow. The task form uses swatch pickers; the tree header shows a legend.
Color is never the only encoding.

## Grove (Past Seasons)

Manual seasons archive the grown tree **with its fruit snapshot** to the
Grove, rendered as 2D thumbnails (branches + leaves + fruits, same pure
derivations as the live view). Up to 12 seasons are kept. Generation only
bumps when a grown tree was actually archived.

## Fruit Rules

- One fruit per completion; repeats root a new fruit every cycle.
- Un-completing removes the task's latest fruit (branches stay grown).
- Deleting a completed task keeps its fruit.
- Every 5 fruits grow the canopy one stage (Seed → World Tree, 50 fruits).

## Fruit Inspection

Tap a fruit on the live tree (or a recent-fruit chip) for its task name,
difficulty, and completion date. Dismiss by tapping elsewhere, Escape, or ✕.

## Taskwood View

A persisted toggle fades bark to 12% and leaves to 35% while fruits stay
full — the tree reads as made of completed tasks. Growth animation, wind,
and particles all follow the style.

## Render Spikes (Dev)

- Tapered branch strips toggle (`spirit-bonsai-branch-mesh` in localStorage).
- Foliage wind toggle (`spirit-bonsai-wind` in localStorage).
