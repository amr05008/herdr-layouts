// What a waiting agent is asking, read off its screen. Pure: no Herdr in it,
// so Node tests it (tests/docket.test.js) against real prompt screens.
//
// Agents draw a choice prompt as a block of lines with a cursor on one of
// them and a line of key hints underneath. The block is all this file trusts:
// if it can't find one whole, it returns null and the card offers Open only.

const RULE = /^[\s─━═╌┄-]{8,}$/;
const DASHED = /^\s*[╌┄]{8,}\s*$/;
const CURSOR = /^(\s*)[❯>›▶]\s+(?=\S)/;
// The key hints under a real prompt. Ordinary output doesn't say these.
const HINT = /enter to confirm|esc to cancel|↑\/↓\s*navigate/i;
// A choice that grants more than this one answer: a standing permission or a
// change of mode. "Yes, and …" is always one of these, whatever follows.
const ALWAYS = /\balways\b|don['’]?t ask again|\bpersist|\bremember\b|\bpermanently\b|\ballow all\b|\bfor all\b|\b(for|during) (this|the) (session|conversation)\b|\bevery time\b|\bfrom now on\b|\bauto mode\b|\bswitch to\b|^yes,?\s+and\b/i;
const YES = /^(yes|allow|approve|accept|trust)\b/i;
const NO = /^(no|deny|reject|cancel|decline)\b/i;
// An unnumbered menu has nothing to count its lines by, so every line must
// plainly be a choice: it starts "Yes" or "No" and isn't a question or a
// heading. A wrapped choice or a question drawn in the same column fails this.
const PLAIN = /^(yes|no)\b/i;
const HINT_WITHIN = 2; // raw lines under the last choice in which the key hints must start
const TAIL = 3; // non-blank lines allowed under the choices: the prompt is at the bottom

const lines = (screen) => (screen ?? "").split("\n").map((l) => l.replace(/\s+$/, ""));

const blank = (l) => l === undefined || !l.trim();

// A numbered menu ("> 1. Yes" / "  2. No"). A narrow terminal wraps a long
// choice onto the next line, so up to two lines that aren't choices may
// follow each one; the numbers, which must count up from 1 with none
// missing, are what keeps that safe.
function numberedAt(ls, at, col) {
  const number = (i) => {
    const l = ls[i];
    if (l === undefined || l.length <= col) return null;
    const lead = i === at ? l.slice(0, col).replace(/[❯>›▶]/, " ") : l.slice(0, col);
    const m = /^(\d+)[.)]\s+(.*)$/.exec(l.slice(col));
    return m && /^\s*$/.test(lead) ? { n: Number(m[1]), label: m[2].trim() } : null;
  };
  const here = number(at);
  if (!here || here.n < 1) return null;
  const wrapped = (i) => !blank(ls[i]) && !RULE.test(ls[i]) && !HINT.test(ls[i]) && !number(i);
  const labels = [here.label];
  let first = at, last = at, n = here.n;
  for (let i = at + 1, extra = 0; ; i++) {
    const c = number(i);
    if (c?.n === n + 1) { labels.push(c.label); n++; extra = 0; last = i; }
    else if (c) return null; // a number out of turn: a line is missing
    else if (wrapped(i) && extra < 2) { labels[labels.length - 1] += ` ${ls[i].trim()}`; extra++; last = i; }
    else break;
  }
  for (let want = here.n - 1, i = at - 1; want >= 1; want--) {
    const tail = [];
    while (tail.length < 2 && wrapped(i)) tail.unshift(ls[i--].trim());
    const c = number(i);
    if (c?.n !== want) return null;
    labels.unshift([c.label, ...tail].join(" "));
    first = i--;
  }
  return labels.length < 2 ? null : { first, last, labels, cursor: here.n - 1 };
}

// The choice block at `at` (a cursor line): its first line, its labels and
// which one the cursor is on. Every choice starts in the same column.
function blockAt(ls, at) {
  const col = CURSOR.exec(ls[at])[0].length;
  if (/^\d+[.)]\s/.test(ls[at].slice(col))) return numberedAt(ls, at, col);
  const isChoice = (i) => {
    const l = ls[i];
    if (l === undefined || l.length <= col || RULE.test(l) || /\s/.test(l[col])) return false;
    return /^\s*$/.test(l.slice(0, col));
  };
  let first = at, last = at;
  while (isChoice(first - 1)) first--;
  while (isChoice(last + 1)) last++;
  if (last === first) return null;
  const labels = [];
  for (let i = first; i <= last; i++) labels.push(ls[i].slice(col).trim());
  if (!labels.every((l) => PLAIN.test(l) && !/[?:]$/.test(l))) return null;
  return { first, last, labels, cursor: at - first };
}

// { choices: [label], cursor: index, context: [line] } for the prompt on
// screen, or null. The bottom-most block with key hints under it wins.
export function parsePrompt(screen) {
  const ls = lines(screen);
  for (let i = ls.length - 1; i >= 0; i--) {
    if (!CURSOR.test(ls[i])) continue;
    const b = blockAt(ls, i);
    if (!b) continue;
    // The key hints are the first thing under the choices, at most a blank
    // line away, and the whole prompt is the last thing on screen. An echoed
    // message that merely looks like choices, further up, has neither.
    const under = ls.slice(b.last + 1, b.last + 1 + HINT_WITHIN).find((l) => l.trim());
    if (!under || RULE.test(under) || !HINT.test(under)) continue;
    if (ls.slice(b.last + 1).filter((l) => l.trim()).length > TAIL) continue;
    // The lines above the choices, back to a solid rule: what is being asked
    // about. A dashed rule (Claude Code boxes the command in them) is skipped.
    const context = [];
    for (let j = b.first - 1; j >= 0 && context.length < 5 && b.first - j <= 12; j--) {
      if (DASHED.test(ls[j])) continue;
      if (RULE.test(ls[j])) break;
      if (ls[j].trim()) context.unshift(ls[j].trim());
    }
    return { choices: b.labels, cursor: b.cursor, context };
  }
  return null;
}

// Which choices a card may offer: one plain yes and one plain no. A choice
// that grants a standing permission is never offered; it is counted in `more`
// and stays in the terminal.
export function offer(prompt) {
  if (!prompt) return null;
  const pick = (re) => {
    const index = prompt.choices.findIndex((c) => re.test(c) && !ALWAYS.test(c));
    return index === -1 ? null : { index, label: prompt.choices[index] };
  };
  const yes = pick(YES), no = pick(NO);
  if (!yes && !no) return null;
  return { yes, no, more: prompt.choices.length - (yes ? 1 : 0) - (no ? 1 : 0) };
}

const sentence = (s) => s.replace(/^./, (c) => c.toUpperCase());

// The card for an agent that asks: { title, context, yes, no, more } or null
// when the screen has no prompt the layout can answer. `msg` is what Herdr's
// status says is being asked; the screen has the rest.
export function askCard(msg, screen) {
  const prompt = parsePrompt(screen);
  const offered = offer(prompt);
  if (!offered) return null;
  const said = (msg ?? "").trim();
  const title = said ? sentence(said) : prompt.context[prompt.context.length - 1] ?? "Waiting on a choice";
  // The screen often repeats the title ("Trust this folder?"): say it once.
  const plain = (l) => l.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const context = prompt.context.filter((l) => plain(l) !== plain(title));
  // `prompt` is kept whole: an answer goes out only if the screen still shows
  // exactly this prompt (answer.js).
  return { title, context, prompt, ...offered };
}
