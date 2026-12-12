# Signal Files/Shots toggles and screenshots panel: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Signal gets visible `FILES` and `SHOTS` toggles in the tab bar, a panel of recent screenshots you drag or click into a terminal, and a key that pastes the newest one.

**Architecture:** Everything lives in the `signal` mod. A new pure file (`shots-model.js`) decides which files are listed, their order, their age labels and their thumbnail names; Node tests cover it. A new view file (`shots.js`) lists the folder with `exec`, keeps small copies under Herdr's `data/signal-shots/`, draws them, and owns the paste. `tabs.js` draws the toggles; `bar.js` keeps owning key commands.

**Tech Stack:** Herdr mod API (`herdr`, `gpui-kit`, `gpui-base`), plain ES modules, `node --test`, bash install test. macOS tools at run time: `defaults`, `stat`, `sips`, `osascript`.

**Spec:** `plans/signal-shots-2026-12-12.md`

## Global Constraints

- Signal only. `index/` changes in one place: `index/mods/index/model.js` must stay byte-identical to Signal's copy (`tests/signal.test.js`).
- The repo is public. No real paths, usernames, screenshot names or space names in code, tests, docs or images. Tests use made-up paths under `/home/me`. Thumbnails are written only under the user's Herdr home.
- Amber and teal keep their one job each. Toggles use `t.raised` / `t.foreground` / `t.muted`.
- Keys, bound under `layout:signal`: `cmd-shift-s` → `signal.shots`, `cmd-shift-v` → `signal.paste-shot`. `cmd-shift-g` stays.
- Listed: png, jpg, jpeg, heic (any case), newest first, at most 24.
- No commits unless Aaron asks.

## What the trials settled (2026-12-12)

1. `image()` does not draw an absolute path. It draws paths relative to the Herdr home, such as `data/<dir>/x.png`. So thumbnails are required, not optional.
2. `sips -Z 480 <src> --out <dest>` makes a usable small copy; that also settles the speed question.
3. Clipboard-then-`terminal.paste` was not tried: it pastes into whatever terminal has focus, and Aaron was typing in one. Task 4 tries it by hand.

## Review Focus

1. A file name with spaces, quotes or macOS's narrow no-break space ("8.55.33 AM"): listed, thumbnailed, dragged and pasted intact. (Task 1 test; never build shell strings from names, pass them as arguments.)
2. A folder that doesn't exist or is empty: the panel says so; ⇧⌘V does nothing. (Task 1 test for parsing empty output; Task 3 by hand.)
3. A screenshot replaced under the same name: the thumbnail changes, because its name includes the modified time. (Task 1 test.)
4. Not macOS: the panel says screenshots need macOS; nothing is run. (Task 3.)
5. `herdr-app check` runs `init()` for real: no `exec` while `checking()`. (Task 3.)

---

### Task 1: `shots-model.js`, the pure part

**Files:**
- Create: `signal/mods/signal/shots-model.js`
- Test: `tests/shots.test.js`

**Interfaces (produces):**
- `LIMIT = 24`, `REPEAT_MS = 4000`
- `folderFrom(stdout: string, code: number, home: string): string` — trimmed `defaults` output with a leading `~` expanded and a trailing `/` dropped; `${home}/Desktop` when code ≠ 0 or the output is empty.
- `parseListing(stdout: string): {path, mtime}[]` — lines of `<seconds>\t<absolute path>`; images only; newest first; ties by path; at most `LIMIT`. Bad lines are skipped.
- `ageLabel(ms: number): string` — `<60s` "just now", then `4m ago`, `3h ago`, `yesterday` (24–48h), `5d ago`.
- `thumbName(path: string, mtime: number): string` — `t<mtime>-<8 hex of a string hash of path>.png`; only `[a-z0-9.-]`.
- `nextPaste(memory: {at, index}|null, count: number, now: number): {at, index}|null` — index 0 on a first press; index+1 when pressed within `REPEAT_MS` of `memory.at`, stopping at the last; null when count is 0.

- [ ] **Step 1: Write `tests/shots.test.js`** with these cases:
  - `folderFrom("~/Pictures/Shots\n", 0, "/home/me")` → `/home/me/Pictures/Shots`; `("/Volumes/x/", 0, …)` → `/Volumes/x`; `("", 1, "/home/me")` and `("\n", 0, "/home/me")` → `/home/me/Desktop`.
  - `parseListing` of `"100\t/s/a.png\n300\t/s/Shot 2026-01-01 at 8.55.33 AM.png\n200\t/s/b.MOV\n250\t/s/c.JPG\nnonsense\n"` → paths in order: the 300 one (name intact), `/s/c.JPG`, `/s/a.png`.
  - `parseListing("")` → `[]`; 30 png lines → 24 results, the newest 24.
  - `ageLabel`: 5 000 → "just now"; 4·60 000 → "4m ago"; 3·3 600 000 → "3h ago"; 30·3 600 000 → "yesterday"; 5·86 400 000 → "5d ago".
  - `thumbName("/s/a b'c.png", 100)` matches `/^t100-[0-9a-f]{8}\.png$/`; differs for mtime 101; differs for another path.
  - `nextPaste(null, 3, 1000)` → `{at:1000,index:0}`; then `(prev, 3, 2000)` → index 1; `({at:1000,index:2}, 3, 2000)` → index 2; `({at:1000,index:1}, 3, 9000)` → index 0; `(null, 0, 1)` → null.
- [ ] **Step 2:** `node --test tests/shots.test.js` fails (module missing).
- [ ] **Step 3:** Implement the file. No imports.
- [ ] **Step 4:** The test passes.

### Task 2: the role, the layout block and the keys

**Files:**
- Modify: `signal/mods/signal/model.js` and `index/mods/index/model.js` (`roleOf`: add `"shots"` to the list, same edit in both)
- Modify: `signal/layouts/signal.json` (third child of `panel-body`: `{ "id": "shots", "type": "block", "content": { "mod": "signal", "props": { "role": "shots" } } }`)
- Modify: `signal/keys.json` (the two keys above)
- Test: `tests/signal.test.js`, `tests/install.test.sh`

- [ ] **Step 1: Tests.** In `signal.test.js`: `roleOf({ role: "shots" })` is `"shots"`; `signal.json`'s `panel-body` has children `files`, `changes`, `shots` and the last is the `signal` mod with role `shots`; `signal/keys.json` maps `cmd-shift-s` to `signal.shots` and `cmd-shift-v` to `signal.paste-shot`. In `install.test.sh`'s `install_signal`: the merged keys include both.
- [ ] **Step 2:** `npm test` fails on those.
- [ ] **Step 3:** Make the three edits.
- [ ] **Step 4:** `npm test` passes, including the byte-for-byte check.

### Task 3: `shots.js`, the panel

**Files:**
- Create: `signal/mods/signal/shots.js`
- Modify: `signal/mods/signal/main.js` (add `shots` to `ROLES`; update the header comment's role count)

**Interfaces:**
- Consumes: everything Task 1 produces.
- Produces: `init(view, props, cx)`, `render(view)`; `listShots(): Promise<{folder, shots}>`; `pasteShot(path): Promise<boolean>` (Task 4 uses the last two).

Decisions:
- Folder: `exec("defaults", ["read", "com.apple.screencapture", "location"])` → `folderFrom`. A failed `exec` counts as code 1.
- Listing: `exec("/usr/bin/find", [folder, "-maxdepth", "1", "-type", "f", "-exec", "/usr/bin/stat", "-f", "%m%t%N", "{}", "+"])` → `parseListing`. Names travel as arguments, never inside a shell string.
- Thumbnails: `data/signal-shots/<thumbName>` under `appHome()`. For each listed shot with no thumbnail yet: `mkdir -p`, then `sips -s format png -Z 480 <src> --out <dest>`, one at a time, redrawing after each. Know which exist from one `ls` of the folder at load. Delete thumbnails no longer listed.
- Reload on `watchFolder(folder)`; also redraw once a minute so ages stay true. Cancel the watch if the folder changes.
- Skip all `exec` while `checking()`; off macOS (`window()?.platform !== "macos"`), draw "Screenshots need macOS for now." and run nothing.
- Draw: header row with the folder (`tilde` from `bar.js`) in muted 11 px bold capitals; a scrolling two-column grid; each cell a rounded, clipped box at a fixed height with the image filling its width, then the age in dim 11 px. A cell with no thumbnail yet is a `t.raised` box. Empty: "No screenshots in <folder>".
- Each cell: `.id(...)`, `.drag_paths([path])`, `.cursor_pointer()`, hover outline in `t.foreground`, click → `pasteShot(path)`.
- `pasteShot`: `exec("osascript", ["-e", "on run argv", "-e", "set the clipboard to (POSIX file (item 1 of argv))", "-e", "end run", path])`; on code 0, `run("terminal.paste")` and resolve true.

- [ ] **Step 1:** Implement; `herdr-app check signal/mods/signal` passes.
- [ ] **Step 2:** `./install.sh signal`; `herdr-app do layout.select '{"stack":"panel-body","child":"shots"}'` and `layout.show {"id":"panel"}`; `herdr-app status` shows no errors; `herdr-app shot` shows thumbnails newest first with ages.

### Task 4: toggles, keys and the paste

**Files:**
- Modify: `signal/mods/signal/bar.js` (export `togglePanel`; export `panelOpen(id): boolean`; commands `shots` and `paste-shot`)
- Modify: `signal/mods/signal/tabs.js` (the toggles after the label)

Decisions:
- `panelOpen(id)`: the panel isn't hidden and `panel-body.active === id`.
- Toggle: 22 px high, 9 px side padding, radius 4, 11 px bold; closed is `t.muted` with a `t.hover` hover; open is `t.raised` fill with `t.foreground`. Order: label, `FILES`, `SHOTS`, 4 px apart, 12 px after the label. `cx.stop_propagation()` on mouse down so the bar doesn't drag the window.
- `paste-shot`: `view.pasted = nextPaste(view.pasted, shots.length, Date.now())` after `listShots()`, then `pasteShot(shots[index].path)`.

- [ ] **Step 1:** Implement; `npm test` and `herdr-app check` pass; reinstall.
- [ ] **Step 2: By hand, with Aaron's go-ahead for the clipboard and focus:** click `FILES`, `SHOTS`, each again; ⇧⌘E, ⇧⌘S, ⇧⌘G; drag a thumbnail onto a pane; click a thumbnail; ⇧⌘V once and twice. Then the same drag and click on a terminal on another machine.

### Task 5: docs and the privacy pass

**Files:**
- Modify: `README.md` (Signal's row, the keys table), `signal/RECIPE.md` (what you see, how it's built, done-when), `plans/signal-shots-2026-12-12.md` (status; the thumbnail finding)

- [ ] **Step 1:** Write the docs. `preview.png` is not re-shot this round: a Shots panel in it would need a staged folder of demo screenshots.
- [ ] **Step 2: Privacy pass.** `git status --short` lists only the files this plan names. `git diff` plus the new files contain no home path, username, real screenshot name or space name (`grep -rnE "/Users/|Screenshot 20"` over them is empty). No image is added.
- [ ] **Step 3:** `npm test` passes.
