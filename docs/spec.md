# rack-clock: spec

Status: Draft for PR #1 · Date: 2026-12-22 · Owner: Dan · "rack-clock" is a working name.

Source of the product decisions: the shaping note `research/pool-scoreboard-2026-12-22.md` in Dan's build-plan repo (not part of this repo). Anything marked **Assumed** was filled in while writing this spec and is Dan's to confirm; each one is also in §10.

## 1. Problem

Playing 8-ball with a friend and a few people waiting, nobody can keep track of whose turn it is to play, who is on a streak, or how tonight is going between two people. Shot-clock apps show a big countdown and nothing else; scorekeeper apps are league tools or generic counters. This app does the table's bookkeeping: whose game it is, who is next, how tonight stands, and optionally how long a shot has taken.

It is for real use at a real table, so it has to be readable from across the table, usable with one thumb in a dim room, and impossible to get stuck in mid-game.

## 2. Product, as decided

**Device and setup.** One phone, propped on the pool rail, landscape. Open the site and a new session starts. Nothing is saved anywhere but that phone.

**Look.** Dark, forest-green accents. Green balls: solid for one player, striped for the other. Initials sit on the ball where the ball number would be. Names are usually initials or a first name, so the ball text shrinks to fit; the ball is plain (neither solid nor striped) until the suit is chosen (see *Start of a game*).

**Start of a game.** One screen, the table itself. The winner of the last game holds the table, so they break (in game 1, the first name on the list, on the left; if the winner gave up the table, the loser breaks). The screen says "DW breaks", the game clock is already running, and the suit is chosen on that same screen: the two balls are plain, with the hint "tap the player who has solids" (**assumed** way to pick; the other player gets stripes). Once chosen, the balls show solid and striped and the hint goes. After that the table needs no interaction until the game ends, except the shot-clock taps when the shot clock is on. The only other control in play is Finish game. The app still does not track pocketed balls.

**Layout (three columns, chess-clock style):**
- *Left and right halves, one per player:* the ball with initials, tonight's racks (games that player has won tonight), and a small win streak ("won 3 in a row").
- *Middle column:* the game number, the game clock, and tonight's head-to-head between the two people playing.
- *Menu (top right):* settings and **Undo last game** (§5).
- *Bottom strip (forest-green band):* the queue, as chips of initials. Tap a chip to edit; a plus at the end adds a person; the add/edit sheet offers recently used initials from tonight as chips.

**Game clock.** Runs by itself from the start of each game. Small, in the middle. It is not a shot clock.

**Finish game.** One button, available at any point once a game has started (including before the suit is picked). It asks who won. The loser goes to the back of the queue; the winner stays on their half. Two checkboxes sit on the same question. **Loser is back in line** (ticked by default): untick it if the loser is done for the night, and they are removed instead of going to the back. **Winner leaves** (unticked): for the rare time someone leaves on a win; the win still counts, the winner is not put back on the list, and the loser stays on and breaks. (Ticking it hides the other box, since the loser stays.) Then it asks about the next person in line, one at a time, until someone is up (§5):
- **Up:** plays now, on the loser's half.
- **Circle:** keeps first place in line; the person after them plays now. They are marked circled on their chip. When they are back, they tap their chip.
- **Left:** removed from the queue.

**Menu.** Shot clock: off by default; a settable time (about two minutes). Shot clock on: a plain ring around the active player's ball, no extensions; a player taps their ball to start their ring. 10-second beep: off by default. Keep screen awake: on. New session.

**Scope limits.** Tonight's records only. 8-ball only. No pocketed-ball tracking; the suit is only chosen once per game, to colour the balls. No accounts. (Casual mode only: tournaments add an optional match mode, §12.)

## 3. Non-goals

- In casual mode, anything that needs a server: live sync between phones, accounts (ADR 0002). Moving a session once, inside a link, is in scope (ADR 0007). Match mode may report to a tournament backend, optional and behind sign-in (ADR 0010, §12).
- Records that carry over between sessions.
- Other games (9-ball comes later, as a setting of the match, not now); shot-clock extensions; handicaps; chip tournaments and Calcutta auctions.
- Running tournaments inside this app. Tournaments are a separate system (§12); the clock only plays a match and reports it.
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

**Starting.** The first two people added play game 1 (left, then right); later people go to the queue. In game 1 the first name on the list is on the left and breaks (decided with Dan). Fewer than two people: the game waits ("add a player").

**Finish game.** Pick the winner; **Loser is back in line** is ticked and **Winner leaves** is unticked unless changed. Then:
1. The result is recorded (with whether the winner left). The winner's racks and streak grow; the loser's streak is zero. Racks and streaks are derived from results, so a win is never erased by the winner leaving.
2. Normally the loser goes to the back of the queue (or is marked `gone` if "Loser is back in line" is unticked) and the winner keeps their half. If the winner left, the winner is marked `gone`, the loser keeps their half and breaks, and the other half is filled from the queue. Anyone who left can be added again with the plus, as a new person on the list.

3. Walk the queue from the front. Each person in the queue, circled or not, is asked Up, Circle or Left:
   - **Up:** they take the other half (the one the person sent to the back just left); the next game starts at once (clock restarts, game number up by one) with the holder to break (the winner, or the loser if the winner left) and the suit not yet chosen. The walk stops.
   - **Circle:** they stay where they are in the queue, marked circled, and the walk goes on to the next person.
   - **Left:** they are removed (`gone`); the walk goes on.
4. A circled person is asked exactly like anyone else, in queue order: Up, Circle or Left. Circled is a marker on the chip, not a different kind of person in the walk. (Decided with Dan, 2026-12-22.)
5. If the walk runs out with nobody up, the game is `waiting for a player` until someone is added or a circled person returns (and is then asked as in 3, at once).
6. **Assumed:** if the person who went to the back is the only one in the queue, nobody else is asked: it is a rematch and they are up. If the queue is empty (nobody rejoined), the game waits for a player (5).

**Choosing the suit.** In phase `break`, tapping a player's half says that player has solids; the other has stripes. That sets `suit` and moves the phase to `playing`. A mis-pick can be corrected by tapping the other half until the game ends (**assumed**). Choosing the suit does not start or stop any clock. Finish game works in either phase; if the game ends before a suit is chosen the balls stay plain and the result is recorded as usual.

**Circled person returns** (taps their chip while the game is on): they stop being circled and are first in line for the *next* game. The game in progress is not touched. At the next Finish game they are asked like anyone else in the queue, and since a circled person keeps first place, they are asked first.

**Undo.** Menu, **Undo last game**: puts the table back as it was before the last Finish game, including the queue, the result list, the break and the clock (the clock restarts the game from the time it had). One level, the most recent finish only. It also covers a wrong pick of winner. **Assumed:** one level is enough; §10. The core keeps the previous state for this (ADR 0004).

**Moving a session.** Menu, **Move session to another phone**: a QR code and a Share/Copy link carry the session (names, line, results, the table, the game clock as time played; not the undo snapshot) in the `#` part of the app's address (ADR 0007). Opening such a link shows what it holds and asks before replacing this phone's session; a link that does not check out changes nothing. Sharing is a copy: **Clear this phone** is offered after, with a confirm, because there is no way to know the other phone opened it. The time between sending and opening does not count on the game clock.

**Leaving mid-game.** Not handled on purpose: if someone has to go, the game is simply finished with a winner. (Decided with Dan.)

**Edit and add.** Tap a chip: edit the name, or remove. Tap plus: add a name, to the back of the queue. **Decided:** a name is up to 20 visible characters (usually initials or a first name), kept as typed except for one cleaning rule, `cleanName` in `src/core/names.ts`: Unicode NFC; hidden, control and direction-changing characters removed (so a name cannot flip the text around it); runs of spaces collapsed; at least one visible character; cut at 20 characters as a person sees them, so an emoji, a flag or a letter with accents counts once and is never split, and a pile of combining marks is bounded at 80 code units. Any script works; duplicates are allowed because people have ids. Ball and chip text shrink to fit, and a chip cuts long names short. Recent initials are tonight's, most recent first, excluding people already waiting or playing.

**Shot clock** (only when on in the menu). Apart from this, the table takes no taps during play. A player taps their ball: their ring starts and fills down over the set time. Tapping the other ball ends that turn and starts the other's ring, like a chess clock. The 10-second beep (if on) sounds when 10 seconds remain. At zero the ring goes empty with a red glow; nothing else happens, no forfeit, no extension, no sound. The point is to put the time in people's heads (decided with Dan).

**Game clock.** Shown as minutes and seconds from `startedAt`. Derived from timestamps, so a sleeping or throttled phone loses nothing.

**New session.** Asks to confirm, then clears everything, including saved state.

## 6. Phone realities

- **iOS Safari is the priority device.** Android is best effort. iOS drives these choices: no orientation lock, audio only after a tap, Screen Wake Lock needs a recent iOS (16.4 or later) and has been unreliable in home-screen apps, so slice 5 has no workaround for home-screen installs and needs a real-phone check. Safari may also clear storage for a site not opened in a while, and adding the site to the home screen helps.
- **Orientation:** web pages cannot reliably lock rotation (iOS Safari does not allow it). Landscape on the rail is the main layout, but Dan expects names to be added with the phone upright, so portrait is designed, not blocked (slice 6, built): the balls sit side by side with the clock, record and Finish game under them, the line wraps over several rows and scrolls inside itself when long, and sheets dock to the bottom (the name sheet to the top, clear of the keyboard). It is pure CSS (`@media (orientation: portrait)`). The media script fails if the page scrolls at 390x844, 320x568, 844x390 or 568x320.
- **Screen awake:** the Screen Wake Lock API, requested after a tap and re-requested when the page becomes visible again. If the browser lacks it, the menu says so rather than pretending.
- **Sound:** browsers only allow audio after a tap. The audio context is unlocked on the first tap (starting a ring is one), and the menu's beep toggle plays a test beep.
- **Touch:** the phone sits on the rail where palms and sleeves land. Finish game and New session each need a deliberate action (spec §10). Taps on a half only matter when the shot clock is on.
- **Visibility:** a phone across a table is far smaller than a clock. Initials, ring and the clock must be readable at arm's length, and the first real test is Dan's phone on a real rail (§10).
- **Storage:** iOS clears storage for sites unused for a while; tonight-only records make that fine.

## 7. Screens

1. **Table** (the only main screen): the three columns and the queue strip. The break and the suit choice happen here, not on another screen.
2. **Add/edit sheet:** initials field, recent initials as chips, remove.
3. **Finish game:** a sheet that asks who won, then asks Up, Circle or Left for each next person.
4. **Menu:** shot clock (on/off, time), beep, keep awake, New session, build id.

Mockups were drawn in the shaping chat and are not in the repo; slice 1 turns them into the first deployed screen.

## 8. Quality, and observability with no server

- **Tests:** ADR 0004: example and property tests on the core, wiring tests on the UI, one end-to-end test on a landscape phone viewport.
- **CI on every PR:** lint, types (the core without DOM types), tests, build, a bundle-size budget, gitleaks. Merging to `main` deploys (ADR 0005).
- **Observability.** There is no server and no analytics, on purpose (privacy, and it keeps the app static). What is watched instead: CI history, the size budget, an automated page-quality check (Lighthouse CI or similar) on each PR, and a build id (commit hash) shown in the menu so any bug report names its build. **Assumed:** this meets "observability" for a no-server app; a privacy-friendly page counter is an open question (§10).
- **Accessibility:** labels on every control, thumb-sized targets, contrast checked on the dark theme, reduced-motion respected for ring animation.
- **Saved-state safety:** versioned, validated on load, a bad document starts a new session instead of crashing.

## 9. Slice plan

**Priority: a fast prototype first, then move things into parts-bin.** Dan wants to use it at a table early, so the first slice is a playable, deployed prototype, and anything that doesn't make that happen waits. One thin end-to-end slice per PR; each starts in plan mode. Estimate in words: slices 1 and 2 are a couple of focused sessions each, slice 1 the larger; 3 is smaller but fiddly in a different way (scripted capture); 4 is a session (the link codec and two sheets); 5 to 7 are about a session each, with phone behaviour (audio, wake lock, offline) the fiddly part; slice 9 spans two repos and is several sessions on its own.

0. **This PR:** artifact spec, spec, ADRs 0001 to 0007, mockups, scaffolding (CLAUDE.md, README, PR template, `.gitignore`, gitleaks config). No code.
1. **Playable prototype, deployed.** *(Built in the slice 1 PR; the walk lives in `src/core/reduce.ts`, not a separate `walk.ts`.)* Vite, TypeScript, Lit (ADR 0003). The core with tests for the main flow: add people, break, suit choice, finish game with Up, Circle and Left, circled return, derived racks, head-to-head and streak. Table screen, queue strip, add/edit sheet with recent initials, game clock, `localStorage` save and load. Minimal CI (lint, types, tests, build, gitleaks) and deploy to GitHub Pages. Branch protection for `main` once the repo exists. *Done when* Dan runs a real evening on the deployed URL.
2. **Rules complete and hardened.** Undo last game, winner leaves, property tests on random event sequences, validation of saved state, the remaining edge cases in §5. *(Built in the slice 2 PR. Undo restores the table from before Finish game and keeps people added or renamed since.)*
3. **Demo media.** *(Built: `scripts/media.ts`, `pnpm media`; frame capture with a paused fake clock, so a run is repeatable on one machine.)* A scripted "standard game" run (fixed clock, fixed initials) that records the screenshots and the GIFs the README shows; `pnpm media` regenerates them; CI runs the script on every PR so it can't rot, and a PR that changes the look commits fresh media (PR template checkbox). See ADR 0006.
4. **Move a session to another phone.** The menu's "Move session to another phone" shows a QR code and a share/copy link that carry the whole session in the link's # part (no server; ADR 0007); opening such a link asks before it replaces anything, and "Clear this phone" is offered afterwards. Names are cleaned by one rule, `cleanName`, so any script or emoji survives the trip. Media refreshed, with Dan's initials (DJW, RK, AV, Scott).
5. **Menu and clocks.** *(Built: device settings apart from the session, ADR 0008; the ring is session state.)* Settings, shot-clock ring, 10-second beep, keep awake, New session, build id. Audio unlock and wake-lock fallbacks. Media refreshed.
6. **Portrait layout.** *(Built: the layout chosen with Dan is balls side by side, the line as a wrapping list.)* Dan: adding names will often happen with the phone upright, so portrait gets its own design instead of the three columns squeezed (spec §6): the same screen stacked, balls above and below or side by side with the clock between, the queue strip and the sheets sized for a thumb. Landscape stays the on-the-rail layout. Plan it with Dan first; it replaces the "turn your phone" idea.
7. **Installable, offline, checked.** *(Built, ADR 0009; no Lighthouse, axe and a size budget instead.)* Manifest and service worker (update-safe), accessibility pass, end-to-end test on a phone viewport (it can share the media script), page-quality check in CI, size budget.
T1. **Match mode in the clock, no backend.** *(Built, 2026-12-23; ADR 0011.)* A quick match typed on the phone, scored per rack with `@djwirzz/pool-match`, a provisional result, undo, saved separately from the casual session. Next: the tournament app and the clock's sync, in other repos.
8. **Case study and polish.** *(Case study built 2026-12-29 as `/guide/case-study/`; the polish, "fixes from real evenings", waits for a real evening. Moved after tournaments and slice 9, 2026-12-26.)* What was built, how AI was used, what went wrong, what Dan changed after using it. Fixes from real evenings.
9. **Factor out into parts-bin.** *(Moved ahead of further tournament work, 2026-12-26, reversing 2026-12-23; ADR 0013.)* Dan's stated goal after the prototype: most of the UI moves into `@djwirzz/components`, keeping today's look. Because the core is separate (ADR 0004) and the UI is web components (ADR 0003), this is moving pieces, not rewriting; the pure core stays here. What maps: existing parts-bin pieces `pb-switch`, `pb-amount-stepper`, `pb-button` (needs a large size), `pb-sheet` (needs top and orientation placement), `pb-field` (needs a hidden label, autocapitalize, focus), `pb-confirm-button` and `pb-invite-link` (share sheet; the QR stays here); new briefs `pb-ball`, `pb-chip` with a chip strip, `pb-choice-group`, `pb-checkbox`; the shot-clock ring on `pb-dial` after a spike (a new `pb-ring` if it does not fit); a new dark-only `felt-night` theme with a parts-bin ADR (0015), not an extension of `crapless`. Each piece goes through parts-bin's brief, canvas, build funnel as PRs in that repo, then one adoption PR here swaps the local piece for the released package, with media regenerated. Order: 9a theme; 9b menu (switch, stepper, button; needs no new brief); 9c sheets; 9d ball and ring; 9e queue and name sheet; 9f match screens (last, so they do not collide with sync work); 9g share sheet and cleanup. Stays here: the table layout, game clock, scores, audio and wake lock.

Slice 1 stays small by keeping to what an evening needs; the order of 2 to 8 can change after Dan has used the prototype. Cut order if time runs short: 8, then the offline part of 7, then 3. Never cut: the core's tests, saved-state validation, the deploy.

## 10. Decisions and open questions

### Decided with Dan (2026-12-23): tournaments
The detail is in §12 and ADR 0010 (see its revision note); the shape is: async tournaments for a friend group, played on the clock, kept in a separate system. Singles 8-ball first, 9-ball later; no handicaps; standard formats only; the director can fix anything; per-rack reporting; one reporter per match with the other player confirming; the break rule optional and not enforced, with the first breaker picked by the group and changeable; a link in and out for Play now only (`#pm=`, ADR 0014); phone-number login; optional buy-ins, default none; invitation mode (the director sends sign-up links from their own phone and sees who has registered); text notifications a later stage; separate repositories; the tournament app on a free separate address; Supabase free plus a keep-alive, Pro later if needed.

### Decided with Dan (2026-12-22)
- **A match is its own session (2026-12-23):** it never collides with the casual one, and several can exist on one phone.
- **Move a session to another phone:** in a link and a QR code, no server. Sharing makes a copy; the first phone offers "Clear this phone" afterwards rather than clearing itself (ADR 0007).
- **Circled person:** asked the same way as anyone, Up, Circle or Left, when their turn in the queue comes; no special skipping (§5).
- **Undo:** yes, last game, from the menu (§5).
- **Winner leaves:** a checkbox on the winner question, since it is rare. The win counts, the winner is not put back on the list, and the loser stays on and breaks (§2, §5). Confirmed 2026-12-22.
- **Shot clock:** not a big deal at the start; slice 5. At zero, a red glow only.
- **Analytics:** none. **Licence:** MIT. **Demo media:** GIFs and screenshots in the README, no MP4; once there is a prototype the README is enough to show it.
- **Leaving or replacing a player mid-game:** doesn't happen; the game is just finished.
- **Who breaks game 1:** the first name on the list.
- **Loser back in line:** a checkbox on the winner question, ticked by default (§2, §5).
- **Undo depth:** one level.
- **Names:** up to 20 characters, kept as typed; shrink to fit.
- **Shot clock at zero:** a red glow, nothing else.
- **Suit choice:** on the table's break screen, no separate screen.
- **Test phones:** iOS first.
- **UI layer:** Lit from slice 1, as long as it doesn't slow the prototype (ADR 0003).
- **Name:** rack-clock stays; the Pages URL is `https://djwirz.github.io/rack-clock/`.
- **Demo media:** the repo should look good and show the app with GIFs of a standard game and screenshots of each area, regenerated as the app changes (ADR 0006).
- **Priority:** fast prototype first, then factor out into parts-bin.
- **Slice 9 before more tournament work (2026-12-26):** the parts-bin move goes next, keeping today's look, with a new dark-only theme (ADR 0013). Tournaments continue in their own repos meanwhile.

### Open (each has a default, used above)
1. **Tapping the ball to choose the suit.** Tap the half of the player who has solids (default). Does the shot clock's first ring wait until the suit is chosen? Tapping a ball does two jobs when the shot clock is on (start a ring) and during the break (choose a suit); the break phase is the only time the second applies, so they shouldn't clash, but this is worth trying on a phone.

Everything else raised so far is decided above.

## 11. Later, not planned

Noted so it isn't lost; nothing here is designed or built, and none of it comes before slice 9 (parts-bin), and the first item below comes after it.

- **Rounds and shot-clock stats.** With the shot clock running, the app knows when each turn starts and ends. That would let it count rounds (each player's turn) in a game and derive stats from them: shots per game, average and longest turn, time per rack, how often the ring ran out. It needs a data model for turns, which does not exist yet; the shot clock itself is slice 5.
- **A server, and a session for the venue.** Dan's idea: a small server so a session can belong to a place (a venue like the joynt, say) instead of to one phone, and a QR code at the table gets everyone on. That would allow live sync and watching a game, and it reverses ADR 0002, so it needs a new ADR first: where it runs (free tier, ADR 0005), who may join, what is stored and for how long, and what happens when the network drops at the table. Moving a session in a link (ADR 0007) is the no-server step before it. Dan: after the components move into parts-bin (slice 9). *(2026-12-23: tournaments (§12, ADR 0010) bring a backend; a venue session could build on it later. 2026-12-26: slice 9 now comes before further tournament work here, ADR 0013.)*

## 12. Tournaments and match mode (planned, ADR 0010)

Dan's priority from 2026-12-23, ahead of slice 8; slice 9 goes first again from 2026-12-26 (ADR 0013). The clock gains a **match mode**; the tournament system is built in separate repositories. **Slice T1 (match mode in the clock, no backend) is built;** the rest of this section is planned. Dan's decisions of 2026-12-23, after the first draft of this section, are folded in below.

**What the clock does.** Casual mode is unchanged. Match mode is a two-player series: two names, a race length ("race to N": first to N racks, the same as best of 2N-1), an optional break rule (alternate, winner breaks, loser breaks, or none), no winner-stays queue. The break rule is **optional and not enforced**: it only decides who the clock shows as breaking, and nothing stops the other player breaking. The group picks who breaks rack 1 (seeding will do it later, in the tournament app), and can change it at any time. A match is its own session on the phone: it never touches the casual session, and several matches can be kept at once, opened one at a time. **In v0.1 it works with no backend, from a quick match typed in on the phone, or from a Play now link (`#pm=`, ADR 0014: names, race length and break rule in, the racks out by a return link or a copied code, Dan's decision 2026-12-29; no first-breaker field, no confirm button on the clock).** Signed in, later, it sends each rack as it finishes, with a local outbox for a bad signal. **One reporter per match, the other player confirms:** whoever scores the first rack is the reporter, a finished match is *provisional* until the other player confirms it, and the director can fix anything later. The clock shows the result as provisional and does nothing more; confirming is a tournament-app feature.

**Boundaries (four repositories, dependencies one way).**
- `rack-clock` (this repo): the clock; depends only on `pool-match`; never knows about tournaments.
- `pool-match`: the match contract (rack events, series state, race-to, break order, confirmation states), pure TypeScript, a versioned npm package.
- `bracket-engine`: the formats engine (generate, resolve, standings, overrides, diff), game-agnostic and pure, a versioned npm package.
- `rack-tournaments`: the tournament app and its backend; depends on both packages.

**Product, as decided.** Everyone can see everything; only directors edit. Login by phone number and a texted code, US numbers first, with caps and a lockout after a few wrong codes. A person is a Player; a person the owner has granted can switch to Director mode; a tournament's creator directs it and can add co-directors. Phone numbers are shown to others in a shared tournament unless the person hides theirs; directors always see them. The director can fix anything and is never blocked: results are facts, the bracket is derived from them plus director overrides, and every edit is logged and visible. Formats in order: single elimination, round robin, double elimination, round robin into a bracket, second chance. Buy-ins are optional, default none, and only a ledger of who paid; the app never holds money. Text notifications are a later stage, not in the first versions (US carrier registration needed). Hosting: the tournament app on a free separate address (it needs its own origin), the database on Supabase's free plan with a keep-alive, moving to Pro if it must.

**Invitation mode (added by Dan, 2026-12-23).** A director can invite people to a tournament. They enter the phone numbers (or pick contacts), and the app builds a ready-to-send text with the sign-up link and opens the director's own Messages app, so the director sends it from their own phone. **Decided:** no app-sent texts for this (no Twilio upgrade, no carrier registration, nothing sent from our side); app-sent invitations join the later text-notification stage. The director then sees an invitation list: invited, signed up, in the tournament. "Signed up" comes from matching the numbers the director typed against people who have registered; a number that has not registered stays "invited". The invited numbers are director-only personal data under the same rules as phone numbers elsewhere (never in logs, URLs, the repo or tests; fake numbers only), and the default (to confirm with Dan) is that they are deleted when the tournament ends or the director removes them. Anyone with the link can sign up; being invited only puts a person on the director's list and, when they join, in the tournament. **The friends' guide is part of the flow (Dan, 2026-12-23).** The invitation text points people at the guide, so someone who is not a coder lands on the plain-words introduction with a clear "you have been invited" step and the sign-up button, instead of a bare sign-in screen. Open, with a default: the text carries one link to a guide page that leads to sign-up (the default); whether that page is a new guide page or the existing start page with a parameter is for the guide's next update. The detail (the table, who can read it, the link format) belongs to the tournament repo's spec and ADRs.

**Order.** Match-mode screens move into parts-bin last (slice 9f), and the sync UI is built on the adopted pieces. The match contract, the bracket engine and the backend foundation can be built in parallel in their own repos; then match mode in the clock, the tournament app, and the clock's sync. What a friend can first try: single elimination, race to N, report and confirm, director edits, the clock in match mode.

**Built in T1 (2026-12-23).** The clock's match mode: a quick match typed in (two names through `cleanName`, race to 1 to 99, break rule optional, who breaks first), one "won the rack" button per player, a provisional result at race-to, one level of undo (it can reopen a finished match), several saved matches. Scoring, the winner and the status come only from `@djwirzz/pool-match` (`reduceMatch`, exact-pinned; ADR 0011). Who breaks, read from the rule's own words: alternate swaps each rack, winner breaks and loser breaks follow the last rack, none or no rule shows nobody; rack 1 is whoever the group picked. Not in T1: any network call, a sign-in, confirmation by the other player, a clock or timers in the match view.

**Built in T2 (2026-12-29).** Play now on the clock (ADR 0014): `#pm=` opens a match with the names, race length and break rule (asks first; the same link again carries on with the saved match), and "Send result" / "Copy result" hand the racks back by a return link to an allowlisted address. No first-breaker field, no confirm button, no network call from the clock; undo can reopen a finished match until the person sends.

**The guide.** Friends who are not coders get a plain-words guide, static pages at `/guide/` on the same site, with an "under the hood" map at the end (ADR 0012). The front page is the door for a shared link (two buttons: invited, or running one). The tournament pages describe what the tournament app has built, marked honestly where unverified or still coming (2026-12-28 refresh).

**Open, with defaults.** US numbers only; numbers visible within a shared tournament unless hidden; alternate break as the suggested default (the BCA rule; the WPA default is winner breaks, and a tournament may choose); guests can watch by link.

