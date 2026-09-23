Good evening — full audit done. Here is the complete improvement inventory for Spirit Bonsai (Small-Task-Manager), ordered with critical bugs first, as requested. This is a plan only, no changes made.
P0 — Critical bugs (fix first)
Game logic:
 1. src/engine/mutations.ts:78-82 — affinity broken: name.includes(affinity) never matches (fire vs ember_core/solar_flare). Most qi-types.ts:3-64 names missing from QI_AFFINITY:21-31 → always falls back to full pool. Fix: affinity map by Qi ID, seeded RNG, test with mocked RNG.
 2. src/store/cultivationStore.ts:29-36 — cycleQi never reset on breakthrough/rebirth; rebirthStore.performRebirth doesn't call resetCultivation. After 1 rebirth calculateTreeStage() instantly returns 10. Fix: atomic rebirth transaction resetting cultivation + qi + tree.
 3. src/engine/cultivation.ts:40-42 — first rebirth yields 0 essence when highestRealm=0. Add base floor.
 4. src/store/eventStore.ts:28-30 + 84-97 — when all 10 events in resolvedEvents, pool=[] → rollDailyEvent returns undefined → crash. Add empty-pool guard + rotation/reset.
 5. src/engine/tree-growth.ts:141-147,240 — rngCursor captured before generateAttractionPoints, then reused → correlated RNG streams. Capture after generation.
 6. src/engine/tree-growth.ts:253-254 — growthStage+1 even when madeProgress=false → inflated stage with 0 nodes.
 7. src/engine/qi.ts:33 — BASE_QI_RANGES[difficulty] crashes on invalid difficulty. Validate + fallback.
 8. src/engine/qi.ts:89-90 — duplicate if(diffDays<=1), future dates preserve streak, Math.floor(ms/86400000) DST bug, lastCompletedDate===null:84 discards streakDays arg. Use date-fns style calendar-day diff.
 9. src/store/taskStore.ts:40 — streakCount+1 on every toggle-on, same-day re-toggle inflates. Compare calendar day.
10. src/store/taskStore.ts:61 — t.subtasks.map crashes if subtasks undefined. Default [].
11. src/store/taskStore.ts:22 — crypto.randomUUID() crashes on http/old browsers/tests. Add fallback.
12. src/store/rebirthStore.ts:73-77 vs src/engine/cultivation.ts:34-43 — duplicated essence math diverging on count semantics. Single source in engine/cultivation.ts.
13. src/lib/species.ts:21,28... negative bonuses (-1/-2) unclamped → negative qiAbsorption → negative calculateQiReward:39, negative streakGrace. Clamp at 0.
14. src/store/rebirthStore.ts:63-71 — check-then-spend non-atomic. Combine in one set.
15. src/store/cultivationStore.ts:44-45 — realmRank+1 as RealmRank no <=70 check; subLevel=(+1)%10 ignores lib/realms.ts varied sublevels (9/8/3/10).
16. src/components/events/DailyEventPanel.tsx:27-33 — free_qi_types filters inventory v===0 but inventory only holds >0 keys → never grants.
17. src/store/treeGrowthStore.ts:46-69 — generation+1 even when nodes<=1 skips archiving → gaps; archived mutations.map(m=>m.id) loses tier; species switch :41 silently discards tree.
Rendering / leaks:
18. src/engine/tree-renderer.ts:105-109 — LCG (seed*9301+49297)%233280, negative h on large seed → negative rng(); 192-197,289-293 only removeChild(g), never Graphics.destroy() → GPU leak; :280 fixed 0.025*speed frame-rate dependent → use ticker.deltaMS.
19. src/App.tsx:14-21 — setInterval(1000, addQi(20)) with deps [addQi, dantianQi, capacity] recreates timer every tick. Use [] + getState() read.
P1 — State / persistence overhaul
Thought · 5.2s
Good evening — I reviewed Small-Task-Manager (spirit-bonsai). It's in good shape architecturally (clean types / lib / engine / store / components split), but there is a full overhaul worth of bugs + hygiene to do. Here is the full inventory, ordered for critical bugs first, as requested:
P0 — Critical bugs (fix first)
Engine:
 1. src/engine/mutations.ts:78-82 — affinity broken: name.includes(affinity) never matches (fire vs ember_core, solar_flare). Falls back to full pool. All qi-types.ts:3-64 names (Wood, Metal, Time, Gravity, etc.) missing from QI_AFFINITY:21-31. Fix: explicit affinity: QiElement[] map per mutation, seeded RNG param.
 2. src/store/cultivationStore.ts:29-36 + src/store/rebirthStore.ts:63-77 — cycleQi never reset on rebirth, resetCultivation not called by performRebirth. Post-rebirth calculateTreeStage() instantly maxes. Fix: atomic performRebirth() transaction resetting cultivation + qi + tree.
 3. src/store/eventStore.ts:28-30,84-97 + src/engine/../lib/events.ts:86 — when all 10 events resolved, pool=[] → undefined → crash. Number(valueStr) can be NaN. Fix: guard empty pool, use {type, value} object not "type:value" string (lib/events.ts:93, eventStore.ts:48).
 4. src/engine/tree-growth.ts:141-147,240 — rngCursor captured before generateAttractionPoints(), re-seed reuses stream. Fix: capture after generation.
 5. src/engine/tree-growth.ts:253-254 — growthStage+1 even if madeProgress=false. Fix: only advance on progress.
 6. src/store/taskStore.ts:22 — crypto.randomUUID() crashes on http/old browsers/tests. Fix: fallback: crypto?.randomUUID?.() ?? nanoid/uuidv4.
 7. src/store/taskStore.ts:40,61,69-75 — streak +1 on every toggle-on (same-day re-toggle inflates); subtasks.map crashes if undefined; toDateString() locale-dependent. Fix: date-key guard, ?? [], toISOString().slice(0,10).
 8. src/engine/qi.ts:33,89-90 — invalid difficulty crashes destructure; duplicate if(diffDays<=1), future dates preserve streak, DST bug. Fix: validate + date-fns-style day diff.
 9. src/engine/cultivation.ts:40-42 — first rebirth highestRealm=0 → essence=0. Fix: max(1, ...) floor.
10. src/store/rebirthStore.ts:63-71 + src/lib/species.ts — negative bonuses (-1/-2) unclamped → negative qiAbsorption, negative rewards, negative streakGrace. Fix: clamp(min, max).
Renderer / stores:
11. src/engine/tree-renderer.ts:105-109,192-197,280,289-293 — LCG can go negative, removeChild without Graphics.destroy() leaks, fixed 0.025*speed frame-rate dependent. Fix: ((x% m)+m)%m, proper destroy, deltaTime.
12. src/store/treeGrowthStore.ts:41,46-69 — species change discards tree silently, preserves invalid species, generation+1 even when archiving skipped. Fix: confirm dialog + validation + only bump on archive.
13. src/store/qiStore.ts:20-36 — Record<string,number>, addQiType(string) unvalidated, releaseAll drops future keys. Fix: Record<QiTypeName, number>.
P1 — Type safety / duplication
14. src/types/index.ts:37 — RealmRank = number. Fix: branded type 0-70 + <=70 check in cultivationStore.ts:44.
15. src/types/index.ts:12-13 — dueDate + deadline duplication, opaque reminder:string|null, updateTask Partial<Task> allows id overwrite. Fix: Omit<Task,'id'|'createdAt'>.
16. Duplicated essence math: engine/cultivation.ts:34-43 vs rebirthStore.ts:73-77. Fix: single source.
17. Dead calculateCapIncrease: cultivation.ts:45-50.
18. Copy-paste paint: tree-renderer.ts:158-165 vs 239-245, paintAll vs startTreeAnimation:235-268. Fix: shared paintNode(g, node).
19. id===index invariant: tree-growth.ts:159-161,218-219, tree-renderer.ts:171,252-253. Fix: Map<id, node>.
20. Record<string,...> losses: mutations.ts:21, qi.ts:4,13, tree-renderer.ts:8,25,42. Fix: union types + exhaustive check, no silent ?? oak.
21. Magic numbers: qi.ts:36,44-45,52-53, cultivation.ts:22-31, cultivationStore.ts:45,53. Fix: named constants config.
22. RebirthData.statUpgrades Partial vs store full Record drift: types/index.ts:79 vs rebirthStore.ts:40-50.
P2 — State / persistence / architecture
23. 8x localStorage keys, no version/migrate/partialize except treeGrowthStore.ts:77 bare version:1. Old saves → undefined fields. Fix: add version+migrate to all, partialize large fields.
24. Bloat: qiStore.ts:18 54-key map + treeGrowthStore.ts:21-28 full nodes+points (~300-380) + archive[12] + JSON.parse(JSON.stringify) per stage in tree-growth.ts:241-242. Fix: persist deltas/seed+stage, rebuild procedurally.
25. No root store / atomic rebirth orchestration, getters (getTreeStage, getActiveBoost) not memoized selectors. Fix: createJSONStorage + selectors + useShallow, single performRebirthTransaction().
26. DEFAULT_PROGRESS cultivationStore.ts:15-22 reused by reference. Fix: factory () => ({...}).
27. makeSeed tree-growth.ts:76-78 low entropy. Fix: crypto.getRandomValues.
P3 — Performance
28. App.tsx:14-21 — setInterval(1000, addQi(20)) deps [dantianQi, capacity] recreates every tick. Fix: [] + getState() read.
29. Whole-store subscriptions: Dashboard.tsx:13-16, TaskList.tsx:14-19. Fix: fine-grained selectors.
30. TreeDisplay.tsx:82,110-111,118 — resolution:1 blurry HiDPI, device-px vs CSS-size mismatch, store.advance() inside effect loop. Fix: autoDensity + devicePixelRatio, correct size, move advance out.
31. ArchiveThumb TreeDisplay.tsx:12-47 per-entry canvas, unbounded overflow-x-auto:195. Fix: virtualize/limit.
32. QiReleasePanel.tsx:95 inline .sort() + find per row. Fix: useMemo.
33. Bundle: Pixi ~1MB+ eagerly loaded, no manualChunks. Fix: React.lazy(() => import('./TreeDisplay')) for tree tab + vite.config.ts chunks.
P4 — Accessibility (currently zero aria-* in src/)
34. Tabs App.tsx:53-67: add role=tablist/tab/tabpanel, aria-selected, arrow-key nav.
35. Forms TaskForm.tsx:59-119,147: htmlFor/id, label icon-only +.
36. Icon-only TaskList.tsx:131-134,169-173: aria-label, always-visible focus, not just group-hover:opacity-100.
37. Progress bars TaskList.tsx:82-87, CollectionsPanel.tsx:49-54: role=progressbar + aria-valuenow/min/max.
38. Dialogs RebirthPanel.tsx:174-232, BreakthroughOverlay.tsx:21-22: role=dialog aria-modal, focus-trap, Esc, keyboard backdrop.
39. index.css:3-13: add prefers-reduced-motion guard for bounce/fade/pulse/ping.
P5 — Tooling / hygiene / docs (your “Archive to docs” choice)
40. package.json:6-11: missing test, coverage, typecheck, lint:fix, format. Add.
41. .oxlintrc.json:1-8: only 2 rules, no type-aware (README even documents unimplemented fix). Enable oxlint-tsgolint + import/unicorn.
42. Tests: only 4 files (qi/mutations/tree-growth/treeGrowthStore). Zero coverage for cultivation.ts, renderer, 7 stores, lib/, components. Add component tests (deps already installed: testing-library/jest-dom/jsdom).
43. tsconfig.node.json:22 misses vitest.config.ts. tsconfig.app.json good (noUnusedLocals, erasableSyntaxOnly).
44. index.html:1-13: generic title, no meta description/theme-color/og. Fix.
45. No .github/**/* CI. Add ci.yml: oxlint + tsc + vitest + vite build.
46. README.md:1-32 is stock Vite template. Rewrite from docs/ (10 files currently unlinked: cultivation-system, gameplay-loop, roadmap, etc.).
47. Archive, per your answer: move Tree-Growing-Algorithm-main/*.py → docs/reference/python-prototype/, remove dist/ from git (git rm -r --cached dist, keep .gitignore:10-12), delete public/icons.svg:1-24 (unreferenced; keep favicon.svg).
48. Placeholders: CollectionsPanel.tsx:23-28,123-132 (Coming Soon), TaskForm.tsx:26,41-43 (estimatedTime=30, null dates always). Trim types or implement.
49. Suspect: DailyEventPanel.tsx:27-33 inventory v===0 filter never hits if only >0 keys stored.
P6 — Product / UX
50. Reset App.tsx:23-27: confirm()+localStorage.clear()+reload wipes everything cross-app. Fix: namespaced clear + custom dialog + export backup.
51. Dashboard.tsx:12-70 heavy single page (6 cards + 4 panels). Split to tabs/routes, add react-router deep-linking (currently tab state lost on reload).
52. TreeDisplay + Collections isolated tabs with no cross-link from task completion feedback.
Proposed execution order for full overhaul:
1. P0 bugs + regression tests (seeded RNG, fake timers)
2. P2 persistence/migrate + atomic rebirth + selectors
3. P1 type/duplication cleanup
4. P5 tooling: scripts, CI, README, archive prototype, untrack dist, meta
5. P3 perf: interval, lazy Pixi, HiDPI
6. P4 a11y pass
7. P6 UX: router, dashboard split, safe reset