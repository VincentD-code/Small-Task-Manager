# Desktop QA Checklist

Manual smoke after any change to `src-tauri/`, `index.html`, or `src/lib/desktop.ts`.
Requires a Windows `tauri build` (signed updater artifacts need `TAURI_SIGNING_PRIVATE_KEY*`;
see `docs/desktop-app.md`).

## Fresh install
- [ ] Installer runs (NSIS, currentUser, English, no language selector).
- [ ] First launch shows Tasks tab; no blank window (CSP allows `ipc:` IPC).
- [ ] DevTools console: zero CSP violations (report-only meta mirrors enforced policy).

## Shell
- [ ] Tray icon present with tooltip; left-click toggles hide/show.
- [ ] Tray right-click shows menu (Show / Quit); Quit exits, Show focuses.
- [ ] Window close minimizes to tray; Quit from tray menu exits.
- [ ] Autostart toggle in Settings reflects OS state and persists.
- [ ] Notification permission denied path: no crash, no repeated nags.

## Updates (desktop only)
- [ ] Launch with network: update banner appears only when `latest.json` reports newer.
- [ ] "Later" dismisses per version (relaunch still dismissed).
- [ ] Airplane mode: no banner, no error toast, console clean.
- [ ] Install & relaunch works from a signed build.

## Web fallback (plain browser, `npm run dev`)
- [ ] No Tauri imports in bundle errors; Settings toggle disabled with helper text.
- [ ] Update check skipped; notify no-ops; autostart toggle disabled.
