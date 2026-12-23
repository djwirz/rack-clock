# ADR-0011: A match is its own saved session, scored only by the pinned contract package

- Status: accepted; builds on ADR 0010
- Date: 2026-12-23

## Context
Slice T1 adds match mode to the clock with no backend (ADR 0010). Two choices are expensive to reverse once phones hold saved data: how a match is stored next to the casual session, and where the scoring rules live. The rules already exist in `@djwirzz/pool-match` (race to N, one reporter, provisional then confirmed), which the tournament app will also use.

## Options considered
1. **Store a match inside the casual session.** One save, but the two can collide, a bad match could damage the evening's record, and the "several matches at once" Dan expects is impossible.
2. **Each match in its own key**, listed by a small index, with a pointer to the one on the table. The casual save is never read or written by match code.
3. **Re-implement scoring in the clock.** No dependency, but two sets of rules that can drift apart, which is what the contract package exists to prevent.

## Decision
- Option 2. Keys: `rack-clock:match:<id>` per match, `rack-clock:matches` for the list (newest saved first), `rack-clock:active-match` for the match on the table. Saved data is untrusted: it is checked with the contract's own parsers, every event must replay with none rejected, names must already be `cleanName`d, and one level of undo is allowed, no deeper. A match that fails the check is dropped, never repaired.
- The clock's record wraps the contract: `setup`, the event list, and two things the contract does not have: `firstBreaker` (the group's choice, changeable, used only to show who breaks) and `previous`, one level of undo. Undo restores the snapshot, so it can reopen a match that reached race-to, which the contract's own `rackVoided` does not allow. Nothing is sent anywhere in T1, so the event list never records such an undo; revisit when sync arrives.
- Score, winner and status come only from `reduceMatch` / `applyEvent`; the clock counts nothing. One phone is one reporter: every rack is sent as the first player.
- Option 3 is rejected. The dependency is pinned exactly (`0.1.1`) and updated only by a reviewed pull request, as the package's README asks before 1.0. The repository's pnpm `minimumReleaseAgeExclude` lists that exact version, because it was published inside the package manager's release-age window; remove the entry once the version is old enough.
- Casual mode is untouched: its key, its code and its tests. No network call is added and the Content-Security-Policy is unchanged.

## Consequences
- Several matches can sit on one phone, and ending one deletes only that match.
- The break order is derived (rule, first breaker, racks), never stored, so changing the first breaker or undoing a rack always shows a consistent answer.
- A contract bump (0.2.x) may change what saved events look like; the loader will drop what it cannot read, so that bump needs a migration note and a look at this ADR.
