# ADR-0002: A static web app with no backend; each session lives in the phone's localStorage

- Status: accepted; the "no shareable links" consequence is amended by ADR 0007 (a session may move once, inside a link); superseded in part by ADR 0010 (a match mode may talk to a tournament backend; casual mode is unchanged)
- Date: 2026-12-22

## Context
The scoreboard is used by one phone propped on a pool rail. Records are for tonight only and nothing carries over. Anyone should be able to open the site and start their own session, with no accounts. The table may be in a basement or a bar with a bad signal. The research note estimated that syncing between phones would roughly double the work.

## Options considered
1. **Static site, state in `localStorage`.** No server, no accounts, nothing to host but files, works offline once loaded. A session exists only on the phone that started it, and clearing site data ends it.
2. **Static site plus a small hosted backend** (sessions in a database, shareable links). Allows a second phone to watch or a session to survive a lost phone. Needs hosting that may sleep on a free tier, accounts or session ids, and a network at the table; it also becomes the first thing to break.
3. **Static site, state in IndexedDB.** More room and better for structured data; more code than a few kilobytes of JSON needs.

## Decision
Option 1: a static site with no backend. Session state is one versioned JSON document in `localStorage`, validated when loaded.

## Why
The use is one phone at one table, and the product is deliberately small. A backend would add the most fragile part (a network, a sleeping server) to an app that has to work in the middle of a game. The data is a few hundred bytes of initials and results, which `localStorage` holds easily.

## Consequences
- No sync, no shareable links, no history across sessions. These are non-goals, not omissions. If a shareable session link is ever wanted, it needs a new ADR; the core's serializable state (ADR 0004) keeps that door open.
- Saved state can be stale, corrupt or from an older version. Loading must validate it and fall back to a new session, and the format carries a version number.
- `localStorage` can be cleared by the browser (iOS clears it for sites unused for a long while). Tonight-only records make that acceptable.
- No network calls at run time, so there is nothing to observe on a server (spec §8) and nothing to leak.
- Revisit if Dan wants a second phone to show the score.
