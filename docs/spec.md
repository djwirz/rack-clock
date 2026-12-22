# rack-clock: spec

Status: Draft for PR #1 · Date: 2026-12-22 · Owner: Dan · "rack-clock" is a working name.

Source of the product decisions: the shaping note `research/pool-scoreboard-2026-12-22.md` in Dan's build-plan repo (not part of this repo). Anything marked **Assumed** was filled in while writing this spec and is Dan's to confirm; each one is also in §10.

## 1. Problem

Playing 8-ball with a friend and a few people waiting, nobody can keep track of whose turn it is to play, who is on a streak, or how tonight is going between two people. Shot-clock apps show a big countdown and nothing else; scorekeeper apps are league tools or generic counters. This app does the table's bookkeeping: whose game it is, who is next, how tonight stands, and optionally how long a shot has taken.

It is for real use at a real table, so it has to be readable from across the table, usable with one thumb in a dim room, and impossible to get stuck in mid-game.

## 2. Product, as decided

**Device and setup.** One phone, propped on the pool rail, landscape. Open the site and a new session starts. Nothing is saved anywhere but that phone.

**Look.** Dark, forest-green accents. Green balls: solid for one player, striped for the other. Initials sit on the ball where the ball number would be. The ball is plain (neither solid nor striped) until the suit is chosen (see *Start of a game*).

**Start of a game.** The winner of the last game holds the table, so they break. After the break, one UI step picks the suit: who has solids and who has stripes (**assumed:** a "who has solids?" button on the table opens the choice; tapping a player's half answers it and the other gets stripes; see §10.7). The balls then show solid and striped. After that the table needs no interaction until the game ends, except the shot-clock taps when the shot clock is on. The only other control in play is Finish game. The app still does not track pocketed balls.

**Layout (three columns, chess-clock style):**
- *Left and right halves, one per player:* the ball with initials, tonight's racks (games that player has won tonight), and a small win streak ("won 3 in a row").
- *Middle column:* the game number, the game clock, and tonight's head-to-head between the two people playing.
- *Bottom strip (forest-green band):* the queue, as chips of initials. Tap a chip to edit; a plus at the end adds a person; the add/edit sheet offers recently used initials from tonight as chips.

**Game clock.** Runs by itself from the start of each game. Small, in the middle. It is not a shot clock.

**Finish game.** One button, available at any point once a game has started (including before the suit is picked). It asks who won. The loser goes to the back of the queue; the winner stays on their half. Then it asks about the next person in line, one at a time, until someone is up (§5):
- **Up:** plays now, on the loser's half.
- **Circle:** keeps first place in line; the person after them plays now. They are marked circled on their chip. When they are back, they tap their chip.
- **Left:** removed from the queue.

**Menu.** Shot clock: off by default; a settable time (about two minutes). Shot clock on: a plain ring around the active player's ball, no extensions; a player taps their ball to start their ring. 10-second beep: off by default. Keep screen awake: on. New session.

**Scope limits.** Tonight's records only. 8-ball only. No pocketed-ball tracking; the suit is only chosen once per game, to colour the balls. No accounts.

## 3. Non-goals

- Anything that needs a server: sync between phones, shareable session links, accounts (ADR 0002).
- Records that carry over between sessions.
- Other games; shot-clock extensions; league or tournament features.
- Python (§4 says why).

## 4. Stack, and why not Python

A static TypeScript site (ADR 0003), built with Vite, with the rules in a pure core (ADR 0004), state in `localStorage` (ADR 0002), deployed on GitHub Pages (ADR 0005).

Python is not needed. The app is a few hundred lines of rules plus a touch UI, and it has to work on a phone, in a browser, with no signal. Python would mean either a server (a network at the table and, on a free tier, a server that sleeps) or shipping a Python runtime to the phone to run a few hundred lines. Both make the app worse for no gain. Python belongs in a project with a server; this one has none on purpose.

```
 phone browser
 ┌─────────────────────────────────────────────┐
 │ src/ui/    render state, send events         │
 │    │ events            ▲ state                │
 │ src/core/  pure rules: queue, finish, clocks  │
 │    │                                          │
 │ src/store/ save/load one JSON document        │
 │            in localStorage (validated)        │
 └─────────────────────────────────────────────┘
        static files only, served by GitHub Pages
```

## 5. The rules, precisely

This is the part the core implements and tests (ADR 0004). People have an id (not their initials, so two "DW"s can exist) and initials.

**State.** `players`: everyone tonight, each with `id`, `initials`, and a place: `playing` (on the left or right), `waiting` (in the queue), `circled` (in the queue, not playing), `gone` (removed; kept so tonight's results still show). `queue`: ordered ids of `waiting` and `circled` people. `game`: `number`, `startedAt`, the two playing ids, the breaker's id (the previous game's winner), `suit` (none yet, or which half has solids), and a `phase` (`break` until the suit is chosen, then `playing`; `choosing winner` and `choosing next` while finishing). `results`: finished games (`number`, the two ids, the winner, how long it took). `settings`: shot-clock on/off and length, beep, wake lock. `shot`: whose ring is running and since when, or none.

**Derived, never stored:** tonight's racks (wins per person), head-to-head between any two people, a person's current streak, clock readouts.

**Starting.** The first two people added play game 1 (left, then right); later people go to the queue. **Assumed:** in game 1 the left player breaks (nobody has won yet); open question §10. Fewer than two people: the game waits ("add a player").

**Finish game.** Pick the winner. Then:
1. The result is recorded. The winner keeps their half and their streak grows; the loser's streak is zero.
2. The loser goes to the back of the queue.
3. Walk the queue from the front. Each person who is not circled is asked Up, Circle or Left:
   - **Up:** they take the loser's half; the next game starts at once (clock restarts, game number up by one) with the winner to break and the suit not yet chosen. The walk stops.
   - **Circle:** they stay where they are in the queue, marked circled, and the walk goes on to the next person.
   - **Left:** they are removed (`gone`); the walk goes on.
4. **Assumed:** a person who is already circled and has not tapped their chip is skipped without being asked; they stay circled and keep their place.
5. If the walk runs out with nobody up, the game is `waiting for a player` until someone is added or a circled person returns (and is then asked as in 3, at once).
6. **Assumed:** if the loser is the only person in the queue, nobody else is asked: it is a rematch, and the loser is up. (The alternative, asking the loser Up/Circle/Left, is odd.)

**Choosing the suit.** In phase `break`, a button on the table offers the choice of who has solids. Picking one sets `suit`, moves the phase to `playing`, and dismisses the prompt. A mis-pick can be corrected from the table (a swap control) until the game ends. Choosing the suit does not start or stop any clock. Finish game works in either phase; if the game ends before a suit is chosen the balls stay plain and the result is recorded as usual.

**Circled person returns** (taps their chip while the game is on): they stop being circled and are first in line for the *next* game. The game in progress is not touched. At the next Finish game they are asked like anyone else in the queue.

**Edit and add.** Tap a chip: edit initials, or remove. Tap plus: add initials, to the back of the queue (people are usually added after losing). **Assumed:** initials are one to three letters, uppercase, not unique. Recent initials are tonight's, most recent first, excluding people already waiting or playing.

**Shot clock** (only when on in the menu). Apart from this, the table takes no taps during play. A player taps their ball: their ring starts and fills down over the set time. Tapping the other ball ends that turn and starts the other's ring, like a chess clock. The 10-second beep (if on) sounds when 10 seconds remain. At zero the ring stays empty and red; nothing else happens, no forfeit, no extension. **Assumed**, §10.

**Game clock.** Shown as minutes and seconds from `startedAt`. Derived from timestamps, so a sleeping or throttled phone loses nothing.

**New session.** Asks to confirm, then clears everything, including saved state.

## 6. Phone realities

- **Orientation:** web pages cannot reliably lock rotation (iOS Safari does not allow it). In portrait the app shows a "turn your phone" screen and keeps the session.
- **Screen awake:** the Screen Wake Lock API, requested after a tap and re-requested when the page becomes visible again. If the browser lacks it, the menu says so rather than pretending.
- **Sound:** browsers only allow audio after a tap. The audio context is unlocked on the first tap (starting a ring is one), and the menu's beep toggle plays a test beep.
- **Touch:** the phone sits on the rail where palms and sleeves land. Finish game and New session each need a deliberate action (spec §10). Taps on a half only matter when the shot clock is on.
- **Visibility:** a phone across a table is far smaller than a clock. Initials, ring and the clock must be readable at arm's length, and the first real test is Dan's phone on a real rail (§10).
- **Storage:** iOS clears storage for sites unused for a while; tonight-only records make that fine.

## 7. Screens

1. **Table** (the only main screen): the three columns and the queue strip.
2. **Suit choice:** a "who has solids?" button on the table, which opens the two halves as answers and disappears once answered.
3. **Add/edit sheet:** initials field, recent initials as chips, remove.
4. **Finish game:** a sheet that asks who won, then asks Up, Circle or Left for each next person.
5. **Menu:** shot clock (on/off, time), beep, keep awake, New session, build id.

Mockups were drawn in the shaping chat and are not in the repo; slice 1 turns them into the first deployed screen.

## 8. Quality, and observability with no server

- **Tests:** ADR 0004: example and property tests on the core, wiring tests on the UI, one end-to-end test on a landscape phone viewport.
- **CI on every PR:** lint, types (the core without DOM types), tests, build, a bundle-size budget, gitleaks. Merging to `main` deploys (ADR 0005).
- **Observability.** There is no server and no analytics, on purpose (privacy, and it keeps the app static). What is watched instead: CI history, the size budget, an automated page-quality check (Lighthouse CI or similar) on each PR, and a build id (commit hash) shown in the menu so any bug report names its build. **Assumed:** this meets "observability" for a no-server app; a privacy-friendly page counter is an open question (§10).
- **Accessibility:** labels on every control, thumb-sized targets, contrast checked on the dark theme, reduced-motion respected for ring animation.
- **Saved-state safety:** versioned, validated on load, a bad document starts a new session instead of crashing.

## 9. Slice plan

Prototype first, so Dan can use it at a table early. One thin end-to-end slice per PR; each slice starts in plan mode. The estimate is in words: slices 1 and 2 are a couple of focused sessions together; 3 and 4 are about as much again, with phone behaviour (audio, wake lock, offline) the fiddly part; slice 5 is small; slice 6 spans two repos and is several sessions on its own. Everything before slice 6 is a few sessions in total, more honestly than the research note's "a few", because the offline and test work is counted.

0. **This PR:** artifact spec, spec, ADRs 0001 to 0005, scaffolding (CLAUDE.md, README, PR template, `.gitignore`, gitleaks config). No code.
1. **Skeleton, pipeline, first screen.** Vite and TypeScript project, CI (lint, types, tests, build, gitleaks), deploy to GitHub Pages, branch protection for `main`. The table screen in landscape from fixed data. The core's types and the first rule (record a finished game; derived racks, head-to-head and streak) with its tests. *Done when* the URL opens on Dan's phone.
2. **Playable prototype.** Queue strip, add/edit sheet with recent initials, break and suit choice, the Finish game flow with Up/Circle/Left, circled-return, game clock, `localStorage` save and load, and the property tests. *Done when* Dan runs a real evening on it. This is the prototype.
3. **Menu and clocks.** Settings, shot-clock ring, 10-second beep, keep awake, New session, build id. Audio unlock and wake-lock fallbacks.
4. **Installable, offline, checked.** Manifest and service worker (update-safe), portrait "turn your phone" screen, accessibility pass, end-to-end test on a phone viewport, page-quality check in CI, size budget.
5. **Case study and polish.** What was built, how AI was used, what went wrong, what Dan changed after using it. Fixes from real evenings.
6. **Factor out into parts-bin.** Dan's goal after the prototype. Because the core is separate (ADR 0004) and the UI is meant to be web components (ADR 0003), this is moving pieces, not rewriting. Candidates: the *ball* (solid or stripe, initials), the *queue chip strip* with the circled marker, the *ring* (a countdown ring, which parts-bin's countdown piece may already cover), the *bottom sheet*, and a dark-green theme. Each goes through parts-bin's own brief → prototype → adopted funnel as PRs in that repo, then a PR here swaps the local pieces for the released package. Likely needs a parts-bin ADR for the theme. The pure core stays in this repo.

Cut order if time runs short: 5 before 4's page-quality check, which goes before the offline part of 4. Never cut: the core's tests, saved-state validation, the deploy.

## 10. Open questions (for Dan)

Each has a default so the work isn't blocked; the default is what the spec above says.

1. **Circled and still away at the next Finish game:** skipped silently, stays circled (default), or asked again? Shaping said a returning circled person is first for the next game; it did not say what happens if they're not back.
2. **Loser alone in line:** automatic rematch (default), or ask them anyway?
3. **Mis-taps.** Choosing the wrong winner is likely at a table. Options: an *undo last game* in the menu (recommended; the core's state makes it cheap), a confirm step on every finish, or neither.
4. **Remove or replace a player who is mid-game** (someone has to leave while playing): not covered by the decisions. Suggested: tap their ball when the shot clock is off, or a menu action. Needs a decision before slice 2.
5. **Initials rules:** one to three letters, duplicates allowed (default), or must be unique tonight?
6. **Shot clock at zero:** stays empty and red, nothing else (default); or a beep, or a nudge? Tapping the opponent's ball ends your turn (default), or is there a separate "end turn"?
7. **Suit choice:** is "suit" here solids/stripes (assumed)? Who answers, and how: tap the half that has solids (default)? Does the prompt appear on its own after the break, or sit as a button until someone taps it (default: a button on the table, no auto pop-up, so it never covers a shot)? Should the shot clock's first ring wait until the suit is chosen?
7b. **Who breaks game 1:** the left player (default), or a lag, or a coin-flip button?
8. **UI layer:** plain TypeScript for the prototype and Lit later, or Lit from slice 1 so pieces move to parts-bin unchanged? Recommended: Lit from slice 1, since the factor-out is the stated goal. Not settled in ADR 0003.
9. **Name and URL.** The deploy URL carries the repo name (ADR 0005). Rename before slice 1, or accept it?
10. **Observability.** No analytics (default), or a privacy-friendly counter to see whether strangers use it?
11. **Which phones** are the test devices (iOS Safari, Android Chrome, both)? Wake lock and audio differ.
12. **Licence:** MIT, copied from token-keeper (default).
13. **Branch protection and CI checks.** Same rules as token-keeper's ruleset, set up in slice 1 after the repo exists.
