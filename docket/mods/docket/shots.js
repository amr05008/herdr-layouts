// The Shots panel: the latest screenshots, newest first. Drag one onto a
// terminal, or click it to paste it into the focused one. shots-model.js
// holds the rules; this file asks macOS and draws.
//
// image() only draws files inside Herdr's own folder, so each screenshot
// gets a small copy under data/docket-shots/ there. Nothing is written
// anywhere else. Names go to programs as arguments, never through a shell.

import { div, image } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { exec, run, home, appHome, checking, watchFolder, theme, window } from "herdr";
import { folderFrom, listArgs, parseListing, touches, shouldTry, ageLabel, thumbName } from "./shots-model.js";

const THUMBS = "data/docket-shots";
const OURS = /^t\d+-[0-9a-f]{8}\.png$/;
const mac = () => window()?.platform === "macos";

// exec rejects when the program can't start; here that's just a failure.
// Short timeouts: these are quick local tools, and a hung one mustn't hold
// the panel (or a key) for exec's default half minute.
async function sh(command, args, timeout = 5000) {
  try {
    return await exec(command, args, { timeout });
  } catch (e) {
    return { code: 1, stdout: "", stderr: String(e) };
  }
}

// Where macOS saves screenshots (the Desktop unless you changed it).
export async function shotsFolder() {
  const d = await sh("/usr/bin/defaults", ["read", "com.apple.screencapture", "location"]);
  return folderFrom(d.stdout, d.code, home());
}

// `complete` is false when find exited non-zero. It does so when a single
// file vanished mid-listing (a screenshot being renamed into place), having
// still printed the rest, so the list is used either way.
export async function listShots(folder) {
  const dir = folder ?? (await shotsFolder());
  const l = await sh("/usr/bin/find", listArgs(dir));
  return { folder: dir, shots: parseListing(l.stdout), complete: l.code === 0 };
}

// Into the focused terminal, as if dropped: Herdr pastes a copied file that
// way, and copies it across first when the terminal is on another machine.
// The screenshot stays on the clipboard afterwards.
export async function pasteShot(path) {
  const set = await sh("/usr/bin/osascript", ["-e", "on run argv", "-e", "set the clipboard to (POSIX file (item 1 of argv))", "-e", "end run", path]);
  if (set.code !== 0) {
    console.log(`docket shots: couldn't copy the screenshot: ${set.stderr}`);
    return false;
  }
  run("terminal.paste");
  return true;
}

// List the folder, show what already has a small copy, then make the rest
// one at a time. Only init's loop calls this, so loads never overlap.
async function load(view, folder, cx) {
  const { shots, complete } = await listShots(folder);
  view.folder = folder;
  view.shots = shots;
  view.loaded = true;
  cx.notify();
  const dir = `${appHome()}/${THUMBS}`;
  await sh("/bin/mkdir", ["-p", dir]);
  const have = (await sh("/bin/ls", [dir])).stdout.split("\n").filter(Boolean);
  const want = new Set(shots.map((s) => thumbName(s.path, s.mtime)));
  view.ready = new Set(have.filter((n) => want.has(n)));
  cx.notify();
  for (const s of shots) {
    const name = thumbName(s.path, s.mtime);
    if (view.ready.has(name) || !shouldTry(view.failed.get(name))) continue;
    // Made under another name and moved into place, so a copy that exists
    // is always a whole one.
    const part = `${dir}/part-${name}`;
    const made = await sh("/usr/bin/sips", ["-s", "format", "png", "-Z", "480", s.path, "--out", part], 20_000);
    const moved = made.code === 0 && (await sh("/bin/mv", ["-f", part, `${dir}/${name}`])).code === 0;
    if (moved) view.ready.add(name);
    else view.failed.set(name, (view.failed.get(name) ?? 0) + 1);
    cx.notify();
  }
  for (const name of [...view.failed.keys()]) if (!want.has(name)) view.failed.delete(name);
  // Copies of screenshots no longer listed go, and any left half-made. Not
  // after a listing that failed part-way: its gaps aren't deletions.
  const stale = have.filter((n) => n.startsWith("part-") || (complete && OURS.test(n) && !want.has(n)));
  if (stale.length) await sh("/bin/rm", ["-f", ...stale.map((n) => `${dir}/${n}`)]);
}

export function init(view, _props, cx) {
  view.shots = [];
  view.ready = new Set();
  view.failed = new Map();
  view.folder = null;
  view.loaded = false;
  view.watch = null;
  view.poked = false;
  // `herdr-app check` runs init for real: start nothing there.
  if (checking() || !mac()) return;
  cx.spawn(async (cx) => {
    let dirty = true;
    for (;;) {
      // Asked each time round: the location can be changed in macOS.
      const folder = await shotsFolder();
      // Watch before loading, so a screenshot taken meanwhile isn't missed.
      view.watch = null;
      try {
        view.watch = watchFolder(folder);
      } catch (e) {
        console.log(`docket shots: can't watch ${folder}: ${e}`);
      }
      if (dirty || folder !== view.folder) await load(view, folder, cx);
      let batch = [];
      try {
        batch = view.watch ? await view.watch : [];
      } catch (e) {
        console.log(`docket shots: watch ended: ${e}`);
      }
      const poked = view.poked;
      view.poked = false;
      // The watch is recursive, so on the Desktop most batches are about
      // something else: those just start a new watch.
      dirty = poked || touches(batch, folder);
      // One screenshot is several events; let them land. With no watch at
      // all (an empty batch nobody asked for), wait rather than spin.
      await cx.sleep(dirty ? 400 : batch.length ? 50 : 15_000);
    }
  });
  // Once a minute, end the watch so the loop goes round: ages go stale, a
  // screenshot caught half-written needs another try, and the location may
  // have changed.
  cx.timer.every(60_000, (cx) => {
    view.poked = true;
    view.watch?.cancel();
    cx.notify();
  });
}

const tilde = (path) => {
  const h = home();
  return path === h ? "~" : path.startsWith(`${h}/`) ? `~${path.slice(h.length)}` : path;
};

export function render(view) {
  const t = theme();
  const now = Date.now();
  const note = (text) => div().p(14).text_size(12).text_color(t.dim).child(text);
  const cell = (s) => {
    const name = thumbName(s.path, s.mtime);
    return v_flex().id(`shot-${name}`).flex_1().min_w(0).gap(5).cursor_pointer()
      .drag_paths([s.path])
      .on_click(() => { pasteShot(s.path); })
      .child(h_flex().w_full().h(104).items_center().justify_center().rounded(6).overflow_hidden()
        .bg(t.raised).border(1).border_color(t.border).hover((st) => st.border_color(t.foreground))
        .when(view.ready.has(name), (el) => el.child(image(`${THUMBS}/${name}`).w_full().h(104))))
      .child(div().text_size(11).text_color(t.dim).child(ageLabel(now - s.mtime * 1000)));
  };
  const rows = [];
  for (let i = 0; i < view.shots.length; i += 2) {
    const pair = view.shots.slice(i, i + 2);
    rows.push(h_flex().w_full().gap(10).items_start()
      .children(pair.map(cell))
      .when(pair.length === 1, (el) => el.child(div().flex_1().min_w(0))));
  }
  return v_flex().size_full().bg(t.chrome)
    .child(h_flex().h(34).flex_none().px(14).gap(10).items_center().border_b(1).border_color(t.border).text_size(11).font_bold()
      .child(div().flex_none().text_color(t.muted).child("SCREENSHOTS"))
      .child(div().flex_1().min_w(0).truncate().text_color(t.dim).child(view.folder ? tilde(view.folder) : "")))
    .when(!mac(), (el) => el.child(note("Screenshots need macOS for now.")))
    .when(mac() && view.loaded && view.shots.length === 0, (el) => el.child(note(`No screenshots in ${tilde(view.folder)}`)))
    .when(view.shots.length > 0, (el) => el.child(
      v_flex().id("docket-shots").flex_1().min_h(0).overflow_y_scrollbar().p(12).gap(12).children(rows)));
}
