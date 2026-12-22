# ADR-0007: A session moves to another phone inside a link's fragment

- Status: accepted
- Date: 2026-12-22
- Amends: ADR 0002 (its "no shareable links" consequence)

## Context
Dan: when you lose and don't want to leave your phone out on the rail for others, you should be able to carry on on another device. ADR 0002 ruled out shareable links because it assumed they need a server, and said a new ADR would be needed. The session is small, serializable state (ADR 0004), so it may not need one.

## Options considered
1. **The session inside the link.** The state is compressed and put after the `#` of the app's own address, shown as a QR code and a share/copy link. No server, no accounts. A fragment is never sent to any server, so GitHub Pages only ever sees the plain path.
2. **A small backend that stores sessions** (ids in a database). Would also allow watching a game live; but a backend is what ADR 0002 avoided: hosting that sleeps, ids to guard, a network at the table, and the first thing to break.
3. **Phone to phone with WebRTC or Bluetooth.** No server for the data, but pairing needs signalling and is unreliable on iOS Safari.
4. **Export and import a file.** Works offline, but clumsy on a phone.

## Decision
Option 1. Menu, "Move session to another phone", shows a QR code and Share and Copy buttons. Opening such a link asks before it replaces anything. Sharing makes a copy; the first phone offers "Clear this phone" afterwards, with a confirm, because without a server it cannot know the other phone opened the link. Chosen with Dan.

- Payload: JSON `{v, elapsedMs, state}`, the undo snapshot left out, deflated (`CompressionStream`), UTF-8 bytes, base64url. The game clock travels as time played, so phones with different clocks agree.
- Everything read from a link is untrusted: a length cap, a cap on the inflated size enforced while reading, then the same validation as saved state (`parseSession`), which refuses any name that `cleanName` would change. Anything wrong shows "That link didn't work" and changes nothing. Names are always rendered as text.
- One rule cleans names (`cleanName`, `src/core/names.ts`): NFC, no hidden or direction-changing characters, at most 20 characters as a person sees them (grapheme clusters), so any script and any emoji survive the trip and nothing is cut mid-character.
- The QR code is drawn locally by `uqr` (small, no dependencies); no network is used. Above about 1200 characters the QR is left out (too dense to scan) and the link is still offered.

## Consequences
- The link holds names and results, and works for anyone who has it, as often as they open it. The sheet says to share it only with the person taking over. There is no revocation.
- The two phones then drift apart; this is a one-time move, not sync. Live sync stays a non-goal and would need its own ADR.
- Needs `CompressionStream` (iOS Safari 16.4 or later, like the wake lock); the menu entry is hidden where it is missing.
- A link opened on iOS from Messages lands in Safari, while a phone's home-screen install has its own storage; revisit with the install slice.
- Not tried on a real iPhone: the QR was checked only as drawn by the browser pane.
