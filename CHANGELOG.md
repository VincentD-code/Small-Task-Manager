# Changelog

The app shows its version under the title. Bump `version` in
`package.json` and add an entry here for every user-visible change
(one entry per release, newest first).

## 0.2.0 — 2026-12-23 (overhaul)

**Install as an app**
- "Install app" button (where the browser supports it): Task Tree gets its
  own window and desktop/Start-menu icon, and opens offline.
- Opening it again focuses the open window instead of starting another.
- App shortcuts (right-click the icon): **New task** and **Tree**.
- "Open with Task Tree" on a `.json` task list goes straight to the import
  confirm step.
- The browser is asked to keep your data permanently (never evicted).

**Fixes**
- Days are local everywhere: streaks, repeats and stats no longer flip at
  UTC midnight.
- A repeating task comes back on its next occurrence, and its due date and
  reminder move with it.
- Repeats and reminders are checked on every tab, at midnight and on focus.
- Starting a season asks first.
- Difficulty 1–3 are now called Ember, Amber, Gold, so they no longer share
  names with tree stages; stages 7–9 are Elder, Ancient and Great Tree.
- Quick add no longer invents a 30-minute estimate; old tasks lose the
  hidden "general" category; repeat labels read "Repeats every 3 days".

**Under the hood**
- Code regrouped by feature; one storage-key registry; one dialog
  component; tests run in four time zones; stricter lint.

## 0.1.0 — 2026-12-06
- First Task Tree release on GitHub Pages: tasks, rainbow fruits, seasons
  and the Grove, ten species, statistics, achievements, sound, offline.
