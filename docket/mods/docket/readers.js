// The end of a finished agent's last message. Pure: Node tests it against
// real screens. Antigravity reports its last message in its status; Claude
// Code and Pi report only "done", so theirs is cut out of the screen. A
// reader that isn't sure returns null and the card offers Open only.

const RULE = /^[\s─━═-]{8,}$/;
export const LONG = 220; // characters a card shows before "Show all"

const lines = (screen) => (screen ?? "").split("\n").map((l) => l.replace(/\s+$/, ""));

// Terminal lines back into paragraphs: a blank line splits, wrapped lines join.
function paragraphs(ls) {
  const out = [];
  let cur = [];
  for (const l of ls) {
    if (l.trim()) cur.push(l.trim());
    else if (cur.length) { out.push(cur.join(" ")); cur = []; }
  }
  if (cur.length) out.push(cur.join(" "));
  return out;
}

// Claude Code: the last "⏺" block, unless it is a tool call (its next line
// starts "⎿"). It ends at the "✻ Worked for 3s" line, a rule or the prompt.
function claudeCode(ls) {
  for (let i = ls.length - 1; i >= 0; i--) {
    if (!/^\s?⏺\s/.test(ls[i])) continue;
    const body = [ls[i].replace(/^\s?⏺\s/, "")];
    for (let j = i + 1; j < ls.length; j++) {
      const l = ls[j];
      // "✻ Worked for 3s": the glyph varies but is never a letter, so prose
      // like "I waited for 2s" doesn't end the message.
      if (RULE.test(l) || /^\s?[❯⏺]/.test(l) || /^\s?[^\x00-\x7F]\s\S+ for \d/.test(l)) break;
      body.push(l);
    }
    if (body.slice(1).find((l) => l.trim())?.trim().startsWith("⎿")) return null;
    return { paras: paragraphs(body) };
  }
  return null;
}

// Pi: the text above the input box (the last pair of rules). Pi leaves one
// blank line between paragraphs and two between turns, so the message runs
// back to the first double blank, a rule, or the last tool's "Took 0.1s"
// line. On a tall screen it sits far above the box. Capped at 14 lines; a
// message that runs past the cap is marked `cut`, so the card says so.
const PI_LINES = 14;
function pi(ls) {
  const rules = ls.map((l, i) => (RULE.test(l) && l.trim() ? i : -1)).filter((i) => i >= 0);
  if (rules.length < 2) return null;
  let i = rules[rules.length - 2] - 1;
  while (i >= 0 && !ls[i].trim()) i--;
  const body = [];
  const ends = (j) => {
    const l = ls[j];
    return l === undefined || (RULE.test(l) && l.trim()) || /^\s?(Took \d|\$ |\.\.\. \()/.test(l) || (!l.trim() && !(ls[j - 1] ?? "").trim());
  };
  let kept = 0;
  for (; i >= 0 && kept < PI_LINES && !ends(i); i--) {
    if (ls[i].trim()) kept++;
    body.unshift(ls[i]);
  }
  const out = paragraphs(body);
  return out.length ? { paras: out, cut: i >= 0 && !ends(i) } : null;
}

const READERS = { "claude-code": claudeCode, pi };

// { text, long, partial } or null. `msg` is the status's own message, when
// it has one. `partial` means the card doesn't have the whole message: Herdr
// cut the status short, or a reader hit its cap. `after` is the reply Docket
// just sent a Pi agent: Pi marks nothing between turns but blank lines, so
// its reader starts below that reply if it is still in view.
export function lastMessage(app, msg, screen, after) {
  const said = (msg ?? "").trim();
  const read = said ? { paras: [said], cut: said.endsWith("…") } : READERS[app]?.(lines(screen)) ?? null;
  if (!read?.paras.length) return null;
  let paras = read.paras;
  if (!said && app === "pi" && after) {
    const i = paras.lastIndexOf(after.trim());
    if (i !== -1) paras = paras.slice(i + 1);
    if (!paras.length) return null;
  }
  const text = paras.join("\n");
  const partial = Boolean(read.cut);
  return { text, long: partial || text.length > LONG || paras.length > 4, partial };
}

// What a card shows of a long message before it's expanded: its end, where
// the question usually is.
export function clip(text) {
  if (text.length <= LONG) return text;
  const cut = text.slice(-LONG);
  const at = cut.search(/\s/);
  return `…${(at >= 0 && at < 40 ? cut.slice(at) : cut).trimStart()}`;
}
