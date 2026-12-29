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
  assert.deepEqual(keysFor(p, p, o.yes), ["down", "enter"]);
  assert.deepEqual(keysFor(p, p, o.no), ["enter"]);
  assert.equal(o.more, 0);
});

test("Antigravity's trust prompt: the same choices in the other order", () => {
  const p = parsePrompt(screen("antigravity-trust"));
  assert.deepEqual(p.choices, ["Yes, I trust this folder", "No, exit"]);
  const o = offer(p);
  assert.deepEqual(keysFor(p, p, o.yes), ["enter"]);
  assert.deepEqual(keysFor(p, p, o.no), ["down", "enter"]);
});

test("Antigravity's command prompt: numbers dropped, always-allow never offered", () => {
  const p = parsePrompt(screen("antigravity-command"));
  assert.equal(p.choices.length, 4);
  assert.equal(p.choices[0], "Yes, run command");
  const o = offer(p);
  assert.equal(o.yes.label, "Yes, run command");
  assert.equal(o.no.label, "No, cancel");
  assert.equal(o.more, 2);
  assert.deepEqual(keysFor(p, p, o.no), ["down", "down", "down", "enter"]);
  assert.ok(p.context.includes("touch /tmp/demo/outside.txt"));
});

test("a narrow terminal wraps long choices; the numbers keep the count right", () => {
  const p = parsePrompt(screen("antigravity-command-narrow"));
  assert.equal(p.choices.length, 4);
  assert.equal(p.choices[1], "Yes, and always allow in this conversation for commands that start with 'touch'");
  assert.equal(p.choices[3], "No, cancel");
  assert.deepEqual(keysFor(p, p, offer(p).no), ["down", "down", "down", "enter"]);
  // The cursor on the last choice: the wrapped lines above it are walked back over.
  const moved = screen("antigravity-command-narrow").replace("> 1. Yes, run", "  1. Yes, run").replace("  4. No, cancel", "> 4. No, cancel");
  const q = parsePrompt(moved);
  assert.equal(q.cursor, 3);
  assert.deepEqual(keysFor(q, q, offer(q).yes), ["up", "up", "up", "enter"]);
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
  const no = { index: 0, label: "No, exit" };
  assert.deepEqual(keysFor(p, p, no), ["enter"]);
  assert.equal(keysFor(p, p, { index: 0, label: "Yes, I trust this folder" }), null);
  assert.equal(keysFor(p, p, null), null);
  assert.equal(keysFor(null, p, no), null);
  assert.equal(keysFor(p, null, no), null);
  assert.equal(keysFor({ ...p, cursor: -1 }, p, no), null);
});

test("a different command with the same choices is a different prompt", () => {
  const shown = parsePrompt(screen("antigravity-command"));
  const now = parsePrompt(screen("antigravity-command").replaceAll("touch /tmp/demo/outside.txt", "rm -rf /tmp/demo"));
  assert.deepEqual(now.choices.slice(0, 1), shown.choices.slice(0, 1));
  assert.equal(keysFor(now, shown, offer(shown).yes), null);
  // Claude Code boxes the command in dashed rules: it still counts as part of the prompt.
  const cc = parsePrompt(screen("claude-command"));
  assert.ok(cc.context.includes("touch /tmp/demo/x.txt"));
  const other = parsePrompt(screen("claude-command").replace(" touch /tmp/demo/x.txt", " rm -rf /tmp/demo"));
  assert.equal(keysFor(other, cc, offer(cc).yes), null);
});

test("Claude Code's command prompt: only the plain Yes and No are offered", () => {
  const p = parsePrompt(screen("claude-command"));
  assert.equal(p.choices.length, 4);
  const o = offer(p);
  assert.deepEqual([o.yes.label, o.no.label, o.more], ["Yes", "No", 2]);
  assert.deepEqual(keysFor(p, p, o.no), ["down", "down", "down", "enter"]);
  assert.deepEqual(askCard("approve Bash: touch /tmp/demo/x.txt", screen("claude-command")).prompt, p);
});

test("a choice that grants more than this one answer is never offered", () => {
  const menu = (yes) => parsePrompt(`Proceed?\n\n> 1. ${yes}\n  2. No\n\nesc to cancel`);
  for (const yes of [
    "Yes, allow all edits during this session (shift+tab)",
    "Yes, and switch to auto mode",
    "Yes, for this session",
    "Yes, permanently",
    "Yes, and don't ask again for git commands",
    "Yes, and anything else",
    "Allow all",
    "Yes, always",
  ]) assert.equal(offer(menu(yes)).yes, null, yes);
  assert.equal(offer(menu("Yes")).yes.label, "Yes");
  assert.equal(offer(menu("Yes, run command")).yes.label, "Yes, run command");
});

test("an unnumbered menu is trusted only when every line is plainly a choice", () => {
  // A wrapped choice: three lines, two choices. Nothing to count by, so no.
  assert.equal(parsePrompt("> Yes, allow this command\n  always in this session\n  No, cancel\n\nesc to cancel"), null);
  // The question drawn in the same column as the choices.
  assert.equal(parsePrompt("  Allow deleting /etc/hosts?\n> No, cancel\n  Yes, allow once\n\nesc to cancel"), null);
  assert.equal(parsePrompt("  Pick one:\n> No\n  Yes\n\nesc to cancel"), null);
});

test("an echoed message that looks like choices, above something else, is not a prompt", () => {
  const s = "> Yes, go ahead and deploy, then\n  No more questions after that\n\nEnter reason to abort: _\nesc to cancel";
  assert.equal(parsePrompt(s), null);
  // Key hints too far below, or past a rule, don't count.
  assert.equal(parsePrompt("> Yes\n  No\n\n\n\n\nesc to cancel"), null);
  assert.equal(parsePrompt(`> Yes\n  No\n${"─".repeat(20)}\nesc to cancel`), null);
  // The prompt must be the last thing on screen.
  assert.equal(parsePrompt("> Yes\n  No\nesc to cancel\nmore\noutput\nbelow\nit"), null);
});

test("numbers out of turn mean a line is missing", () => {
  assert.equal(parsePrompt("> 1. Yes\n  2. Always\n  4. No\n\nesc to cancel"), null);
  assert.equal(parsePrompt("> 0. Yes\n  1. No\n\nesc to cancel"), null);
  assert.equal(parsePrompt("  1. Yes\n> 3. No\n\nesc to cancel"), null);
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

test("after a reply sent from a card, Pi's reader starts below it; Claude Code's doesn't need to", () => {
  const again = screen("pi-tall").replace("\n\n\n Either works", "\n\n Either works");
  assert.match(lastMessage("pi", null, again).text, /^paper or digital\?/);
  assert.equal(lastMessage("pi", null, again, "paper or digital?").text, "Either works: paper for thinking, digital for searching.\nWhich do you use now?");
  const cc = "⏺ yes\n\n  That works.\n\n✻ Worked for 2s\n";
  assert.equal(lastMessage("claude-code", null, cc, "yes").text, "yes\nThat works.");
});

test("prose that mentions a time doesn't end Claude Code's message", () => {
  const s = "⏺ Started the job.\n\n I waited for 2s and saw data loss.\n\n  Should I retry?\n\n✻ Cooked for 9s\n";
  assert.equal(lastMessage("claude-code", null, s).text, "Started the job.\nI waited for 2s and saw data loss.\nShould I retry?");
});

test("a Pi message longer than the reader's cap is marked partial", () => {
  const long = Array.from({ length: 20 }, (_, i) => ` line ${i}`).join("\n");
  const s = `${"─".repeat(20)}\n${long}\n\n${"─".repeat(20)}\n\n${"─".repeat(20)}\n`;
  const m = lastMessage("pi", null, s);
  assert.deepEqual([m.partial, m.long], [true, true]);
  assert.equal(lastMessage("pi", null, screen("pi-tall")).partial, false);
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
