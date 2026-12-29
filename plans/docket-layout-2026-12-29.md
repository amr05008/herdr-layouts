# Docket: answer agents from the list — design

Date: 2026-12-29 · Status: approved by Aaron and built 2026-12-29 (trust prompts accepted and a reply sent from the cards by Aaron in a staged window; declining a command from a card, a helper's prompt and another machine not yet tried). Three review rounds then tightened what counts as a prompt and when an answer is sent; `docket/RECIPE.md` is current · Herdr app 0.1.21, core 0.1.23 · Builds on `plans/signal-layout-2026-11-20.md`

## Decisions and toggles

Decided by Aaron (2026-12-29, from mockups):

- **Direction: Docket.** A waiting agent's row shows what it asked, and you answer there. Chosen over Verdict (the review loop as the layout), Beacon (Signal when the window is hidden) and Re-entry (idle rows say what's next).
- **Palette: Carbon.** Coral for "needs you", cornflower blue for "working", on a neutral black with no blue in it. Chosen over Phosphor (cream and green on green-black) and Paper (light). It must not be mistaken for Signal, so no amber, no teal, no blue-black.
- **Shape: in the sidebar.** The cards live in a wider sidebar and the terminal stays in view. Chosen over a separate queue view that replaces the terminal, and over a right-hand panel.

Claude's calls (flippable):

| Toggle | Default | Alternative |
|---|---|---|
| Ships as | A third layout, `docket/`, beside Index and Signal | Replace Signal |
| Who waits on you | Signal's rules and the same shared record (`index.turns`) | Its own record |
| Sidebar width | 360 px | 320 px |
| Where a waiting space is listed | Only on the docket, as a card. It returns to its machine's list when answered | In its machine's list too (listed twice), or lit in place as Signal does |
| Choices on an "asks" card | "Yes, once" and "No" only. Any "always allow" choice stays in the terminal, behind "N more in terminal" | Every choice the agent offers |
| A long last message (over 220 characters or four paragraphs) | The card shows its end; the reply is held back until you expand the whole message | Always show the reply |
| A screen the layout can't read | The card says so and offers Open only | Show the raw last lines |
| After you answer | The card stays about 3 s, saying what was sent, then leaves | Leaves at once |
| Agents on another machine | Cards show; replying is on if the check below passes | Open only |
| Keys | Signal's six, unchanged. ⌘J still jumps to the agent. Cards are answered by click; the reply field takes typing once clicked. A your-turn card has Clear and Open buttons (the mockup had a line of key hints) | Answer cards from the keyboard without leaving the terminal |
| Light twin | Yes: the Paper palette (red and blue on warm white) | Dark only |
| Tab bar, status bar, Files, Shots | Signal's, recolored. The status bar's block reads "3 on the docket · ⌘J" | Drop the bars |
| Type | Geist with Signal's bundled SemiBold and Bold; Geist Mono for commands and queue numbers | A different UI font |

## Intent

Signal tells Aaron which agent needs him. It doesn't say what the agent wants, so every answer costs a switch to that space and back. About a third of what he types to agents is a short go-ahead ("yes", "proceed", "merge it").

Docket keeps Signal's answer to "who" and adds "what", with the reply in the same place.

The mockups Aaron chose from are a private canvas (four boards: the window, the three palettes, the six card states, the three shapes). Build from the window board and the card-states board.

## Goals

1. Each waiting agent shows its question, or the end of its last message, without opening its terminal.
2. A short answer goes out from the card: one click for a yes or no, a typed line for a finished agent.
3. Nothing is ever sent on a guess. If the layout can't tell what a key would do, it offers Open.
4. Same waiting rules as Signal, and the same agents waiting when you switch layouts.
5. Unmistakably not Signal at a glance.

## Non-goals

- Changing Index or Signal.
- Showing reviews, verdicts or pull request state (that was Verdict).
- Notifications or a Dock badge (that was Beacon; it can be added to any layout later).
- Fixing agents that report no status because they were started by typing in a shell. Docket shows them as Signal does: no block.
- Answering from the keyboard without touching the mouse. Later, if the cards prove themselves.

## Anti-goals

- A one-click "always allow". Standing permissions are given in the terminal, where the whole prompt is visible.
- A reply box under half a question.
- A third status color, or coral or blue used for anything but their one job.
- Anything real in the repo: demo names only in the preview, tests and fixtures.

## What it looks like

Dark values given (Carbon); the light twin maps the same roles to Paper.

| Role | Dark | Light |
|---|---|---|
| Terminal ground | `#0f0f11` | `#faf8f3` |
| Sidebar and bars | `#151518` | `#f0ede5` |
| Card | `#1e1e23` | `#ffffff` |
| Neutral block, buttons | `#2a2a31` | `#e2ddd0` |
| Line | `#2f2f37` | `#d6d0c0` |
| Text / secondary | `#f2f2f3` / `#a5a5ae` | `#1a1814` / `#5c574c` |
| Needs you (`accent`, `blocked`, `done`) | `#ff6a45`, text `#1a0b06` | `#c8321e`, text white |
| Working (`working`) | `#7fa8ff`, text `#0a1226` | `#1d4ed8`, text white |

**Sidebar, 360 px**, top to bottom:

1. Top strip, 32 px, window-drag.
2. Three counters, as Signal: "NEED YOU" (coral), "WORKING" (blue), "IDLE" (neutral).
3. **The docket.** A caps label, then one card per waiting agent in the order ⌘J visits them (asks first, each followed by its asking helpers, then your-turn ones). Cards are 6 px apart, radius 8.
4. **Everything else,** grouped by machine as Signal: 32 px rows, a blue "WORKING 6M" block or a gray "Idle 5h".
5. Footer, as Signal.

**A card:** a header row (queue number in coral mono, the space's name, age, then the status block "ASKS" or "YOUR TURN"), the question, and the reply. The card for the focused agent has a 1.5 px outline in the text color.

| State | Shows | Reply |
|---|---|---|
| Asks | The question from Herdr's status ("Allow this command?"), and the command in a mono box | "Yes, once", "No", and "N more in terminal" when the agent offers more |
| Your turn | The end of the agent's last message, up to four lines | A text field and Send. ⇧⌘J clears the card with no reply |
| A helper asks | As Asks, named "api › reviewer", filed right after its parent | As Asks |
| Long question | The first four lines and "Show all N lines" | Held back until expanded |
| Can't read the screen | "This agent is waiting, but Docket couldn't find its question." | Open only |
| Just answered | What was sent, and to which question; the block turns blue | None. Leaves after about 3 s |

Clicking a card's header opens that agent, as a Signal row does.

**Tab bar, terminal, status bar, right-hand panel:** Signal's, in Carbon.

## Behavior

- **What waits on you** is Signal's rule, unchanged, read from and written to the same record.
- **Reading the question.** Read once when an agent starts waiting, and again when its status changes. Never on a timer.
  - Asks, any agent: the status's `msg` ("Approve Bash: …", "Trust this folder?"). It is cut at about 80 characters, so read the full command and the choices from the screen (`hc read`).
  - Your turn, Antigravity: the status's `msg` is its last message.
  - Your turn, Claude Code and Pi: the status says only `done`. Take the last message from the screen. Each needs its own reader.
- **Answering an ask.** Find the cursor line and the line whose text is the wanted choice, press up or down the difference, then enter. Never send a number, and never a bare enter: Claude Code's trust prompt has "No, exit" first and Antigravity's has "Yes" first. If either line can't be found, the card becomes "can't read the screen".
- **Answering a finished agent.** `hc send <terminal> <text>`, with no `--if idle` (a finished agent is `done`, and that guard refuses it). Refuse in the layout when the agent is working or blocked.
- **After sending,** wait for the status to leave `blocked` or `done`. If it hasn't in a few seconds, the card says the answer may not have landed and offers Open.
- **⌘J, ⇧⌘J, Files, Changes, Shots, paste-shot:** as Signal.

## Tested on 2026-12-29

Eight short probes in scratch folders: Claude Code (Haiku), Antigravity (Gemini Neon) and Pi (Astra 6.3), each asked to run a harmless `touch`.

- All three report status when started with `hc run`: `blocked` with a `kind` and `msg`, or `done`.
- Pi never asks. Claude Code in auto mode ran the command without asking. So most cards will be "your turn".
- Key presses answered both kinds of prompt, declining and accepting: enter on Antigravity's command prompt, down then enter on Claude Code's trust prompt.
- A mod's own `hc send` and `hc keys` reach the agent, and the text arrives plain. (Sent from an agent's terminal, `hc send` wraps it in `<hc from="…">`.)
- Antigravity's command prompt has four choices, two of them "always allow".

## Check these first

1. **A mod in a live window, not `herdr-app check`.** The probe ran through `check`, which runs `hc` for real but stops at the first wait.
2. **A text field in the sidebar.** `Input` takes the keyboard on `focus()` and gives it back on `blur()`. Confirm the terminal gets it back after Send and on Esc.
3. **The readers.** Collect five real screens each from Claude Code and Pi at "done" and see whether the last message can be cut out reliably. If not, those cards show Open only and Antigravity alone gets the text.
4. **An agent on another machine:** does `hc read` and `hc send` with a `machine/t7` address behave the same?
5. **A helper's prompt:** does a sub-agent with no pane take keys the same way?

## Built from

- `docket/` in the gallery shape: `layouts/docket.json`, `mods/docket/`, `themes/docket-dark.json` and `docket-light.json`, `keys.json`, `RECIPE.md`, `preview.png`.
- `mods/docket/`: Signal's mod as the starting point. `model.js` and `turns.js` stay byte-identical to Index's (extend the identity test to the third copy). Signal's `tabs.js`, `bar.js`, `pane.js`, `shots.js` and `shots-model.js` carry over with the command names changed.
- New: `sidebar.js` (counters, docket, list), `card.js` (the six states), and three files with no Herdr in them, so Node can test them:
  - `question.js`: from a status and a screen, the question, the choices and where the cursor is.
  - `readers.js`: the last message for Claude Code and for Pi.
  - `answer.js`: from choices, cursor and the wanted choice, the keys to press, or a refusal.
- Fixtures: the prompt screens from the probes, with the paths and account names replaced.
- `install.sh` and `tools/merge_keys.py` need no change. `tests/install.test.sh` and `tests/themes.test.js` gain Docket cases. README: add Docket to the table.

## Watch out

- **The same prompt, opposite defaults.** See "Answering an ask". This is the one mistake that sends the wrong answer.
- **`hc send` presses Enter.** There is no draft state; what's in the field goes.
- **A sent key can't be taken back.** Hence the "just answered" card.
- **`herdr-app check` runs `init()` for real,** including `hc` calls. Guard with `checking()` so a check never answers a live agent.
- **Reading a screen costs an `hc read` per waiting agent.** Do it on status changes only.
- Everything in Signal's "Watch out" still applies: imports can't cross mod folders, key commands reach only shown copies, fonts load at start.

## Done when

- `npm test` passes, including: the three model copies match; `answer.js` gives down-then-enter for Claude Code's trust prompt and enter for Antigravity's, and refuses when the cursor or the choice is missing; `question.js` never offers an "always allow" choice; the themes use coral only for waiting and blue only for working.
- `herdr-app check mods/docket` passes without sending anything. After `layout.switch {"name":"docket"}`, `herdr-app status` shows no errors.
- In a staged window with one agent at a command prompt, one helper at a trust prompt, one finished, two working and two idle:
  - the docket lists three cards in ⌘J order and the counters read 3 / 2 / 2;
  - "Yes, once" lets the command run and "No" declines it, on Claude Code and on Antigravity;
  - a typed reply reaches the finished agent as plain text and it starts working;
  - an answered card says what was sent, then leaves, and the space returns to its machine's list;
  - a screen with no recognizable prompt gives a card with Open only;
  - switching to Signal and back shows the same agents waiting.
- With `appearance` set to `light`, the Paper twin shows and both blocks are readable.
- `./install.sh docket` on a clean Herdr home installs it without touching Index's or Signal's files.
- `RECIPE.md` and `preview.png` match the build, with no real space names, agent titles, hostnames or account names anywhere in the repo.
