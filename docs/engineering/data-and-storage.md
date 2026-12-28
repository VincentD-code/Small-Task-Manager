# Data and Storage

Single source for what the app saves, where, and how old saves keep
loading. Everything is local: there is no server. Only the optional Google
Tasks and Calendar sync talks to the network, straight from the browser to Google.

## Stores

Four `zustand/persist` stores, all on the shared **schema version 26**
(`STORE_SCHEMA_VERSION` in `src/state/persist.ts`). They live in
**IndexedDB** (database `TaskTree`, object store `kv`, same keys), which
has no 5–10 MB cap; preferences and dev knobs stay in `localStorage`.

How (`src/platform/durable.ts`, `idb.ts`): `main.tsx` loads the four keys
into an in-memory mirror *before* the app's modules load (`boot.tsx`), so
the stores still read synchronously. Every write updates the mirror and
goes on to IndexedDB at once; a failed write shows one error toast.
Restore, Reset and the Dev reloads wait for pending writes
(`reloadWhenSaved`). On the first start, stores still in `localStorage`
are copied over and the old copies removed only after every copy
succeeded; when IndexedDB already has a key it wins. Without IndexedDB
(or if it fails to open) the app keeps using `localStorage` as before,
and so do the tests (jsdom has no IndexedDB; `memoryBackend` stands in).
`safeStorage` hides all this: callers use the same keys either way.

| Key | Store | Holds |
|---|---|---|
| `task-store` | `taskStore.ts` | tasks (fields in [../product/tasks.md](../product/tasks.md)) |
| `fruit-store` | `fruitStore.ts` | the current season's fruits |
| `tree-growth-store` | `treeGrowthStore.ts` | the live tree, Grove archive (≤ 12), unlocked species, background and unlocked backgrounds, generation |
| `achievement-store` | `achievementStore.ts` | achievement id → unlock date (only grows) |

Each store has `partialize` (what is written), `migrate` (old shapes →
current), `merge` and a sanitizer that repairs every field on **every** load
(so a damaged save or edited backup can't crash the app).

**Newer data** (an old cached copy of the app, or another window that has
updated) is neither read nor overwritten: `persist.ts` turns the stores
read-only and `NewerDataNotice` asks for a reload.

**Several windows** (`src/state/window-sync.ts`): every save is broadcast to
the other open windows, which take it over at once, so none of them later
saves an old copy. Saves made in one go travel as one message. The window
that made a change also records and announces its unlocks; a Reset or
partial Restore reloads the others. Without IndexedDB the browser's
`storage` event does the same job.

### Keeping data safe

**Automatic snapshots** (`src/platform/snapshots.ts`): a copy of the four
stores at the start of each day the app is used (kept 7 days, taken by
`TaskScheduler` before the day's changes), plus one just before every
Restore or Reset (kept 3). They live in the `snapshots` object store of
the same IndexedDB database. **Restore** lists them beside "From a backup
file…", and both go through the same checks and preview. Clearing the
browser's site data removes them too, so Backup files still matter. A toast reminds (at most weekly) once the last Backup download is 14 days old (`domain/backup-reminder.ts`); the Backup button's tooltip shows when it was.

Production builds call `navigator.storage.persist()` at boot
(`platform/pwa/install.ts`), so the browser doesn't evict the stores under
disk pressure; installed apps get this without a prompt. Backup files
remain the way to move data or recover from a cleared browser.

### Changing a persisted shape
Bump `STORE_SCHEMA_VERSION` (all stores at once, so backups stay
coherent), extend `migrate`, extend the sanitizer, add a test. Never break
old saves: legacy species ids and pre-rebrand `spirit-bonsai-*` keys must
still load.

| Version | Change |
|---|---|
| 5 | `ArchivedTree.nodes[].order` persisted |
| 6 | `Task.externalId` (task import) |
| 7 | the old `'general'` category default becomes `''` (no category) |
| 8 | `pastSeasons`: seasons beyond the Grove's 12 keep fruits + summary (no branches), so stats never lose history |
| 9 | `Task.trackedSeconds` + `Task.timerStartedAt` (task timer) |
| 10 | `carryPoints` in the tree store (season overflow head start, 0–16) |
| 11 | `reflections` in the tree store (weekly one-liners, ≤ 200 chars, ≤ 520 weeks) |
| 12 | `seasonGoal` in the tree store; `goal` on archived and past seasons (name ≤ 60, end day) |
| 13 | Trees are species + seed + growth: the live tree is `{ species, seed, grownPoints }`, archived seasons get `finalPoints` and `carry`; node skeletons are dropped (older saves: points from fruits and stage) |
| 14 | `scene` (current background) and `unlockedScenes` (only grows) in the tree store; `scene` on archived seasons (older saves: the meadow, then whatever their history has earned) |
| 15 | `Task.monthDay`: the day of the month a monthly task returns to after a short month (older saves: null, the due date's own day) |
| 16 | `pastSeasons` entries keep `seed`, `finalPoints`, `carry` and `scene`, so their tree can still be drawn (absent on seasons that left the Grove earlier) |
| 17 | `Task.links` and `categoryLinks` in the task store ("Study with"; none before) |
| 18 | `Task.doing` (the board's Growing column; older saves: false) |
| 19 | `boards` in the task store and `Task.boardId` (none before; an unknown board becomes none) |
| 20 | `minutes` on fruits (none before: worth their difficulty), `categories` in the task store (none before), `Task.earlierSeconds` (older repeating tasks: all their tracked time) |
| 21 | `grownEarlier` on tasks and fruits: growth their steps gave to earlier seasons (none before) |
| 22 | `categories` entries are `{ name, under, boardId }` (before: names, read as unstacked and on no board) |
| 23 | `Task.paused`: set aside by the user (none before) |
| 24 | `Task.repeatDays`: weekdays of a weekly task (none before) |
| 25 | `bank` in the task store: details of finished tasks (before: begun from the finished tasks in the list) |
| 26 | `difficulty`, `estimatedTime` and `dueDay` of a step (none before); steps in the bank keep the first two (before: names only) |

## Backup, Restore, Reset (Settings → Data)

- **Backup** downloads `{ app: 'task-tree', version: 1, exportedAt, stores:
  { key → raw JSON } }` for the four store keys (`src/platform/backup.ts`).
- **Restore** offers a backup file or an automatic snapshot. It checks the
  choice first (app name, file version,
  no store from a newer schema, no damaged store; nothing is written on
  failure), then shows what it holds next to what is on the device
  (tasks, fruits, Grove seasons, achievements, save date). Only on
  confirm does it replace all four stores (rolling back if a write fails)
  and reload. It is whole-store; **Import tasks** is the merge-only
  alternative for task lists.
- **Reset** removes every registered key: stores, preferences, dev knobs
  and legacy keys.

All three read the registry in `src/platform/storage.ts` (`STORAGE_KEYS`,
`BACKUP_KEYS`, `RESET_KEYS`). A test scans the source for `task-tree-*`
keys missing from it. Use `safeStorage` (never throws) for prefs.

## Preferences and flags

UI preferences are plain `localStorage` strings under `task-tree-*`
(pre-rebrand `spirit-bonsai-*` keys are read once as a fallback, then
migrated; see `src/platform/flags.ts`):

| Key | Meaning |
|---|---|
| `task-tree-tab` | last open tab |
| `task-tree-sort` | task list sort (manual / due) |
| `task-tree-taskwood` | Taskwood view |
| `task-tree-light` | light direction |
| `task-tree-sound` | sound on/off (off by default) |
| `task-tree-wind` | wind on the tree (default on) |
| `task-tree-particles` | loose leaves and sparks (default on) |
| `task-tree-focus-session` | the running focus session, if any |
| `task-tree-focus-minutes` | usual focus session length in minutes (1–240, default 25) |
| `task-tree-google-client` | Google OAuth client ID (public; no secret, and the access token is never saved) |
| `task-tree-google-links` | what the last Google sync saw, and ticks still to send; dropped by Restore and rebuilt from `externalId` |
| `task-tree-google-calendar` | Google Calendar on (`on`), or the id of Hourwood's own calendar |
| `task-tree-calendar` | calendar range: `month`, `week` or `day` |
| `task-tree-clock` | times in 24 hours (`24`, the default) or `12` |
| `task-tree-day-hours` | get-up and sleep times, as minutes after midnight (`450-1230`) |
| `task-tree-open-board` | id of the board that is open |
| `task-tree-ics-calendars` | calendars imported from .ics files; kept in IndexedDB beside the stores (`DURABLE_KEYS`), not in backups or snapshots |
| `task-tree-guide` | Help or the tour was opened once (no more dot on the button) |
| `task-tree-board` | board columns: `progress` or `category` |
| `task-tree-backdrop` | living backdrop behind the screens (default on) |
| `task-tree-dev` | show the Dev tab in production builds |

The service worker caches under `task-tree-*` cache names (Cache Storage,
not `localStorage`).
