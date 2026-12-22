# ADR-0008: Device settings live apart from the session; the shot-clock ring is part of it

- Status: accepted
- Date: 2026-12-22

## Context
Slice 5 adds settings (shot clock on and its time, 10-second beep, keep screen awake) and the shot-clock ring. Two shapes are expensive to change later: where settings are stored, and where the running ring lives.

## Options considered
1. **Settings inside the session state.** One object, one save. But New session would reset them, a session moved in a link (ADR 0007) would carry or overwrite another phone's choices, and the saved-state validation grows with every toggle.
2. **Settings in their own storage key**, validated field by field. They describe the phone (is its speaker on, does it stay awake), not tonight's games.
3. **The ring in the UI only.** Simple, but a reload or a sleeping phone loses it, and nothing about it is testable.
4. **The ring in the session state**, as `shot: { side, startedAt } | null`, changed by core events.

## Decision
Options 2 and 4.
- Settings are stored under `rack-clock:settings`, each field falling back to its default if it is missing or wrong. New session and moving a session leave them alone.
- The ring is session state, started by the event `shotTap`, cleared when Finish game opens or a game starts, and valid only while a game is `playing` on an occupied half. The time left is derived from `startedAt` and the set time, like the game clock, so sleeping or reloading loses nothing. The 10-second beep fires once as the time left crosses 10 seconds (`beepDue`, pure and tested).
- A link does not carry the ring (it is a time on one phone's clock; ADR 0007).
- A wrongly chosen suit is fixed from the menu ("Swap suits"), so a ball tap can start a ring once play begins (decided with Dan).
- Audio and the wake lock are best effort. Audio starts on the first tap; the wake lock is requested on taps and whenever the page is visible again. No workaround is built for browsers that lack it (the menu says so), including home-screen installs where iOS is unreliable; a real phone check is Dan's.

## Consequences
- Older saves load (no `shot` means no ring); a link or save that puts a ring on an empty half or outside play is refused.
- Cancelling Finish game, or undoing a game, does not bring a ring back. This is the price of keeping the rule "a ring exists only during play" simple.
- Settings are not carried to another phone: someone moving a session sets the new phone up themselves.
