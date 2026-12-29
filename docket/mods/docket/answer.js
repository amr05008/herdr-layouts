// The keys that pick one choice of a prompt. Pure: Node tests it.
//
// Never a number and never a bare Enter: the same prompt has opposite
// defaults in different agents (Claude Code's trust prompt starts on "No,
// exit", Antigravity's on "Yes"). The cursor is moved to the wanted line,
// then Enter.

const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

// `now` is parsePrompt()'s result as read just now; `shown` is the prompt the
// card was drawn from; `want` is the choice clicked ({ index, label }). Null
// when anything is off. The whole prompt must match, choices and the lines
// above them: two different commands offer the same "Yes, run command".
export function keysFor(now, shown, want) {
  if (!now || !shown || !want) return null;
  const { choices, cursor } = now;
  if (!Number.isInteger(cursor) || cursor < 0 || cursor >= choices.length) return null;
  if (!same(choices, shown.choices) || !same(now.context, shown.context)) return null;
  if (choices[want.index] !== want.label) return null;
  const by = want.index - cursor;
  return [...Array(Math.abs(by)).fill(by > 0 ? "down" : "up"), "enter"];
}

// Whether a typed reply may go to an agent in this state. A finished agent is
// "done" or "idle"; one that is working or stuck at a prompt must not get
// text typed into it.
export function mayReply(status) {
  return status === "done" || status === "idle";
}
