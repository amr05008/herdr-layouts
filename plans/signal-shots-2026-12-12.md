# Signal: Files and Shots toggles, and a screenshots panel — design

Date: 2026-12-12 · Status: approved by Aaron and built 2026-12-12 (click, drag and ⇧⌘V confirmed by Aaron on this machine; a terminal on another machine not yet tried) · Herdr app as installed 2026-12-12 · Builds on `plans/signal-layout-2026-11-20.md`

## Decisions and toggles

Decided by Aaron (2026-12-12):

- **A screenshots panel, reached from a visible toggle.** Chosen over a popup picker and over a shelf of thumbnails in the sidebar.
- **Toggles go in the upper right,** at the right end of the tab bar. Chosen over the status bar, the lower right (the "need you" block lives there) and the lower left (far from the panel).
- **Two toggles to start: Files and Shots.** Changes gets no toggle.

Claude's calls (flippable):

| Toggle | Default | Alternative |
|---|---|---|
| Which layout | Signal only | Index too |
| Key for Shots | ⇧⌘S, bound while Signal shows | Another key, or none |
| Key to paste the newest screenshot | ⇧⌘V, bound while Signal shows; press again for the one before | No key; panel only |
| Changes | ⇧⌘G keeps working, with no toggle | Remove the key and the panel |
| The `HERDR-LAYOUTS · THIS COMPUTER` label | Stays, left of the toggles | Drop it; the sidebar and status bar already say it |
| Toggle labels | Words only (`FILES`, `SHOTS`); keys go in the README | Show the key beside each word |
| Which folder | The one macOS saves screenshots to (`defaults read com.apple.screencapture location`), else `~/Desktop` | A setting in the layout's props |
| What's listed | Images only (png, jpg, jpeg, heic), newest first, the latest 24 | Screen recordings too; a longer list |
| Click on a thumbnail | Pastes it into the focused terminal | Opens it in Preview |
| Clipboard | Click and ⇧⌘V leave the screenshot on your clipboard (see How it works) | Save and restore the old clipboard |

## Intent

Aaron pulls screenshots from his screenshots folder into agents many times a day. Today that means leaving Herdr for Finder, finding the file and dragging it across.

Looking into it turned up a second problem. Signal's Files panel has been there all along, on ⇧⌘E, but nothing on screen says so, and Aaron didn't know it existed. He'd use it if he could see it.

So this adds a visible way into the right-hand panel, and puts screenshots in it.

## Goals

- Files and Shots can each be opened by looking and clicking, with no key to remember.
- A screenshot gets into an agent's prompt without leaving Herdr, by drag or by click.
- The screenshot just taken gets in with one key and no panel.
- It works for agents on another machine: the file is copied there, as an OS file drop is.

Not goals: Index, a Changes toggle, browsing other folders, renaming or deleting screenshots, screen recordings.

What would make it a failure even if it works: the toggles compete with the amber "need you" block for attention, or the panel makes the window slow because it loads 300 full-size images.

## What you see

Closed, then open on Shots:

```
 01 Screenshots folder access  WORKING   +        HERDR-LAYOUTS · THIS COMPUTER   FILES   SHOTS
─────────────────────────────────────────────────────────────────────────────────────────────────
 terminal

 01 Screenshots folder access  WORKING   +        HERDR-LAYOUTS · THIS COMPUTER   FILES  [SHOTS]
──────────────────────────────────────────────────────────────┬──────────────────────────────────
 terminal                                                     │ ┌──────────────┐ ┌──────────────┐
                                                              │ │  thumbnail   │ │  thumbnail   │
                                                              │ └──────────────┘ └──────────────┘
                                                              │  just now          4m ago
```

- **Toggles.** Two small words in the tab bar's bold 11 px type, muted when closed. The open one is filled in the neutral block color, never amber or teal, which keep their one job each. Clicking the open one closes the panel; clicking the other switches to it.
- **Shots panel.** Two columns of thumbnails, newest first, each with its age ("just now", "4m ago", "yesterday"). It updates as screenshots are taken. With none, it says "No screenshots in <folder>".
- **Drag** a thumbnail onto any pane and its path lands in that prompt. **Click** one and it goes to the focused terminal.
- **⇧⌘V** pastes the newest into the focused terminal without opening anything. Pressed again within a few seconds, it pastes the one before.

## How it works

Everything is in the `signal` mod. Herdr's docs back each piece, but none of it is built or tried yet.

- **Toggles:** `tabs.js` draws them after the label. They call the panel toggle that `bar.js` already has for the keys (export it). `layout()` says which panel is open, so the filled state needs no state of its own.
- **Panel:** a third child, `shots`, in the layout's `panel-body` stack, drawn by the `signal` mod with `props: { role: "shots" }`, in a new `shots.js`.
- **`roleOf` needs the new role.** It lives in `model.js`, which a test keeps identical to Index's copy, so the one-line change goes in both.
- **Listing:** Herdr has no folder-listing call, so `exec` lists the folder with modified times. `watchFolder` on that one folder triggers a reload.
- **Thumbnails:** `image()` only draws files inside Herdr's home (tried 2026-12-12), so each listed screenshot gets a 480 px copy from `sips` under `data/signal-shots/` there. Nothing is written to the repo.
- **Drag:** `.drag_paths([path])` on each thumbnail. Herdr handles the rest, including copying to a remote machine.
- **Click and ⇧⌘V:** put the file on the clipboard (`exec` of `osascript`), then run `terminal.paste`, which Herdr documents as pasting a copied file "as if dropped". `hc send` isn't an option: it presses Enter after the text.
- **Keys:** `signal.shots` and `signal.paste-shot` join `signal/keys.json`. Neither ⇧⌘S nor ⇧⌘V is taken in Aaron's `keys.json` today.

## Check these first

Three things the docs didn't settle. The first two were tried on 2026-12-12: `image()` does not take an outside path, and small copies draw fine. The third is still open.

1. **Does `image()` take an absolute path outside the mod's folder?** The feedback form's API suggests yes. If no, copy thumbnails into the mod's data folder.
2. **Is drawing 24 full-size screenshots fast enough?** If the panel stutters, make small copies with `sips` into a cache folder and show those.
3. **Does `osascript` then `terminal.paste` land the path reliably,** in a local and a remote terminal? If the timing is flaky, click falls back to copying the file and saying "copied, ⌘V to paste".

## Left to the builder

- Thumbnail size, spacing and the hover state, in Signal's existing style.
- How long "pressed again" lasts for ⇧⌘V.
- Tests for the parts with no UI (which files are listed, their order, the age labels), in the repo's Node test style; the new keys in `tests/install.test.sh`.
- `signal/RECIPE.md`, the README's keys table and the layout's `preview.png`.
