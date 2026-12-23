# ADR-0010: The clock stays offline in casual mode; a match mode talks to a separate tournament system

- Status: accepted; supersedes ADR 0002 in part (the clock may now talk to a backend, in match mode only)
- Date: 2026-12-23

## Context
Dan wants asynchronous tournaments for a friend group (under about 30 people), singles 8-ball first and 9-ball later, with the clock as the way a match is played and scored. That needs state that outlives a phone, shared by everyone: accounts (a phone number and a texted code), a database, a director who can fix anything, and every match's score visible to every player. ADR 0002 ruled all of that out for the clock, for good reasons that still hold for a game played on a pool rail with a bad signal.

## Options considered
1. **Put tournaments inside the clock app and give the whole app a backend.** One thing to ship, but the clock stops being the small offline tool it is, and a sleeping server would then sit under every casual game.
2. **Keep the clock offline and local, and add an optional match mode** that loads a match (two names, race length, break rule) and reports to a separate tournament system when signed in. Casual use is untouched.
3. **A tournament app with no clock integration.** Simplest, but throws away the reason for building it here.

## Decision
Option 2.
- **Casual mode is unchanged:** a static site, session in `localStorage`, no account, no network at run time. ADR 0002 still describes it.
- **Match mode is new and optional:** a two-player series with a race length ("first to N racks") and an optional break rule. It first works with no backend (a match from a link or typed in). When the person is signed in to the tournament system, each rack is sent as it finishes, with a local outbox for when the signal drops.
- **The tournament system is a separate set of repositories with their own decisions,** not part of this one. The clock knows about matches, never about tournaments or brackets. The contract between them is a small versioned package, `pool-match`; the tournament app and its backend live in `rack-tournaments`; the bracket rules live in a game-agnostic `bracket-engine`. The clock depends only on `pool-match`. Dependencies point one way.
- **Per-rack reporting, not final score only.** The clock already records every rack. Sending each one keeps a live score for the other player, survives a lost or dead phone, and costs nothing at this scale. A correction is a new event that voids a rack, not an edit. The match is confirmed by the other player or the director.
- **The director can fix anything.** Results are facts; the bracket is derived from the facts plus director overrides, so a correction never needs a special case. This is the tournament system's rule; it is recorded here because the clock's reports are only ever a player's claim, never the last word.
- **Content-Security-Policy:** ADR 0009's `connect-src 'self'` is relaxed to also allow the tournament backend's address, and only in the build that has match mode. The service worker keeps passing every request outside our own files straight through.
- **Personal data stays out of the clock.** The clock still holds only what is typed on the phone. Phone numbers live in the tournament system, under its own rules (shown to others in a shared tournament unless the person hides them; never in logs, URLs or the repository).

## Revision (2026-12-23, later the same day)
Dan's later decisions refine the above without reversing it; the Decision text stays as written.
- **The break rule is optional and not enforced.** The clock only shows who breaks, when a rule is set; nothing stops anyone. The group picks who breaks rack 1 and can change it.
- **One reporter per match, confirmed by the other player.** The first player to score a rack is the reporter; a finished match is provisional until the other player confirms. (Where the text above says "the other player or the director", the director's fix is the tournament system's rule, not a second kind of confirmation.)
- **No `#m=` link in v0.1.** A match is typed in on the phone; a tournament match is opened signed in. "From a link" above is withdrawn for now.
- **Text notifications are a later stage.**
- **Built:** slice T1, match mode with no backend; see ADR 0011.

## Why
The product that made this clock worth building (an evening at a table, no signal, no sign-in) has to keep working exactly as it does. A tournament is a different product with a different failure mode (a stale or paused server, a wrong score nobody can fix), and keeping it separate lets each be iterated and released on its own. Reporting after every rack is the natural grain of the data we already have.

## Consequences
- Match mode needs a contract that two repositories agree on, so every payload that crosses a boundary carries a version number, and the contract package has its own tests, releases and migration notes.
- The spec's non-goals change (§3) and the order of slices changes (§9): tournaments are the priority; the case study and the parts-bin work move later.
- A moved session in a link (ADR 0007) stays for casual sessions. A tournament match needs no link: the other phone signs in and opens the match.
- Two phones can score one match. Two different winners for the same rack is a conflict that goes to the director; the clock shows it and does not decide it.
- Offline reporting depends on the app being open: iOS offers no dependable background sync, so the outbox sends on open, on reconnect and after each rack.
- Revisit the split into repositories if the contract changes more often than it can be released.
