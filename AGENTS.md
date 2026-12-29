# herdr-layouts

Instructions and memory for any agent working in this repo. Each layout's `RECIPE.md` says how it works; `plans/` holds the design docs.

## Conventions

- This repo is public. Previews, tests, fixtures and docs use demo names only: no real space names, agent titles, hostnames, paths or account names.

## Lessons

- Test a layout against real agents in a staged window before review (Index's recipe says how to stage one). Docket's hand-written fixtures passed while real screens broke its reader three times: a narrow terminal wraps choices, Pi separates turns only by blank lines, and a long message hid its question.
- Anything that sends keys or text to a live agent gets a different-model review before merge. Docket's first version had seven ways to answer the wrong prompt with every test green.

## Where we left off

Docket merged 2026-12-29 (#2) and is installed on one machine, not switched to there. Not yet tried on a real agent:

- declining a command from a card;
- the keyboard returning to the terminal after Send;
- a helper agent's prompt;
- an agent on another machine;
- Claude Code's command prompt in a live window (its real screen is a fixture and parses in tests).
