# Artifact spec: rack-clock

Filled from the kit's `templates/artifact-spec.md` before anything is built. Draft for PR #1, 2026-12-22. "rack-clock" is a working name.

## One line
A phone-on-the-rail scoreboard for 8-ball: chess-clock layout, a winner-stays-on queue, tonight's head-to-head, and an optional shot-clock ring, as a static web app that needs no account and no server.

## What it exercises
**TypeScript, a pure and well-tested state machine, mobile-first UI in landscape, browser device APIs (wake lock, audio, installable offline app), static deploy and CI, and later a factor-out into a shared design system (parts-bin).**
This list is a result of the design, not a target for it. No skills score gates any slice.

## Problem and users
- **Who has the problem:** Dan and a friend at a pool table, plus whoever else is waiting for a game.
- **What they do today:** remember the score and the queue; if a clock is wanted, a separate shot-clock app with a big countdown number. The scorekeeper apps found in a short search are league tools or generic counters; none was seen with a winner-stays-on queue in a chess-clock layout (a short search, not a market survey).
- **Why it matters:** it is for real use at the table, so dead simple beats clever. It also gives Dan a small, finished, deployed project with real logic in it.

## Scope
- **Must have:**
  - Landscape chess-clock layout: two halves with a green ball and initials, tonight's racks, small win streak; middle column with game number, game clock (runs by itself) and tonight's head-to-head; bottom queue strip.
  - Start of game: the previous winner breaks; one step picks who has solids and who has stripes, then no more interaction until the game ends (except shot-clock taps when it is on).
  - Queue of initials chips: tap a chip to edit, plus at the end to add, recently used initials offered as chips.
  - Finish game: who won (loser to the back), then Up, Circle or Left for each next person in line.
  - Menu: shot clock (off by default, settable time, about two minutes), 10-second beep (off by default), keep screen awake (on), New session.
  - Tonight-only records kept on the phone; opening the site starts a session; nothing carries over.
  - Deployed on a free static host; tests and CI.
- **Nice to have:**
  - Installable and works offline.
  - Undo for the last finished game.
  - A short case study of how it was built.
- **Non-goals (on purpose):**
  - Accounts, a server, sync between phones or shareable session links.
  - All-time records or anything that carries over between sessions.
  - Games other than 8-ball; tracking pocketed balls.
  - Shot-clock extensions.
  - League or tournament management.
  - A Python backend (spec §4).

## Success metric
- Dan uses it at a real table for a whole evening without opening the code: queue, finish game and clocks behave as described, and nothing needs fixing mid-game.
- A stranger can open the deployed URL on a phone and start a session with no instructions.
- Hard to measure beyond that, and there is no analytics on purpose (spec §8).

## Constraints
- **Time:** a handful of focused sessions for the prototype, more for the polish and the parts-bin step. Honest estimate in spec §9.
- **Budget:** nothing. Free hosting, free CI, no paid services.
- **Data:** only initials typed on the phone, stored on the phone. No private data, no employer data.
- **Privacy:** no network calls at run time, no analytics, no cookies.
- **Devices:** a phone in landscape, propped on a rail. iOS Safari and Android Chrome. Wake lock and audio rules differ between them (spec §6).

## Quality plan
- **Tests:** unit and property tests on the pure core (queue, finish game, circle, head-to-head, streaks, clocks, saved-state loading); a few UI tests; one end-to-end test on a landscape phone viewport.
- **Evals:** none; there is no AI feature.
- **Observability:** there is no server, so there are no logs to watch. What can be watched is CI results, bundle size against a budget, an automated page-quality check on each PR, and a build id shown in the menu so a bug report says which build it came from. See spec §8.
- **Accessibility and performance:** readable from arm's length and across a table, touch targets sized for a thumb, a screen-reader label on every control, no motion that cannot be turned off. A small bundle that loads fast on a bad connection.
- **Security basics:** no secrets, no backend, no third-party scripts. gitleaks in CI. Saved state is validated when loaded.
- **CI/CD:** every PR runs lint, types, tests, build and gitleaks; merging to `main` deploys to the static host (ADR 0005).

## Depth target
Current rung: 0 · Target rung: 3 (engineered): deployed, tests and CI, ADRs, observability.

## Build stack (in order)
1. The pure core in TypeScript, with its tests (ADRs 0003, 0004).
2. Vite, and a thin UI that renders core state (ADR 0003).
3. Static deploy on GitHub Pages from CI (ADR 0005).
4. Device features: wake lock, audio, installable offline app.
5. Reusable UI pieces moved into parts-bin (spec §9, slice 6).
