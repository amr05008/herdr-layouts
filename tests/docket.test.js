import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { waiting, buildGroups } from "../docket/mods/docket/model.js";
import { parsePrompt, offer, askCard } from "../docket/mods/docket/question.js";
import { keysFor, mayReply } from "../docket/mods/docket/answer.js";
import { lastMessage, clip, LONG } from "../docket/mods/docket/readers.js";
import { cards, rest, cardKey } from "../docket/mods/docket/queue.js";
import { sp, ag, term, LOCAL } from "./fixtures.js";

const NOW = 1_800_000_000_000, M = 60_000;
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const screen = (name) => read(`tests/fixtures/docket/${name}.txt`);

// Herdr refuses imports across mod folders, so Docket carries copies too.
for (const f of ["model.js", "turns.js"]) {
  test(`docket's ${f} is Index's, byte for byte`, () => {
    assert.equal(read(`docket/mods/docket/${f}`), read(`index/mods/index/${f}`));
  });
}

test("Claude Code's trust prompt: the cursor starts on No, and Yes is one down", () => {
  const p = parsePrompt(screen("claude-trust"));
  assert.deepEqual(p.choices, ["No, exit", "Yes, I trust this folder"]);
  assert.equal(p.cursor, 0);
  const o = offer(p);
  assert.deepEqual(keysFor(p, o.yes), ["down", "enter"]);
  assert.deepEqual(keysFor(p, o.no), ["enter"]);
  assert.equal(o.more, 0);
});

test("Antigravity's trust prompt: the same choices in the other order", () => {
  const p = parsePrompt(screen("antigravity-trust"));
  assert.deepEqual(p.choices, ["Yes, I trust this folder", "No, exit"]);
  const o = offer(p);
  assert.deepEqual(keysFor(p, o.yes), ["enter"]);
  assert.deepEqual(keysFor(p, o.no), ["down", "enter"]);
});

test("Antigravity's command prompt: numbers dropped, always-allow never offered", () => {
  const p = parsePrompt(screen("antigravity-command"));
  assert.equal(p.choices.length, 4);
  assert.equal(p.choices[0], "Yes, run command");
  const o = offer(p);
  assert.equal(o.yes.label, "Yes, run command");
  assert.equal(o.no.label, "No, cancel");
  assert.equal(o.more, 2);
  assert.deepEqual(keysFor(p, o.no), ["down", "down", "down", "enter"]);
  assert.ok(p.context.includes("touch /tmp/demo/outside.txt"));
});

test("a narrow terminal wraps long choices; the numbers keep the count right", () => {
  const p = parsePrompt(screen("antigravity-command-narrow"));
  assert.equal(p.choices.length, 4);
  assert.equal(p.choices[1], "Yes, and always allow in this conversation for commands that start with 'touch'");
  assert.equal(p.choices[3], "No, cancel");
  assert.deepEqual(keysFor(p, offer(p).no), ["down", "down", "down", "enter"]);
  // The cursor on the last choice: the wrapped lines above it are walked back over.
  const moved = screen("antigravity-command-narrow").replace("> 1. Yes, run", "  1. Yes, run").replace("  4. No, cancel", "> 4. No, cancel");
  const q = parsePrompt(moved);
  assert.equal(q.cursor, 3);
  assert.deepEqual(keysFor(q, offer(q).yes), ["up", "up", "up", "enter"]);
});

test("a prompt with only always-allow ways to say yes offers no yes", () => {
  const p = parsePrompt(["Run this?", "", "> 1. Yes, and always allow", "  2. Yes, and don't ask again", "  3. No", "", "esc to cancel"].join("\n"));
  const o = offer(p);
  assert.equal(o.yes, null);
  assert.equal(o.no.label, "No");
  assert.equal(o.more, 2);
});

test("the card: Herdr's message is the title, the screen gives the rest", () => {
  const c = askCard("Approve Bash: touch /tmp/demo/outside.t…", screen("antigravity-command"));
  assert.equal(c.title, "Approve Bash: touch /tmp/demo/outside.t…");
  assert.equal(c.yes.index, 0);
  assert.equal(c.no.index, 3);
  assert.equal(askCard("trust this folder", screen("claude-trust")).title, "Trust this folder");
});

test("no prompt on screen: nothing is offered", () => {
  // A finished agent: its own echoed prompt and the input line both carry a cursor glyph.
  assert.equal(parsePrompt(screen("claude-done")), null);
  assert.equal(parsePrompt(screen("pi-done")), null);
  assert.equal(askCard("something", screen("claude-done")), null);
  assert.equal(parsePrompt(""), null);
  // Choices with no key hints under them aren't trusted.
  assert.equal(parsePrompt("> Yes\n  No\n"), null);
  // Numbers that skip mean a line is missing.
  assert.equal(parsePrompt("> 1. Yes\n  3. No\n\nesc to cancel"), null);
});

test("keys are refused when the screen no longer matches the card", () => {
  const p = parsePrompt(screen("claude-trust"));
  assert.equal(keysFor(p, { index: 0, label: "Yes, I trust this folder" }), null);
  assert.equal(keysFor(p, null), null);
  assert.equal(keysFor(null, { index: 0, label: "No, exit" }), null);
  assert.equal(keysFor({ ...p, cursor: -1 }, { index: 0, label: "No, exit" }), null);
});

test("a typed reply goes only to a finished agent", () => {
  assert.deepEqual(["done", "idle", "working", "blocked", undefined].map(mayReply), [true, true, false, false, false]);
});

test("last message: Claude Code's is cut from the screen", () => {
  const m = lastMessage("claude-code", null, screen("claude-done"));
  assert.match(m.text, /^The touch ran without error, so the probe file at \/tmp\/demo\/outside\.txt should now exist\. I didn't check that it's there\.\nWhat should I do next/);
  assert.doesNotMatch(m.text, /Sautéed|skill available|auto mode/);
});

test("last message: Pi's is the lines above its input box", () => {
  assert.equal(lastMessage("pi", null, screen("pi-done")).text, "Created probe.txt containing hello.\nWhat’s next?");
});

test("last message: Pi's is the last turn only, on a tall screen, far above the input box", () => {
  assert.equal(lastMessage("pi", null, screen("pi-tall")).text, "Either works: paper for thinking, digital for searching.\nWhich do you use now?");
});

test("after a reply sent from a card, a reader starts below it", () => {
  const s = "⏺ First answer.\n\n  paper or digital?\n\n  Either works.\n\n✻ Worked for 2s\n";
  assert.equal(lastMessage("claude-code", null, s, "paper or digital?").text, "Either works.");
  assert.match(lastMessage("claude-code", null, s).text, /^First answer/);
});

test("the card says the title once, even when the screen repeats it", () => {
  assert.deepEqual(askCard("trust this folder", screen("claude-trust")).context, ["/tmp/demo/api", "Files here can run code without asking. Learn more"]);
});

test("a status message Herdr cut short is marked partial", () => {
  const m = lastMessage("antigravity", "Created the file and then…", "");
  assert.deepEqual([m.partial, m.long], [true, true]);
});

test("last message: the status's own message wins; an unknown agent has none", () => {
  assert.equal(lastMessage("antigravity", "Created outside.txt. What next?", "whatever").text, "Created outside.txt. What next?");
  assert.equal(lastMessage("antigravity", null, "whatever"), null);
  assert.equal(lastMessage("claude-code", null, "⏺ Bash(ls)\n  ⎿  a.txt\n"), null);
});

test("a long message is marked long and clipped to its end, at a word", () => {
  const text = "word ".repeat(80).trim();
  const m = lastMessage("antigravity", text, "");
  assert.equal(m.long, true);
  assert.ok(clip(m.text).length <= LONG + 1);
  assert.ok(clip(m.text).startsWith("…"));
  assert.ok(clip(`${"x".repeat(300)} the question?`).endsWith("the question?"));
  assert.equal(clip("short"), "short");
});

// api asks, and its helper asks; docs finished; site works; notes is parked.
const world = () => {
  const spaces = [sp("api"), sp("docs"), sp("site", { active: true }), sp("notes")];
  const agents = [
    ag("a1", "api", "api-t1", "blocked"),
    ag("a2", "docs", "docs-t1", "idle"),
    ag("a3", "site", "site-t1", "working"),
    ag("a4", "notes", "notes-t1", "idle"),
  ];
  const terminals = [term("k1", "a1", "blocked", { name: "reviewer" })];
  const changed = {
    a1: { s: "blocked", at: NOW - 4 * M },
    a2: { s: "idle", at: NOW - 12 * M, turn: true },
    a3: { s: "working", at: NOW - 6 * M },
    a4: { s: "idle", at: NOW - 300 * M },
  };
  return { spaces, agents, terminals, changed };
};

test("the docket: numbered in ⌘J order, a helper right after its parent", () => {
  const w = world();
  const cs = cards(waiting(w), w.terminals, w.changed, NOW);
  assert.deepEqual(cs.map((c) => [c.number, c.name, c.helper, c.status, c.age]), [
    ["01", "api", null, "asks", "4m"],
    ["02", "api", "reviewer", "asks", ""],
    ["03", "docs", null, "turn", "12m"],
  ]);
});

test("a waiting space is listed once: its card, not its row", () => {
  const w = world();
  const groups = rest(buildGroups({ ...w, machines: LOCAL, now: NOW, flat: true }));
  assert.deepEqual(groups.flatMap((g) => g.rows.map((r) => r.name)), ["site", "notes"]);
});

test("a card is read again when the agent's state or its time changes", () => {
  assert.notEqual(cardKey("blocked", 1), cardKey("blocked", 2));
  assert.notEqual(cardKey("blocked", 1), cardKey("done", 1));
  assert.equal(cardKey("done", null), cardKey("done", undefined));
});

// Coral only for waiting, blue only for working.
for (const name of ["docket-dark", "docket-light"]) {
  test(`${name}: one color for waiting, one for working, neither Signal's`, () => {
    const theme = JSON.parse(read(`docket/themes/${name}.json`));
    const signal = JSON.parse(read(`signal/themes/${name.replace("docket", "signal")}.json`));
    const uses = (c) => Object.entries(theme.colors).filter(([, v]) => v === c).map(([k]) => k).sort();
    assert.deepEqual(uses(theme.colors.accent), ["accent", "blocked", "done"]);
    assert.deepEqual(uses(theme.colors.working), ["working"]);
    assert.notEqual(theme.colors.accent, signal.colors.accent);
    assert.notEqual(theme.colors.working, signal.colors.working);
    assert.notEqual(theme.colors.canvas, signal.colors.canvas);
  });
}

test("docket's keys are its own section and its own commands", () => {
  const keys = JSON.parse(read("docket/keys.json"));
  assert.deepEqual(Object.keys(keys), ["layout:docket"]);
  assert.ok(Object.values(keys["layout:docket"]).every((v) => v.startsWith("docket.")));
  assert.equal(keys["layout:docket"]["cmd-j"], "docket.next-needs-you");
});

test("nothing in Docket's mod still says signal", () => {
  for (const f of ["main.js", "ui.js", "bar.js", "tabs.js", "pane.js", "shots.js", "sidebar.js", "card.js"]) {
    assert.doesNotMatch(read(`docket/mods/docket/${f}`), /signal/i, f);
  }
  assert.doesNotMatch(read("docket/layouts/docket.json"), /signal/i);
});
