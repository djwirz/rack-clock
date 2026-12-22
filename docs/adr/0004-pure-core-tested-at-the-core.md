# ADR-0004: A pure core for the queue and game logic, tested at the core

- Status: accepted
- Date: 2026-12-22

## Context
The part of this app that can be wrong in a way that matters is the rules for who plays next: winner stays, loser goes to the back, the next person is asked Up, Circle or Left, a circled person keeps their place but does not play, a circled person returning mid-game is first for the next game, not the current one. Mistakes show up at the table, mid-game, with friends waiting. The UI is a thin layer over that, and parts of it will later move to parts-bin.

## Options considered
1. **Pure core plus thin UI.** All rules in functions with no DOM, no clock and no storage: `(state, event, now) => state`. Test the functions directly. Time and ids are arguments, so tests are exact and fast.
2. **Rules inside the UI components.** Quicker to start; testable only through the browser, and not reusable.
3. **A state-machine library** (XState or similar). Gives a visual model and enforced states; adds a dependency and a way of working for roughly a dozen events.

## Decision
Option 1. `src/core/` is pure TypeScript with no DOM, no `Date.now()`, no `localStorage`, no randomness; its tsconfig omits the DOM types so a slip fails the typecheck. `src/ui/` renders state and sends events. Saving and loading is a separate small module that serialises core state and validates it on load.

Tests, in order of value:
- **Example tests** for each rule in spec §5, including the edge cases (empty queue, everyone circled, circled person returns mid-game, loser alone in line, winner gives up the table, undo).
- **Property tests** (fast-check or similar) on random event sequences: every person is in exactly one place (playing, waiting, circled, or removed); no circled person ever plays; the loser of a game is never a current player until after the next game; head-to-head counts add up to the games played; saved-then-loaded state equals the state.
- **UI tests** only for wiring: a tap sends the expected event; the finish-game prompt shows the next person.
- **One end-to-end test** on a landscape phone viewport (Playwright) once the prototype exists, covering a full evening's happy path.

## Why
Putting the rules where they can be tested without a browser turns the risky part into the best-tested part, for little cost. The same boundary is what makes the UI pieces movable into parts-bin later without dragging rules along.

## Consequences
- Every rule change starts with a failing core test.
- Clocks are values derived from timestamps passed in (`startedAt`, `now`), not counters ticking in state, so sleeping or throttled phones do not lose time.
- The core's state is plain data, and it keeps the state from before the last finished game so undo is a restore, not a reverse calculation. A future shareable session stays possible but is not promised.
- A small mapping layer is needed between core state and what the UI shows (ball, chip, ring). It lives in the core as pure view-model functions, so it is tested too.
- Revisit the library question if the number of states grows well past a dozen.
