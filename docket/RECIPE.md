# Docket

A Herdr window where you answer agents from the list. Each agent that waits on you gets a card in the sidebar saying what it asked, with the answer on the card: a yes or no for a prompt, a text box for an agent that finished. Everything else is Signal's frame (counters, tab bar, status bar) in other colors, so the two can't be mixed up.

It is the third sibling of [Index](../index/RECIPE.md) and [Signal](../signal/RECIPE.md): the same rules for who waits on you, and the same record of it.

![Docket](preview.png)

## What you see

Signal's window, with these differences. Read [Signal's recipe](../signal/RECIPE.md) for the tab bar, the status bar, split panes, the Files and Shots panel and the narrow rail; they are the same here.

**Sidebar, 360 px** (min 44, max 560), top to bottom:

1. Top strip, 32 px, and the three counters, as Signal: "NEED YOU", "WORKING", "IDLE".
2. **The docket.** A caps label "ON THE DOCKET" and the count, then one card per waiting agent, in the order ⌘J visits them: agents that ask, each followed by its helpers that ask, then agents whose turn it is. Cards are 6 px apart.
3. **Every other space,** grouped by machine as Signal draws them. A space with a waiting agent is not in this list; it is its card. With one machine the group has no name, so under a docket it is headed "EVERYTHING ELSE".
4. Footer, as Signal.

**A card** (`surface`, radius 8, padding 10 by 12, 7 px between its parts):

- **Header:** the queue number ("01", Geist Mono 12 px, in the waiting color), the space's name (14.5 px semibold), "› reviewer" in gray for a helper, the age, then the status block ("ASKS" or "YOUR TURN"). Clicking the header opens that agent.
- The card of the agent that has the keyboard has a 1.5 px outline in the text color.

| State | Shows | Answer |
|---|---|---|
| Asks | What Herdr says is being asked ("Approve Bash: …", "Trust this folder"), then up to four lines of the prompt from the screen in a mono box | A button for the agent's plain yes and one for its plain no, labelled with the agent's own words. "2 more in terminal" when it offers others |
| Your turn | The end of the agent's last message | A text box and Send; Enter sends. "Clear" takes it off the docket with no reply; "Open" goes to the terminal |
| A long message (over 220 characters or four paragraphs) | The first 220 characters and "Show all" | The text box appears after you expand it |
| A message Herdr cut short | What there is, and "The rest is in the terminal" | Open only |
| Can't read the screen | What Herdr says, or that the question couldn't be found | Open only |
| Just answered | "You answered “Yes, run command” to “…”", with a "SENT" block in the working color | None. Gone after 3.5 s |
| Something went wrong | "The prompt changed. Open it to answer." and the like | Open only |

**Colors** (themes `docket-dark` and `docket-light`; the layout follows Herdr's appearance setting):

| Role | Dark | Light |
|---|---|---|
| Terminal ground (`background`, `canvas`) | `#0f0f11` | `#faf8f3` |
| Sidebar and bars (`chrome`) | `#151518` | `#f0ede5` |
| Card (`surface`) | `#1e1e23` | `#ffffff` |
| Neutral block and buttons (`raised`, `selected`) | `#2a2a31` | `#e2ddd0` |
| Line (`border`) | `#2f2f37` | `#d6d0c0` |
| Text, secondary, faint | `#f2f2f3`, `#a5a5ae`, `#8a8a94` | `#1a1814`, `#5c574c`, `#6f6a5e` |
| Waiting on you (`accent`, `blocked`, `done`) | `#ff6a45` | `#c8321e` |
| Working (`working`) | `#7fa8ff` | `#1d4ed8` |
| Text on either (`accent_foreground`) | `#1a0b06` | `#ffffff` |

No amber, no teal and no blue-black: those are Signal's.

## How it behaves

- **Who waits on you** is Index's rule, unchanged, and Docket reads and writes the same record (`shared("index.turns")`). Switch layouts and the same agents wait.
- **Reading an agent.** A card reads its agent once when it starts waiting and again when the agent's state changes: `hc get --json` for the status and `hc read` for the screen. Never on a timer.
  - An ask's title is the status's `msg`. Herdr cuts it at about 80 characters, so the choices and the full command come from the screen.
  - A finished Antigravity agent's status carries its last message. Claude Code and Pi report only `done`, so theirs is cut out of the screen, each by its own reader.
- **What counts as a prompt.** A block of two or more lines that start in the same column, one of them under a cursor (`❯` or `>`). The first line under it, at most a blank line away, is the key hints ("enter to confirm", "esc to cancel", "↑/↓ Navigate"), and at most three lines follow the block: the prompt is the last thing on screen. Numbered choices must count up from 1 with none missing; a long one may wrap onto two more lines. An unnumbered menu has nothing to count by, so every line of it must start "Yes" or "No" and not end in "?" or ":". Anything else is "can't read the screen".
- **Which choices are offered.** The first that starts with yes (or allow, approve, accept, trust) and the first that starts with no (or deny, reject, cancel, decline). A choice that grants more than this one answer is never offered and is counted in "N more in terminal": any "Yes, and …", and anything that says always, don't ask again, persist, remember, permanently, allow all, for this session, auto mode or switch to.
- **Answering a prompt.** Read the status and the screen again. The agent must still be blocked with the same status message, and the screen must show exactly the prompt the card was drawn from: the same choices and the same lines above them (two different commands offer the same "Yes"). Then press up or down from the cursor to the choice, and Enter. Otherwise send nothing, say "The prompt changed, so nothing was sent." and read the agent again.
- **Answering a finished agent.** `hc send -- <terminal> <text>` (the `--` lets a reply start with a dash), only while the agent is `done` or `idle` and the card shows its whole message. Then the box gives the keyboard back to the terminal.
- **One answer per card.** Once something has gone out, the card's buttons are off until the agent moves on. A new state is a new card with a new, empty text box: a draft written for one message is never sent to the next.
- **After an answer,** if the agent hasn't changed state in 5 seconds the card says the answer may not have landed.
- **Keys** are Signal's six, in a `layout:docket` section:

| Key | Command | What it does |
|---|---|---|
| ⌘J | `docket.next-needs-you` | Jump to the next agent that needs you |
| ⇧⌘J | `docket.dismiss` | Clear "your turn" on the focused agent |
| ⇧⌘E | `docket.files` | Show or hide Files |
| ⇧⌘G | `docket.changes` | Show or hide Changes |
| ⇧⌘S | `docket.shots` | Show or hide Shots |
| ⇧⌘V | `docket.paste-shot` | Paste the newest screenshot into the focused terminal |

## Built from

- `layouts/docket.json`: Signal's tree with the sidebar at 360 px and the `docket` mod and themes.
- `mods/docket/`: one mod, six roles, as Signal.
  - `model.js` and `turns.js` are byte-for-byte Index's. `tabs.js`, `tab-strip.js`, `bar.js`, `pane.js`, `shots.js`, `shots-model.js`, `colors.js` and `ui.js` are Signal's with the names changed.
  - `sidebar.js`: counters, the docket, the rest, the rail. Holds the cards' state (`view.cards`, `view.sent`) and runs `sync()` once a second.
  - `card.js`: `sync()` (who waits now, what to read), `choose()` and `reply()` (the two answers), and the drawing.
  - Three files with no Herdr in them, tested by Node:
    - `question.js`: `parsePrompt(screen)` gives the choices, the cursor and the lines above; `offer()` picks the yes and the no; `askCard()` is what the card shows.
    - `answer.js`: `keysFor(now, shown, want)` gives the keys, or null unless the prompt on screen is the one the card showed; `mayReply(status)`.
    - `readers.js`: `lastMessage(app, msg, screen)` and `clip()`.
  - `queue.js`: `cards()` (the numbered entries) and `rest()` (the groups without waiting spaces).
- `herdr` functions beyond Signal's: `hc`, `focused`. From `gpui-base`: `InputState`, `Input`.
- Fixtures in `tests/fixtures/docket/`: real prompt and finished screens from Claude Code, Antigravity and Pi, with the paths replaced.

## Watch out

- **The same prompt has opposite defaults.** Claude Code's trust prompt starts on "No, exit"; Antigravity's on "Yes". Never send a bare Enter or a number: find the cursor and the choice by its text.
- **`herdr-app check` runs `init()` for real,** `hc` calls included. `sync()` returns at once when `checking()` is true, so a check never reads or answers a live agent.
- **`hc send` presses Enter,** and a sent key can't be taken back. That's why answers re-read the screen first and why the "sent" card exists.
- **A finished agent is `done`, not `idle`.** `hc send --if idle` refuses it.
- **`InputState.new()` needs a live host call:** make it in a task or a handler, never in `render`.
- **Pi marks nothing between your prompt and its reply.** With no tool call or rule before the message, the card can start with your own prompt. Its reader takes at most 14 lines.
- **A reader sees the screen plus 60 lines of history.** A last message longer than that reads as "couldn't read", and the card offers Open. Pi's reader stops at 14 lines and says the rest is in the terminal.
- **An errored helper "asks" too** (Index's rule). It isn't blocked, so its card never offers an answer, only Open.
- **A helper has no state time,** so its card is read once per appearance. A helper that asks twice in a row without leaving "blocked" keeps its first card; clicking it sends nothing (the prompt no longer matches) and reads the new one.
- **A space with one agent waiting and another working** shows only its card; the working one is counted but not listed.
- **Agents started by typing in a shell report no status,** here as in Signal. They get no card.
- Everything in [Signal's "Watch out"](../signal/RECIPE.md#watch-out) applies: imports can't cross mod folders, key commands reach only shown copies, the bold fonts load at start, the installer is needed for themes.

## Done when

- `npm test` passes: the model copies match Index's; the prompt fixtures parse (both trust prompts, both command prompts, a wrapped one); Claude Code's trust prompt answers yes with down then Enter and Antigravity's with Enter; no choice that grants a standing permission is ever offered; keys are refused when the prompt differs in any line, when numbers skip, when an unnumbered menu has a line that isn't a plain yes or no, and when the key hints aren't right under the choices; each theme uses its waiting color only for waiting and its working color only for working, and neither is Signal's.
- `herdr-app check mods/docket` passes and sends nothing. After `layout.switch {"name":"docket"}`, `herdr-app status` shows no errors.
- In a staged window (Index's recipe says how; use `docket`) with one agent at a command prompt, one at a trust prompt, one finished, two working and one idle:
  - the docket lists three numbered cards in ⌘J order and the counters read 3 / 2 / 1;
  - the yes button lets the command run and the no button declines it, on Claude Code and on Antigravity;
  - a typed reply reaches the finished agent as plain text, it starts working, and typing goes to the terminal again;
  - an answered card says what was sent, then leaves, and the space returns to the list;
  - switching to Signal and back shows the same agents waiting.
- With `appearance` set to `light`, the light theme shows and both blocks are readable.
