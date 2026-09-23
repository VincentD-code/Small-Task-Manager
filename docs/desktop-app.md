# Desktop App (Tauri)

Spirit Bonsai ships as a native Windows app: the Vite web build wrapped in a
Tauri 2 shell (`src-tauri/`). Chrome stays your dev browser — the installed
`.exe` runs independently on the system WebView2 engine.

## Machine setup (one time, Windows)

1. **Rust toolchain** (for compiling the native shell):
   ```powershell
   winget install --id Rustlang.Rustup -e --silent --accept-package-agreements --accept-source-agreements
   ```
   Then install the stable toolchain:
   ```powershell
   rustup toolchain install stable-x86_64-pc-windows-msvc
   rustup default stable-x86_64-pc-windows-msvc
   ```
2. **MSVC + Windows SDK** (the Rust linker — several GB, may need admin):
   Download [vs_BuildTools.exe](https://aka.ms/vs/17/release/vs_BuildTools.exe),
   run it, tick **"Desktop development with C++"**, install.
3. **Refresh your terminal's PATH.** The Rust installer appends
   `C:\Users\<you>\.cargo\bin` to your *user* PATH, but terminals opened
   *before* that change keep the old environment. **Close every terminal
   window (and quit VS Code if you use its integrated terminal), then reopen.**
   Verify:
   ```powershell
   cargo --version   # expect: cargo 1.98.x
   rustc --version
   ```
   If a shell still can't find `cargo`, patch that session once with:
   ```powershell
   $env:Path += ";$env:USERPROFILE\.cargo\bin"
   ```
   and check `where cargo`. Persistent absence means the registry entry is
   missing — re-run step 1 or add it manually to user PATH.
4. **Check the full environment** (all lines should be ✔):
   ```powershell
   npx tauri info
   ```

## Everyday commands

```powershell
npm run dev          # web dev in Chrome (unchanged workflow)
npm run tauri:dev    # live desktop window with hot reload
npm run tauri:build  # setup.exe + updater artifacts (needs signing key, below)
```

`cargo metadata` failing with "program not found" always means one thing:
that shell's PATH predates the Rust install — see step 3.

## Updater signing

Releases are signed so the auto-updater trusts them:

- Keypair lives **outside the repo** at `~/.tauri-spirit-bonsai.key`
  (private) / `~/.tauri-spirit-bonsai.key.pub` (derived). Never commit it.
- Public key is pinned in `src-tauri/tauri.conf.json` (`plugins.updater.pubkey`).
- Local builds read the private key from the `TAURI_SIGNING_PRIVATE_KEY`
  environment variable plus `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` (both set at
  user level on the dev machine). Without them, `tauri build` still produces
  the installer but fails at the signing step.
- Release builds (`.github/workflows/release.yml`, on `v*` tags) read both
  from the `TAURI_SIGNING_PRIVATE_KEY` / `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`
  GitHub Actions secrets — add them (key file contents + password) before
  cutting a release. The workflow publishes a draft release; the updater
  manifest (`latest.json`) is generated automatically alongside the `.sig`.
- The update feed is GitHub Releases:
  `https://github.com/VincentD-code/Small-Task-Manager/releases/latest/download/latest.json`.
  Publishing the draft release makes installed apps offer the update on next
  launch. Cut one with: `git tag v0.1.0; git push origin v0.1.0`.

Regenerate (rotates trust — old installs stop accepting updates):
```powershell
npx tauri signer generate -w ~/.tauri-spirit-bonsai.key --ci
```
then copy the printed public key into `tauri.conf.json` and update the secret.

## Architecture notes

- `src-tauri/src/main.rs` — window, tray icon (Show/Quit, left-click toggle),
  hide-on-close (quit only from tray), single-instance focus, autostart /
  notification / updater / process plugins.
- `src-tauri/capabilities/default.json` — least-privilege command allowlist.
- `src/lib/desktop.ts` — frontend helpers; every function no-ops in a plain
  browser via `__TAURI_INTERNALS__` detection.
- Persisted saves stay in `localStorage` (validated, versioned migrations).
- Native extras: Settings dialog (startup toggle), breakthrough-ready
  notification, startup update check with install banner.
