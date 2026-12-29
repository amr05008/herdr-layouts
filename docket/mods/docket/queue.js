// What the sidebar lists: the docket (one card per waiting agent, in ⌘J
// order) and everything else. Pure: Node tests it.

import { duration } from "./model.js";

const WAITS = new Set(["asks", "turn"]);

// One entry per waiting agent. `waiting` is model.js waiting(): asks first,
// each followed by its asking helpers, then your-turn ones.
export function cards(waiting, terminals, changed, now) {
  const term = new Map(terminals.map((t) => [t.address, t]));
  return waiting.map((w, i) => {
    const t = term.get(w.address);
    const at = changed?.[w.address]?.at;
    return {
      address: w.address,
      number: String(i + 1).padStart(2, "0"),
      name: w.space_name,
      // A helper is named after what its parent called it, else its program.
      helper: w.sub ? t?.name ?? w.program?.name ?? w.address : null,
      status: w.status,
      age: at != null ? duration(now - at) : "",
      space: w.space,
    };
  });
}

// The machine groups without the spaces that are on the docket: a waiting
// space is listed once, as its card. Empty groups go, unless offline.
export function rest(groups) {
  return groups
    .map((g) => ({ ...g, rows: g.rows.filter((r) => !WAITS.has(r.status)) }))
    .filter((g) => g.rows.length || g.offline);
}

// A card's data is read again when this changes: the agent's state, or when
// it last changed.
export const cardKey = (status, since) => `${status}:${since ?? ""}`;
