# Changelog

The app shows its version under the title. Bump `version` in
`package.json` and add an entry here for every user-visible change
(one entry per release, newest first).

## 0.31.0 — 2026-12-28

- **Import with an AI:** copy ready-made instructions into an AI chat, add your
  syllabus or plan, and paste its answer back to get the tasks. In Help and in
  Settings, Data.
- The tour shows importing a plan and naming seasons.
- The import step says when it corrects something in a list. A missing time stays
  empty instead of becoming 30 minutes.

## 0.30.0 — 2026-12-28

- **Name your seasons:** "Name this season" on the Tree tab, both names when you
  start a new one, and past seasons from the Grove or Stats.
- **Imported tasks land on their board:** the one the file names, or the one
  their category belongs to. This also places tasks you imported before you made the
  board. A task you put on a board yourself is never moved.
- Exported task lists include the board.

## 0.29.0 — 2026-12-28

- **Import .ics** in the calendar: see events from Apple Calendar, Outlook or
  another app beside your tasks. They are read-only and stay on this device;
  import the file again to update them.

## 0.28.0 — 2026-12-28

- **A tour of the app:** ten short stops that point at the real thing. Start it
  from Help or the welcome card.
- **Help** (the ? at the top right, on every tab): what you can type after a
  name, where to find things, and the keyboard shortcuts.
- With a mouse over the tabs, each one shows its name.

## 0.27.0 — 2026-12-28

- **Steps can have a day, a time and a difficulty**, typed like a task:
  "First draft friday 2h d6". Harder and longer steps give more of the growth,
  and dated ones show in the plan, Due date and the calendar.
- **Add a step** right on the task's row (⋯ menu), or paste a list of them.
- **The same typing everywhere:** the board, Focus, the full form and renaming
  now read details, and the first two also offer the task bank.
- Fixed: repeating tasks counted the time of every round against one round's
  estimate; a step typed but not added was lost on Save; text in quick add was
  lost when opening the full form; the full form and Google Tasks made up 30
  minutes; new tasks missed the board of their category; time suggestions
  forgot cleared tasks.

## 0.26.0 — 2026-12-28

- **Task bank** (the box icon on the Tasks tab): everything you have finished, to
  search and add again with its category, time and fresh steps. It remembers
  tasks after they are cleared.
- **Finished tasks are offered while you type** a new one; picking one fills in
  its details.
- **Focus tab**: search your tasks and show one board at a time.

## 0.25.0 — 2026-12-28

- **Board tabs above every list**: Manual, Due date and Category can show one
  board at a time. New tasks go to the open board, and in Manual a task can be
  dragged onto a tab.

## 0.24.1 — 2026-12-28

- **Delete a completed task with its progress**: Delete in the Completed list and
  in Harvest removes the task, its fruit and the growth it gave. Undo brings all
  of it back. Clear still keeps the fruits.

## 0.24.0 — 2026-12-28

- **Repeat on chosen weekdays**: Weekly now has buttons for Mon to Sun. Quick add
  understands `every mon, wed and fri` and `every weekday`.
- **A weekly task without days or a date resets when Sunday ends** (Monday,
  00:00), instead of seven days after you finished it.
- **24-hour clock** everywhere in the app. Press the clock on the Tasks tab, or
  use Settings → Look, for 12-hour time.

## 0.23.0 — 2026-12-28

- **Inactive tasks**: ⋯ → Make inactive sets a task aside. It leaves your lists,
  plan, calendar and reminders until you make it active again.
- **Repeating tasks are easier to see and set**: ⋯ → Repeat every week. A
  finished one waits under Inactive with the day it comes back, and Start now
  brings it back early.
- **Do it again** puts any finished task back on your list with fresh steps.
- Fixed: Clear also deleted repeating tasks that were waiting for their next
  round, so they never came back.

## 0.22.0 — 2026-12-28

- **Move whole categories**: drag a category by its heading, on the board's
  By category view. Drop it beside another one, or above or below it to stack
  them in one column.
- **To another board, with its tasks**: drop the heading on a board's tab, or
  choose the board in the category's settings. Undo brings everything back.
- The category's settings have the same moves as buttons, for keyboard and
  touch. An empty category now belongs to the board it was made on.

## 0.21.1 — 2026-12-28

- The board uses the whole width of the window, so its columns are wider and
  more categories fit side by side.

## 0.21.0 — 2026-12-28

- **Your own sun and moon**: in the calendar's Week and Day, the sun marks when
  you get up and the moon when you go to sleep. Press either one to change the
  times, or use Settings → Tree → Your day. Times past midnight work.
- The sky behind your tree follows the same times.

## 0.20.0 — 2026-12-28

- **Steps grow the tree**: ticking a subtask gives its share of what the task
  is worth, right away. Finishing the task gives the rest and its fruit, so
  splitting a long task never changes the total. The task shows what each step
  gives.
- Steps you already ticked on open tasks count too.
- A repeating task comes back with its steps to do again.

## 0.19.0 — 2026-12-28

- **Categories on the board**: in By category, **+ New category** makes a
  column, and the button in a column's heading renames, moves or deletes it.
  Renaming changes every task that has it, an existing name joins the two,
  deleting keeps the tasks, and all of it can be undone. Empty categories
  stay. The Category view has the same button.
- **Longer tasks grow the tree more**: growth is the difficulty scaled by the
  time the task took (tracked, else the estimate). An hour counts as before,
  15 minutes half, 4 hours double, 9 hours or more triple. The task form and
  the toast show how much. Fruits you already have keep their worth.
- **Add a task in any column**, with the same details as at the top.
- Harvest can be cleared per board, and boards can be moved left or right.
- The board now shows before you have any task. Dialogs that ask for a name
  start in the name field, and columns no longer swap places when a card moves.

## 0.18.0 — 2026-12-28

- **Several boards**: make a board for exams, home, a job… with **+** in the
  Board view, empty or filled from a category. Drag a card onto a board's
  name to move it, or choose the board in the task's details. New tasks go to
  the open board; `@name` picks one while typing.
- **Boards that grow**: Seeds, Growing and Harvest are garden beds. A started
  card shows a plant that grows with its steps and tracked time, and Harvest
  shows the fruits. Cards can be dropped before another card, steps fold
  away, and long columns load in parts.
- **Times filled in for you**: "Do the laundry" suggests about 2 h, "Read 30
  pages" 2 h 30. Your own tracked times and estimates win over the typical
  ones, and × turns a suggestion down. Some tasks offer ready-made steps.
- **Easier adding**: buttons for Today, Tomorrow, In a week and common
  times, and pasting a list adds one task per line.
- **A calendar under the tree's sky**: Week and Day show night, dawn and dusk;
  tasks are leaves, and finished tasks are the fruits of their day. A busy week
  keeps its hours in view ("Show all tasks" opens the rest).
- Fixed: a card dropped with a quick flick stayed where it was; the calendar
  was hidden when no task was open; the Tree tab's panel covered the foot of
  the tree; the view buttons were too wide on phones.

## 0.17.1 — 2026-12-28

- **Where you are in the week**: the calendar marks today, shades the time
  that has passed and shows the current time beside the red line. Events that
  are over fade; hover over one to see it clearly.

## 0.17.0 — 2026-12-28

- **24-hour calendar**: Week and Day now draw your Google events on a full
  day, as long as they last, with overlapping ones side by side and a red
  line at the current time. Tasks and all-day events sit above the hours.
- **Event colours and details**: events have the colour you gave them in
  Google, or their calendar's, and show their location. Click one for its
  calendar, location (opens a map), notes, video call and a link to Google
  Calendar.

## 0.16.0 — 2026-12-28

- **Calendar by month, week or day**: Week and Day show every task and
  event, however full the day is. Click a day in the month to open it. The
  month shows five lines a day instead of three, and Day also shows when
  events end.

## 0.15.0 — 2026-12-28

- **A new look**: the app now lives in your tree's world. Your tree sways
  behind every screen under a sky that follows the clock, and everything
  else floats above it as glass panels. Controls stay hidden until you
  reach for them, and tasks, panels and tabs move smoothly. A clock with
  rings for the day, the week and your season greets you on the Tasks tab.
  Settings are split into sections. Prefer it plain? Settings → Look →
  **Living backdrop** turns the scenery off.
- **Board**: a kanban view of your tasks. Drag cards between Seeds (to do),
  Growing (doing) and Harvest (done, which grows the fruit), or switch to a
  column per category. "Move to …" in a card's ⋯ menu does the same.
- **Google Calendar**: turn it on in Settings → Google (one more setup step,
  see `docs/google-tasks-setup.md`). Tasks with a due date appear in a
  separate Hourwood calendar and follow your changes, and your own events
  show in the Calendar view. Your own calendars are only read.

## 0.14.1 — 2026-12-28

- **New icon**: a pixel tree growing through an hourglass, to go with the
  new name.

## 0.14.0 — 2026-12-28

- **Task Tree is now Hourwood.** Same app, same address, and your tasks,
  tree and older backups work as before. New backups and pictures are saved
  as `hourwood-…`. An installed app takes the new name when the browser next
  updates it.

## 0.13.0 — 2026-12-28

- **Google Tasks**: connect your account in Settings → Google Tasks (one
  setup, see `docs/google-tasks-setup.md`) and press **Sync Google**. New and
  changed Google tasks come in; finishing one here ticks it off in Google.
  Tasks you ticked off in Google are completed here only after you confirm.
  Nothing is deleted on either side.

## 0.12.0 — 2026-12-27

- **Focus tab**: a place of its own for focus sessions. Pick a task (or type
  a new one), choose any time from 1 minute to 4 hours, and watch a large
  clock while it runs. Right-clicking the installed app's icon offers it too.
- **Focus time follows the task**: a session now lasts as long as the task
  still needs, its estimate minus the time already tracked, also from the ⋯
  menu and F. Tasks without an estimate use your usual length (Settings →
  Focus, now also 1 h). The Focus tab can set the task's estimate from the
  time you chose.

## 0.11.0 — 2026-12-27

- **Study with**: keep links to your course page, VS Code project or Claude
  chat on a task, or on all tasks of a category, and open them from the
  focus bar. "Quiz me (Claude)" starts a chat about the task in the Claude
  desktop app. Set them up with "Study with…" in the focus bar or a task's
  ⋯ menu.
- Backups made now need this version or newer to restore.

## 0.10.1 — 2026-12-27

- **Every season keeps its tree**: the Grove used to drop the tree of any
  season older than the last 12. Now they all stay; "Show older" in the
  Grove brings them up.
- Backups made now need this version or newer to restore.

## 0.10.0 — 2026-12-27

- **Focus mode**: pick "Focus for 25 min" in a task's ⋯ menu (or press F on
  it). A bar shows the time left on every tab while a bud swells on your
  tree; finish the task and the bud becomes its fruit. Pause, stop early or
  switch windows as you like: nothing wilts and nothing is lost. The time
  counts towards the task's timer. Choose 15, 25 or 45 minutes in Settings →
  Focus; when it ends you get a message, a sound (if on) and a notification
  (if allowed and the app is in the background).
- **Calmer task rows**: short difficulty chip, quieter timer and streak
  (the full names are in the tooltips).
- **Tidier Tree tab**: controls are grouped under View and Season, and the
  colour legend sits with the fruits.

## 0.9.1 — 2026-12-27

- **Several windows stay in step**: a change in one tab or window shows up
  in the others at once. Before, the last one to save could undo what
  another had just done.
- **Newer data is never overwritten**: an out-of-date copy of the app now
  leaves it alone and asks you to reload. (Copies older than this version
  can't do that yet, so close old windows when you update.)
- **Damaged saves and backups are repaired** on load instead of breaking
  the task list.
- **Monthly tasks keep their day**: 31 Jan → 28 Feb → 31 Mar, no longer the
  28th forever. (Tasks that already moved need their date set once.)
- **One scrollbar**, at the window's edge, on Tasks, Stats and Settings.
- **Quick add keeps your words**: "Read Sun Tzu" and "Read the daily news"
  stay whole; short day names, `45m`, `daily`, `weekly` and `monthly` count
  only at the end. New: `every friday`, `every day`, `every week`,
  `every month`.
- **Reminders of repeating tasks** fire on every occurrence while the app
  stays open, not only the first time.
- Saves and backups from older versions still load; a backup made now
  won't load in 0.9.0.

## 0.9.0 — 2026-12-24

- **The tree stands in real ground**: trunks widen into roots that sink
  into the earth, with grass, snow, sand or stones growing over them and
  shade under the crown. Nothing hangs through the ground any more, and
  low branches level out above it.
- **18 backgrounds to unlock**, from Lakeside and Palm Beach to a Volcano,
  Sky Isles and the Moon. You earn them through milestones (what you have
  already done counts) and pick one under the tree. Each follows the time
  of day, and an archived season keeps the background it ended in.
- **Backgrounds everywhere**: the Grove, time-lapse and saved pictures
  show the scenery too; pictures now fill the whole image.
- **Better fit**: the tree is drawn larger in small windows, and wide
  crowns are no longer cut off on phones.
- **Smoother**: a full-grown tree takes much less work to draw, and fast
  screens no longer draw it more than 60 times a second.
- Saves and backups from older versions still load; a backup made now
  won't load in 0.8.

## 0.8.0 — 2026-12-24

- **A new pixel tree** that grows continuously: every completed task makes
  it visibly grow, instead of jumping between stages. All ten species,
  your current tree and the whole Grove are drawn in the new style, from
  the same seeds. Your fruits, points and seasons are unchanged.
- **Real motion**: branches bend and spring back in uneven gusts, fruits
  swing, leaves come loose and settle on the ground. Tap the tree to
  shake it.
- **New fruits pop in** when you next open the Tree tab and bounce their
  branch; the hardest ones (D9–10) throw sparks.
- **Smaller and faster**: the old renderer is gone (about 190 KB less to
  download), and a saved tree is a few hundred bytes. Saves and backups
  from older versions still load; a backup made now won't load in 0.7.

## 0.7.0 — 2026-12-23

- **Reminder notifications**: allow them in Settings → Notifications and
  reminders also pop up as system notifications while Task Tree is
  minimised or in a background tab. Clicking one brings the app back.

## 0.6.0 — 2026-12-23

- **Young trees by species**: each species has its own seedling (needles,
  winged leaves, a blossom bud …) and saplings show larger leaves, so
  trees differ from day one.
- **Day and night sky** behind the tree: follows your clock (dawn, day,
  dusk, night), or pick Day or Night in Settings → Tree.
- **Time-lapse**: replay a season from the seed, fruit by fruit, on the
  Tree tab or for any Grove season.
- **Save picture**: a PNG of your tree, square or wallpaper-sized for your
  screen; also for past seasons in the full-size Grove view.
- **Bigger Grove**: click a past season's thumbnail to see that tree full
  size, with its goal, species, stage and fruits.
- **Fruit labels on hover**: with a mouse, pointing at a fruit on the tree
  shows its task name and difficulty.

## 0.5.0 — 2026-12-23

- **Season prompt**: when your tree becomes a World Tree, a message offers
  "Plant next season", which opens the Tree tab with the new-season dialog.
- **Overflow carries over**: points past World Tree give the next season
  a head start (up to 16 points, a Growing Tree), so big plans never
  waste effort. The Tree tab and the new-season dialog show it.
- **Seasonal weather**: snow, blossom, fireflies or falling leaves over the
  tree by the real calendar; Settings → Seasons picks the hemisphere or
  turns it off.
- **Gentle wilt**: overdue tasks make the leaves droop a little, and they
  recover as soon as those tasks are done or moved. Nothing is lost.
- **Season goals**: name a season and give it an end date ("Winter
  exams, ends in 51 days"); the name follows it into the Grove and Stats.
- **Today's focus**: pick up to three tasks for today from the ⋯ menu;
  finishing all of them brings birds to your tree for the day.
- **This week** card on Stats: fruits and points against last week,
  active days, hardest task, streaks kept, and a one-line reflection
  (last week's line is shown back to you).
- **Four new achievements**: Five-Day Run and Fortnight (tasks done days
  in a row), Week Planner (tasks due on 5 of the next 7 days), Focused (a
  full three-task daily focus).
- **Streak tiers**: Fresh, Warming up, Committed, Rooted, Legendary on the
  streak chip, with a coloured ring around the checkbox from 5 days on.
- Due dates in another year show the year ("Due Dec 21, 2027").
- Everyday examples in the add box and the welcome.

## 0.4.0 — 2026-12-23

- **Light theme**: follows your device by default; Settings → Appearance
  picks System, Light or Dark. The tree keeps its night stage.
- **Settings tab**: sound, tree display (light direction, wind,
  particles), Data (Backup, Restore, Import/Export tasks, Reset) and app
  info. The header keeps only the notification bell and Install app.
- **Notification bell**: the last 20 notifications of this session.
- **First-run welcome** in three steps, and empty states that say what to
  do next.
- The task editor stacks its fields on phones.
- **Update notice**: when a new version is ready, a toast offers Reload.
- **Accessibility**: the task ⋯ menu works fully from the keyboard; the
  Tree tab has a "Fruits on this tree" list (by difficulty and date) for
  screen readers and anyone who prefers text; with reduced motion, new
  growth appears at once.
- Easier to read: no text below 12 px, and hints and locked items meet
  the 4.5:1 contrast minimum.

## 0.3.0 — 2026-12-23

**Your data is safer**
- Saved in the browser's database (IndexedDB): no more 5–10 MB limit.
  Existing data moves over by itself on first start.
- Automatic snapshots: one a day (kept 7 days) and one before every
  Restore or Reset. Restore lists them: "restore from yesterday" is a click.
- Restore shows what a backup holds before replacing anything.
- A reminder when your last Backup is two weeks old.
- Seasons older than the Grove's 12 keep their fruits, so Stats and
  achievements count every season.

**Tasks**
- Undo for completing, deleting and Clear completed.
- Search and filters (category, difficulty, due); categories get colours
  and suggestions; a Category view.
- A plan strip: today and the next 7 days with planned hours, and "move
  all overdue to today / tomorrow".
- Quick add understands "GEE ch. 3 tomorrow 2h d7".
- A timer per task, against its estimate.
- Calendar view and an .ics download for your calendar app.
- Export tasks back to the task list format, with what is done.
- Rename, tick and reorder subtasks in the editor.
- Keyboard shortcuts: N, /, J/K, X, ? (press ? for the list).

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
