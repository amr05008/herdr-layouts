// The Shots panel's rules, with nothing of Herdr in them so Node can test
// them: which folder, which files, in what order, how old, and what each
// small copy is called.

export const LIMIT = 24;
export const REPEAT_MS = 4000;
export const MAX_TRIES = 2;
const IMAGE = /\.(png|jpe?g|heic)$/i;

// What `defaults read com.apple.screencapture location` printed, as a
// folder. Unset (it exits non-zero) means macOS's own default, the Desktop.
export function folderFrom(stdout, code, home) {
  const raw = code === 0 ? String(stdout ?? "").trim() : "";
  if (!raw) return `${home}/Desktop`;
  const full = raw === "~" ? home : raw.startsWith("~/") ? home + raw.slice(1) : raw;
  return full.length > 1 ? full.replace(/\/+$/, "") : full;
}

// Arguments for /usr/bin/find: every file directly in the folder, as
// "<seconds>\t<path>". -H follows the folder itself when it is a link.
export const listArgs = (folder) =>
  ["-H", folder, "-maxdepth", "1", "-type", "f", "-exec", "/usr/bin/stat", "-f", "%m%t%N", "{}", "+"];

// Lines of "<seconds>\t<absolute path>". Images only, no hidden files
// (macOS writes a screenshot as ".Screenshot…" first), newest first, the
// latest LIMIT. A name may hold a tab; it can't hold the first one.
export function parseListing(stdout) {
  return String(stdout ?? "").split("\n")
    .map((line) => {
      const tab = line.indexOf("\t");
      const mtime = tab > 0 ? Number(line.slice(0, tab)) : NaN;
      const path = line.slice(tab + 1);
      const hidden = path.slice(path.lastIndexOf("/") + 1).startsWith(".");
      return Number.isFinite(mtime) && path.startsWith("/") && !hidden && IMAGE.test(path) ? { path, mtime } : null;
    })
    .filter(Boolean)
    .sort((a, b) => b.mtime - a.mtime || (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
    .slice(0, LIMIT);
}

// Whether a batch of changed paths from a recursive watch concerns the
// list: the folder itself, or something directly in it. The Desktop is the
// default folder, and whatever else lives there must not cause reloads.
export function touches(batch, folder) {
  return batch.some((p) => p === folder || p.slice(0, p.lastIndexOf("/")) === folder);
}

// Whether to try making a small copy again, given how often it has failed.
export const shouldTry = (failures) => (failures ?? 0) < MAX_TRIES;

export function ageLabel(ms) {
  const m = Math.floor(ms / 60_000), h = Math.floor(m / 60), d = Math.floor(h / 24);
  if (m < 1) return "just now";
  if (h < 1) return `${m}m ago`;
  if (d < 1) return `${h}h ago`;
  return d < 2 ? "yesterday" : `${d}d ago`;
}

// The small copy's file name: the time it was taken and a hash of where it
// lives, so a retaken screenshot gets a new copy and no name needs quoting.
export function thumbName(path, mtime) {
  let h = 0x811c9dc5;
  for (let i = 0; i < path.length; i++) h = Math.imul(h ^ path.charCodeAt(i), 0x01000193);
  return `t${Math.trunc(mtime)}-${(h >>> 0).toString(16).padStart(8, "0")}.png`;
}

// Which screenshot a press of the paste key means: the newest, or, pressed
// again within REPEAT_MS, the one before the last it pasted.
export function nextPaste(memory, count, now) {
  if (count < 1) return null;
  const again = memory && now - memory.at <= REPEAT_MS;
  return { at: now, index: again ? Math.min(memory.index + 1, count - 1) : 0 };
}
