// The docket's cards: one per waiting agent, saying what it asked and taking
// the answer. question.js, readers.js and answer.js decide what a card may
// show and send; this file reads the agent, draws the card and sends.
//
// Nothing goes out on a guess. An answer re-reads the screen first and is
// refused if the prompt is no longer the one the card showed.

import { div } from "gpui-kit";
import { v_flex, h_flex, InputState, Input } from "gpui-base";
import { agents, terminals, hc, run, checking } from "herdr";
import { waiting, jumpCommand } from "./model.js";
import { observe, dismissAgent } from "./turns.js";
import { parsePrompt, askCard } from "./question.js";
import { lastMessage, clip } from "./readers.js";
import { keysFor, mayReply } from "./answer.js";
import { cardKey } from "./queue.js";
import { block, ink } from "./ui.js";

const HISTORY = "60"; // lines above the screen to read, for a long last message
export const SENT_MS = 3500; // how long an answered card stays
const LANDED_MS = 5000; // an answer that hasn't moved the agent by now may not have landed

const open = (address) => run(...jumpCommand(address, agents()));
const fail = (c, what) => { c.busy = false; c.error = what; };

// The agent's status as its core reports it: { state, kind, msg, app } or null.
async function statusOf(address) {
  const got = await hc(["get", "--json", address]);
  try {
    const status = JSON.parse(got.stdout)?.status;
    return status && typeof status === "object" ? status : null;
  } catch {
    return null; // an older core: no status object
  }
}

// What the agent's status and screen say, as a card: { ask } for a prompt,
// { turn } for a finished agent's last message, or neither (unreadable).
async function read(w, agent, after) {
  const [status, shown] = await Promise.all([
    statusOf(w.address),
    hc(["read", "--lines", w.status === "asks" ? "0" : HISTORY, w.address]),
  ]);
  if (shown.code !== 0) return {};
  const msg = status?.msg ?? null;
  // Only a terminal that is blocked right now has a prompt to answer. A
  // helper that errored also "asks" (model.js), with whatever is on screen.
  if (w.status === "asks") return { ask: status?.state === "blocked" ? askCard(msg, shown.stdout) : null, said: msg };
  return { turn: lastMessage(status?.app ?? agent?.app, msg, shown.stdout, after) };
}

const replyable = (c) => Boolean(c.turn) && !c.turn.partial;

// Brings view.cards in line with who waits now: drops cards whose agent has
// moved on, and reads the ones that are new or whose state changed. Called
// on a timer; it touches the agents only when something changed.
export function sync(view, cx) {
  if (checking()) return; // a check must never read or answer a live agent
  const list = agents(), now = Date.now();
  const ws = waiting({ agents: list, terminals: terminals(), changed: observe(list, now) });
  const live = new Map(ws.map((w) => [w.address, w]));
  let dirty = false;
  for (const [address, c] of view.cards) {
    if (live.has(address)) continue;
    c.input?.release();
    view.cards.delete(address);
    dirty = true;
  }
  // A reply is remembered while its agent works, for the read that follows
  // (below). Forgotten only when the terminal is gone.
  for (const address of view.replied.keys()) if (!list.some((a) => a.address === address)) view.replied.delete(address);
  for (const w of ws) {
    const agent = list.find((a) => a.address === w.address);
    const key = cardKey(agent?.status ?? w.status, agent?.since);
    const c = view.cards.get(w.address);
    if (c && c.key === key) {
      if (c.sentAt && !c.error && now - c.sentAt > LANDED_MS) {
        fail(c, "That may not have landed. Open it to check.");
        dirty = true;
      }
      continue;
    }
    // A new state is a new card. The old one's text box goes with it, draft
    // and all: a draft written for one message must not be sent to the next.
    c?.input?.release();
    // `reread` is set when an answer was refused because the prompt changed:
    // that one re-read says so. A later state starts clean.
    const next = { key, loading: true, input: null, expanded: false, notice: c?.reread ? c.notice : null };
    view.cards.set(w.address, next);
    dirty = true;
    cx.spawn(async (cx) => {
      let data = {};
      try { data = await read(w, agent, view.replied.get(w.address)); } catch (e) { console.log(`docket: reading ${w.address} failed: ${e}`); }
      if (view.cards.get(w.address) !== next) return; // changed again meanwhile
      view.replied.delete(w.address); // it applied to this read only
      Object.assign(next, data, { loading: false });
      if (replyable(next)) {
        next.input = InputState.new({ placeholder: `Reply to ${w.space_name}…` });
        next.input.on("submit", (_e, cx) => reply(view, w, cx));
      }
      cx.notify();
    });
  }
  const before = view.sent.length;
  view.sent = view.sent.filter((s) => now - s.at < SENT_MS);
  if (dirty || view.sent.length !== before) cx.notify();
}

// A card takes one answer. Once something went out it is locked until the
// agent moves on (the card goes) or the answer is found not to have landed.
const locked = (c) => !c || c.loading || c.busy || Boolean(c.sentAt) || Boolean(c.error);

// "Yes" or "No" on a prompt. Just before the keys go out, the agent must
// still be blocked on the same question and showing exactly the prompt the
// card was drawn from; then the cursor is moved to the choice and Enter
// pressed. Anything else sends nothing and reads the agent again.
function choose(view, entry, which, cx) {
  const c = view.cards.get(entry.address);
  const want = c?.ask?.[which];
  if (!want || locked(c)) return;
  c.busy = true;
  cx.spawn(async (cx) => {
    try {
      const [status, shown] = await Promise.all([statusOf(entry.address), hc(["read", "--lines", "0", entry.address])]);
      const current = view.cards.get(entry.address) === c;
      const asking = status?.state === "blocked" && (status.msg ?? null) === (c.said ?? null);
      const keys = current && asking && shown.code === 0 ? keysFor(parsePrompt(shown.stdout), c.ask.prompt, want) : null;
      if (!current) c.busy = false; // sync() already replaced this card
      else if (!keys) {
        // Nothing went out. Read it again so the card shows the prompt as it is now.
        Object.assign(c, { busy: false, loading: true, key: null, reread: true, notice: "The prompt changed, so nothing was sent." });
        sync(view, cx);
      } else {
        const r = await hc(["keys", entry.address, ...keys]);
        if (r.code !== 0) fail(c, "The answer didn't go through. Open it to answer.");
        else sent(view, c, entry, want.label, c.ask.title);
      }
    } catch (e) {
      fail(c, "The answer didn't go through. Open it to answer.");
      console.log(`docket: answering ${entry.address} failed: ${e}`);
    }
    cx.notify();
  });
  cx.notify();
}

// A typed reply to a finished agent. `hc send` types it and presses Enter.
// Only from a card whose whole message is on show: Enter in a text box that
// is no longer drawn (the message turned out long, or was cut) sends nothing.
function reply(view, entry, cx) {
  const c = view.cards.get(entry.address);
  if (locked(c) || !replyable(c) || (c.turn.long && !c.expanded) || !c.input) return;
  const text = c.input.value().trim();
  if (!text) return;
  const status = agents().find((a) => a.address === entry.address)?.status;
  if (!mayReply(status)) {
    c.input.blur();
    fail(c, "It isn't waiting for a reply any more.");
    cx.notify();
    return;
  }
  c.busy = true;
  cx.spawn(async (cx) => {
    try {
      // "--": a reply may start with a dash, and must not be read as a flag.
      const r = await hc(["send", "--", entry.address, text]);
      const current = view.cards.get(entry.address) === c; // else its text box is already released
      if (r.code !== 0) {
        if (current) c.input.blur();
        fail(c, "The reply didn't go through. Open it to reply.");
      } else {
        view.replied.set(entry.address, text);
        sent(view, c, entry, text, null);
        if (current) {
          c.input.set_value("");
          c.input.blur(); // the keyboard goes back to the terminal
        }
      }
    } catch (e) {
      if (view.cards.get(entry.address) === c) c.input.blur();
      fail(c, "The reply didn't go through. Open it to reply.");
      console.log(`docket: replying to ${entry.address} failed: ${e}`);
    }
    cx.notify();
  });
  cx.notify();
}

// Records an answer. The card stays locked (sentAt) until the agent moves on.
function sent(view, c, entry, text, question) {
  c.busy = false;
  c.notice = null;
  c.sentAt = Date.now();
  view.sent.push({ address: entry.address, name: entry.name ?? entry.space_name, helper: entry.helper ?? null, text, question, at: c.sentAt });
}

// ---- drawing ----

const button = (t, id, label, action, o = {}) => h_flex().id(id).h(26).px(9).flex_none().items_center().rounded(5)
  .border_1().border_color(t.border).bg(t.raised).text_size(12).font_semibold().whitespace_nowrap()
  .text_color(o.quiet ? t.muted : t.foreground)
  .when(!o.off, (el) => el.cursor_pointer().hover((s) => s.opacity(0.85)).on_click((_e, cx) => action(cx)))
  .when(Boolean(o.off), (el) => el.opacity(0.5))
  .child(label);

const paragraphs = (t, text, color) => v_flex().gap(4).min_w(0).text_size(13).text_color(color ?? t.foreground)
  .children(text.split("\n").map((p) => div().min_w(0).child(p)));

function header(t, e, right) {
  return h_flex().id(`docket-open-${e.address}`).items_center().gap(8).cursor_pointer().on_click(() => open(e.address))
    .child(div().flex_none().font_family("Geist Mono").text_size(12).text_color(right === "sent" ? t.muted : t.accent).child(e.number ?? "·"))
    .child(h_flex().flex_1().min_w(0).gap(5).text_size(14.5).font_semibold().text_color(t.foreground)
      .child(div().min_w(0).truncate().child(e.name))
      .when(Boolean(e.helper), (el) => el.child(div().min_w(0).truncate().font_medium().text_color(t.muted).child(`› ${e.helper}`))))
    .when(Boolean(e.age) && right !== "sent", (el) => el.child(div().flex_none().text_size(11.5).text_color(t.muted).child(e.age)))
    .child(block(t, right === "sent" ? "working" : e.status));
}

const frame = (t, e, focused) => v_flex().id(`docket-card-${e.address}`).flex_none().mx(10).px(12).py(10).gap(7).rounded(8).bg(t.surface)
  .border(1.5).border_color(focused ? t.foreground : t.surface);

const note = (t, text) => div().min_w(0).text_size(11.5).text_color(t.muted).child(text);

// One waiting agent. `e` is queue.js's entry; `c` what sync() read for it.
export function card(view, e, c, focused, t) {
  const el = frame(t, e, focused).child(header(t, e))
    .when(Boolean(c?.notice), (x) => x.child(note(t, c.notice)));
  const go = button(t, `docket-go-${e.address}`, `Open ${e.name}`, () => open(e.address));
  if (!c || c.loading) return el.child(note(t, "Reading…"));
  if (c.error) return el.child(paragraphs(t, c.error, t.muted)).child(h_flex().child(go));

  if (e.status === "asks") {
    if (!c.ask) {
      return el
        .child(paragraphs(t, c.said ? `${c.said.replace(/^./, (x) => x.toUpperCase())}` : "This agent is waiting, but Docket couldn't find its question.", t.muted))
        .when(Boolean(c.said), (x) => x.child(note(t, "Docket couldn't read its choices.")))
        .child(h_flex().child(go));
    }
    const a = c.ask;
    return el
      .child(paragraphs(t, a.title))
      .when(a.context.length > 0, (x) => x.child(v_flex().px(8).py(6).gap(1).rounded(5).bg(t.background).font_family("Geist Mono").text_size(12).text_color(t.muted)
        .children(a.context.map((l) => div().min_w(0).truncate().child(l)))))
      .child(h_flex().flex_wrap().gap(6)
        .when(Boolean(a.yes), (x) => x.child(button(t, `docket-yes-${e.address}`, a.yes.label, (cx) => choose(view, e, "yes", cx), { off: locked(c) })))
        .when(Boolean(a.no), (x) => x.child(button(t, `docket-no-${e.address}`, a.no.label, (cx) => choose(view, e, "no", cx), { off: locked(c) })))
        .when(a.more > 0, (x) => x.child(button(t, `docket-more-${e.address}`, `${a.more} more in terminal`, () => open(e.address), { quiet: true }))));
  }

  // Your turn.
  const clear = button(t, `docket-clear-${e.address}`, "Clear", (cx) => { dismissAgent(e.address); cx.notify(); }, { quiet: true });
  if (!c.turn) {
    return el.child(paragraphs(t, "This agent finished, but Docket couldn't read its last message.", t.muted))
      .child(h_flex().gap(6).child(go).child(clear));
  }
  const held = c.turn.long && !c.expanded;
  return el
    .child(paragraphs(t, held ? clip(c.turn.text) : c.turn.text))
    .when(held && !c.turn.partial, (x) => x.child(h_flex().gap(8).items_center()
      .child(button(t, `docket-all-${e.address}`, "Show all", (cx) => { c.expanded = true; cx.notify(); }))
      .child(note(t, "Reply opens after you expand it"))))
    .when(Boolean(c.turn.partial), (x) => x.child(h_flex().gap(8).items_center().child(go).child(note(t, "The rest is in the terminal"))))
    .when(!held && !c.turn.partial && Boolean(c.input), (x) => x.child(h_flex().gap(6).items_center()
      .child(Input.new(c.input).flex_1().min_w(0).h(26).px(8).rounded(5).border_1().border_color(t.border).bg(t.background).text_size(12).text_color(t.foreground))
      .child(button(t, `docket-send-${e.address}`, "Send", (cx) => reply(view, e, cx), { off: locked(c) }))))
    .child(h_flex().gap(6).child(clear).child(button(t, `docket-term-${e.address}`, "Open", () => open(e.address), { quiet: true })));
}

// What was just sent, shown for a few seconds: a key can't be taken back.
export function sentCard(s, t) {
  const e = { address: `sent-${s.address}-${s.at}`, number: "✓", name: s.name, helper: s.helper };
  return frame(t, e, false).opacity(0.8)
    .child(h_flex().items_center().gap(8)
      .child(div().flex_none().font_family("Geist Mono").text_size(12).text_color(t.muted).child("✓"))
      .child(div().flex_1().min_w(0).truncate().text_size(14.5).font_semibold().text_color(t.foreground).child(s.helper ? `${s.name} › ${s.helper}` : s.name))
      .child(h_flex().h(20).flex_none().items_center().px(8).rounded(3).text_size(10.5).font_bold().bg(t.working).text_color(ink(t)).child("SENT")))
    .child(paragraphs(t, s.question ? `You answered “${s.text}” to “${s.question}”` : `You replied “${s.text}”`));
}
