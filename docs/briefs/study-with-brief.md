# Brief: "Study with" (study tools in focus mode)

Status: step 1 done 2026-12-27 (v0.11.0); steps 2 and 3 open. Builds on focus mode (v0.10.0, see
[tasks.md](../product/tasks.md#focus-mode)).

## Why
The user studies with VS Code, PDFs and Claude (Socratic tutor) and wants
them at hand during a focus session. Focus mode blocks nothing, and a web
page can't see or block other programs, so an "allowed apps" list would do
nothing. Instead, the app opens the tools.

## What
A "Study with" list on a task. During a session its entries are buttons in
the focus bar (`app/FocusSessionBar.tsx`).

## Order
1. **Links, VS Code, Claude**
   - Any web link (Moodle, a video, an online PDF).
   - VS Code: opens a project folder through a `vscode://file/...` link; the
     browser may ask to confirm.
   - Claude: a saved chat link. Also try a new chat with a prepared prompt
     ("Quiz me on <task name>"); check first that claude.ai supports it.
2. **PDFs on the computer:** picked once through the File System Access API
   (Chrome and Edge only). The browser may ask for permission again, and the
   picks can't go into backups.
3. **Floating timer:** a small always-on-top window with the time left
   (Document Picture-in-Picture, Chrome and Edge only).

## Decided for step 1 (2026-12-27)
- Lists per category as well as per task (the user agreed).
- Allowed: `https:`, `http:`, `vscode://file/`, `claude://claude.ai/`.
  Import files don't carry links.
- Claude chats with a prompt use the desktop app's documented
  `claude://claude.ai/new?q=` link; the website's version isn't documented.

## To settle (as planned; the rest concerns steps 2 and 3)
- Lists per category as well as per task (proposed: all "Uni" tasks share
  one). The user hasn't confirmed this yet.
- Allow only known link types (`https:`, `http:`, `vscode:`), also in the
  sanitizer and task import; never `javascript:`.
- Saved links change the stored shape: version bump, `migrate`, sanitizer
  and test. Decide whether import files may carry them.
- Check everything under the strict CSP, opening a local PDF above all.

## Not planned
Blocking websites (needs a browser extension) or programs (needs a desktop
app), unless the user asks.
