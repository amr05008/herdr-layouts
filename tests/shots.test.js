import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, mkdirSync, symlinkSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { LIMIT, REPEAT_MS, MAX_TRIES, folderFrom, listArgs, parseListing, touches, shouldTry, ageLabel, thumbName, nextPaste } from "../signal/mods/signal/shots-model.js";

const S = 1000, M = 60 * S, H = 60 * M, D = 24 * H;

test("the folder is macOS's screenshot location, else the Desktop", () => {
  assert.equal(folderFrom("~/Pictures/Shots\n", 0, "/home/me"), "/home/me/Pictures/Shots");
  assert.equal(folderFrom("/Volumes/x/", 0, "/home/me"), "/Volumes/x");
  assert.equal(folderFrom("", 1, "/home/me"), "/home/me/Desktop");
  assert.equal(folderFrom("\n", 0, "/home/me"), "/home/me/Desktop");
});

test("the listing keeps images only, newest first, names intact", () => {
  const odd = "/s/Shot 2026-01-01 at 8.55.33 AM.png";
  const out = `100\t/s/a.png\n300\t${odd}\n200\t/s/b.MOV\n250\t/s/c.JPG\nnonsense\n`;
  assert.deepEqual(parseListing(out), [
    { path: odd, mtime: 300 },
    { path: "/s/c.JPG", mtime: 250 },
    { path: "/s/a.png", mtime: 100 },
  ]);
});

test("a name with a tab or a quote survives", () => {
  assert.deepEqual(parseListing("5\t/s/it's\ta.heic\n"), [{ path: "/s/it's\ta.heic", mtime: 5 }]);
});

test("an empty listing is no screenshots; a long one stops at the limit", () => {
  assert.deepEqual(parseListing(""), []);
  const many = Array.from({ length: 30 }, (_, i) => `${i + 1}\t/s/${i + 1}.png`).join("\n");
  const got = parseListing(many);
  assert.equal(LIMIT, 24);
  assert.equal(got.length, 24);
  assert.equal(got[0].mtime, 30);
  assert.equal(got[23].mtime, 7);
});

test("ties in time fall back to the path, so the order is stable", () => {
  assert.deepEqual(parseListing("9\t/s/b.png\n9\t/s/a.png\n").map((s) => s.path), ["/s/a.png", "/s/b.png"]);
});

test("ages read the way you'd say them", () => {
  assert.equal(ageLabel(5 * S), "just now");
  assert.equal(ageLabel(-5 * S), "just now");
  assert.equal(ageLabel(4 * M), "4m ago");
  assert.equal(ageLabel(3 * H), "3h ago");
  assert.equal(ageLabel(30 * H), "yesterday");
  assert.equal(ageLabel(5 * D), "5d ago");
});

test("a thumbnail's name is safe, and changes with the file or its time", () => {
  const a = thumbName("/s/a b'c.png", 100);
  assert.match(a, /^t100-[0-9a-f]{8}\.png$/);
  assert.notEqual(a, thumbName("/s/a b'c.png", 101));
  assert.notEqual(a, thumbName("/s/other.png", 100));
});

test("pressing paste again soon steps back one screenshot", () => {
  assert.equal(REPEAT_MS, 4000);
  const first = nextPaste(null, 3, 1000);
  assert.deepEqual(first, { at: 1000, index: 0 });
  assert.deepEqual(nextPaste(first, 3, 2000), { at: 2000, index: 1 });
  assert.deepEqual(nextPaste({ at: 1000, index: 2 }, 3, 2000), { at: 2000, index: 2 });
  assert.deepEqual(nextPaste({ at: 1000, index: 1 }, 3, 9000), { at: 9000, index: 0 });
  assert.equal(nextPaste(null, 0, 1), null);
});

test("hidden files aren't screenshots (macOS's half-written .Screenshot, AppleDouble ._x)", () => {
  assert.deepEqual(parseListing("9\t/s/.Screenshot 1.png\n8\t/s/._a.png\n7\t/s/a.png\n").map((s) => s.path), ["/s/a.png"]);
});

test("only a change to the folder itself or a file directly in it means reload", () => {
  assert.equal(touches(["/s/a.png"], "/s"), true);
  assert.equal(touches(["/s"], "/s"), true);
  assert.equal(touches(["/s/repo/node_modules/x.js", "/s/repo/.git/index"], "/s"), false);
  assert.equal(touches(["/other/a.png", "/s2/a.png"], "/s"), false);
  assert.equal(touches([], "/s"), false);
});

test("a screenshot that won't convert is tried a couple of times, then left alone", () => {
  assert.equal(MAX_TRIES, 2);
  assert.equal(shouldTry(undefined), true);
  assert.equal(shouldTry(1), true);
  assert.equal(shouldTry(2), false);
});

// The real `find`, on macOS only (stat -f is BSD's): a folder that is a
// link is followed, and only the files directly in it are listed.
test("the listing follows a linked folder and stays one level deep", { skip: process.platform !== "darwin" }, () => {
  const root = mkdtempSync(join(tmpdir(), "shots-"));
  try {
    mkdirSync(join(root, "real/sub"), { recursive: true });
    writeFileSync(join(root, "real/a.png"), "x");
    writeFileSync(join(root, "real/.hidden.png"), "x");
    writeFileSync(join(root, "real/sub/deep.png"), "x");
    symlinkSync(join(root, "real"), join(root, "link"));
    const out = execFileSync("/usr/bin/find", listArgs(join(root, "link")), { encoding: "utf8" });
    assert.deepEqual(parseListing(out).map((s) => s.path), [join(root, "link/a.png")]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
