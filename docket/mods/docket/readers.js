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
      if (RULE.test(l) || /^\s?[❯⏺]/.test(l) || /^\s?\S\s\S+ for \d/.test(l)) break;
      body.push(l);
    }
    if (body.slice(1).find((l) => l.trim())?.trim().startsWith("⎿")) return null;
    return paragraphs(body);
  }
  return null;
}

// Pi: the text above the input box (the last pair of rules). Pi leaves one
// blank line between paragraphs and two between turns, so the message runs
// back to the first double blank, a rule, or the last tool's "Took 0.1s"
// line. On a tall screen it sits far above the box. Capped at 14 lines.
const PI_LINES = 14;
function pi(ls) {
  const rules = ls.map((l, i) => (RULE.test(l) && l.trim() ? i : -1)).filter((i) => i >= 0);
  if (rules.length < 2) return null;
  let i = rules[rules.length - 2] - 1;
  while (i >= 0 && !ls[i].trim()) i--;
  const body = [];
  for (let kept = 0; i >= 0 && kept < PI_LINES; i--) {
    const l = ls[i];
    if (RULE.test(l) && l.trim()) break;
    if (/^\s?(Took \d|\$ |\.\.\. \()/.test(l)) break;
    if (!l.trim() && !(ls[i - 1] ?? "").trim()) break;
    if (l.trim()) kept++;
    body.unshift(l);
  }
  const out = paragraphs(body);
  return out.length ? out : null;
}

const READERS = { "claude-code": claudeCode, pi };

// { text, long, partial } or null. `msg` is the status's own message, when
// it has one. `after` is the reply Docket last sent this agent: a screen
// reader starts below it, so the card doesn't repeat the exchange before.
export function lastMessage(app, msg, screen, after) {
  const said = (msg ?? "").trim();
  let paras = said ? [said] : READERS[app]?.(lines(screen)) ?? null;
  if (!said && paras && after) {
    const i = paras.lastIndexOf(after.trim());
    if (i !== -1) paras = paras.slice(i + 1);
  }
  if (!paras?.length) return null;
  const text = paras.join("\n");
  // Herdr cuts a long status message short; the rest is only in the terminal.
  const partial = Boolean(said) && said.endsWith("…");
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
