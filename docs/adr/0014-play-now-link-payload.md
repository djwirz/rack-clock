# ADR-0014: A match can arrive in a link and its racks leave in a link

- Status: accepted; amends ADR 0010 and the spec's "no `#m=` link in v0.1"; builds on ADR 0007 and 0011
- Date: 2026-12-29

## Context
The tournament app's "Play now" (its ADR 0019) opens the clock with the two names, the race length and the break rule already filled in, and takes the result back afterwards. Spec §12 said "no `#m=` link in v0.1" because a tournament match then needed no link. That reason is gone: the two apps are on different addresses and cannot share storage. Dan decided on 2026-12-29 to reverse the line for this case. Also decided: the payload has no first breaker (the clock keeps its own pick), undo may reopen a finished match before it is sent, the clock never shows a confirm button, and racks from the clock and from the tournament app's own scorer are never mixed for one match (the director fixes a clash there).

## Options considered
1. **A versioned payload in the fragment, in and out.** `#pm=<code>` in, `<returnTo>/r/<code>` out. No server, no network call from the clock, no credential.
2. **The clock calls the tournament backend.** Needs a token in a link, a sign-in, a CSP change and an outbox, and the clock would learn about tournaments (ADR 0010 says it must not).
3. **Retype the names on the clock.** Works today, loses the race length and rule, and the result still has to be keyed in by hand.

## Decision
Option 1, for this payload only. Casual mode is untouched and still has no link of its own except ADR 0007's.
- **In** (`#pm=`): base64url (no padding) of UTF-8 JSON `{v: 1, match, players: [{id, name}, {id, name}], raceTo, breakRule?, returnTo}`. Strictly read: at most 4,000 characters; `v` other than 1 is refused (a number above 1 gets "newer version"); unknown fields are ignored; two different non-empty player ids; names through `cleanName` (a name it would empty is refused); `raceTo` a whole number 1 to 99; `breakRule` one of the contract's four or absent; `match` 1 to 64 characters. Nothing else is read, and nothing is executed or fetched. The setup is then built and checked with the contract's own `parseMatchSetup`.
- **`returnTo`** is accepted only if it is `https`, has no user name or password, its origin is on a short allowlist, and its path starts `/#/`. The allowlist is a build setting (`VITE_RETURN_ORIGINS`, comma separated; default the tournament app's address). A link that names another address opens nothing.
- **The match** is saved as an ordinary match (ADR 0011) under an id made from `match` and `returnTo` together (the bracket key alone repeats across tournaments), with the original key and `returnTo` kept on the record as `handBack`. Opening asks first ("Open this match?"), because the fragment is removed from the address at once. Opening the same link again, or a link for a match already on this phone, carries on with the saved match and never overwrites it; if it is finished, it opens showing its provisional result. A phone that never had the match starts it fresh (the clock cannot know of other phones).
- **Out**: "Send result" in the match menu, and under a finished match, opens `<returnTo>/r/<code>`, code = base64url JSON `{v: 1, match, racks: [{id, rack, winner}]}`. A rack's id is the id of its contract event, made once on the phone, so the same rack always has the same id however often it is sent, and after an undo the racks left keep theirs. "Copy result" gives the same code as text for pasting. Sending is safe any number of times; a part-played match may be sent. Undo works until the person sends, and after (the next send simply has the racks the clock then holds). There is no confirm button: confirming stays in the tournament app.
- **No network, no secret.** The clock only navigates to the link, as a person tapping it would; its CSP is unchanged. No token is in any link or log, and the clock logs nothing. If the phone is offline when "Send result" is tapped, the clock says so in plain words and does not navigate; the saved match is the outbox, and the person taps again when online or pastes the copied code. No timers, no background sync.

## How this fits ADR 0007
Same idea: the data rides in a link's `#` part, which is never sent to a server, and everything read from it is untrusted and re-validated. Different job: 0007 moves a whole casual session to another phone (deflated, key `s=`, replaces this phone's session after a confirm) and works for anyone with the link. This carries a few facts in (key `pm=`) and a racks summary out. Neither link can open the other (different keys, different parsers), neither touches the other's saved data, and both show a plain "didn't work" message and change nothing when they do not check out.

## Consequences
- The payload holds names, the race and the rack results; anyone with a link can open it. It holds no credential, so a leaked link only shows what the people playing typed.
- A link can start a match that the tournament app already has racks for; that app checks what it receives and refuses a clash. The clock does not try to know.
- The allowlist means a new address for the tournament app needs a clock release.
- Amends the spec (§10 line on `#m=`, §12) in the same PR.
