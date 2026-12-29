// The keys that pick one choice of a prompt. Pure: Node tests it.
//
// Never a number and never a bare Enter: the same prompt has opposite
// defaults in different agents (Claude Code's trust prompt starts on "No,
// exit", Antigravity's on "Yes"). The cursor is moved to the wanted line,
// then Enter.

// `prompt` is parsePrompt()'s result as read just now; `want` is the choice
// the card showed ({ index, label }). Null when anything is off: the screen
// changed since the card was drawn, or the cursor can't be placed.
export function keysFor(prompt, want) {
  if (!prompt || !want) return null;
  const { choices, cursor } = prompt;
  if (!Number.isInteger(cursor) || cursor < 0 || cursor >= choices.length) return null;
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
