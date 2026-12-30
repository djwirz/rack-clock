# ADR-0012: A plain-words guide for friends, as static pages at /guide/

- Status: accepted
- Date: 2026-12-23

## Context
Most of the friends who will use the tournaments are not coders, and the README put some of them off. They need a soft introduction, a page for players, a page for directors, and the technical map for anyone who asks. The URL will be handed to people, so where it lives is worth writing down. The clock's root (`/rack-clock/`) is the installed app's start page and its offline scope (ADR 0009).

## Options considered
1. **A separate path in this site, `/rack-clock/guide/`, as plain static pages.** The clock is untouched; no new tool.
2. **The guide at the site root, the clock moved to a sub-path.** One friendly link, but it changes the scope of every installed Home Screen icon and saved link.
3. **In the tournament app** (`rack-tournaments`). The right home for "how to run a tournament" later, but that app is a placeholder, and this repo cannot ship it.

## Decision
Option 1, chosen with Dan on 2026-12-23.
- Static HTML and one CSS file in `public/guide/`, no scripts, a tight content-security policy of its own. Pictures are the generated media (ADR 0006), halved in size by `pnpm guide:media`.
- The service worker does not keep the guide and lets its requests go to the network, so clock users never download it and the clock's page can never stand in for a guide page. The guide needs a connection; that is fine for a page you share.
- `pnpm size` counts the guide apart, with its own limit, and the clock's limits are unchanged.
- The guide says "coming" for everything not built, and is updated as match mode and the tournament app land. When the tournament app is real, the director and player pages may move there and this guide link to them; that is a cheap change.

## Why
It is the smallest change that gives friends a gentle front door without risking the clock that has to work at a table with no signal.

## Consequences
- The guide's addresses (`/guide/`, `/guide/player/`, `/guide/director/`, `/guide/under-the-hood/`) are shared, so they should keep working; if the page moves, leave a short page behind that points to the new one.
- The guide's words are another thing to keep true as match mode and the tournament app change.

## Revision (2026-12-24)
The "no scripts" line is relaxed for one page: `/guide/invited/` has a 15-line script file (`invited.js`) so an invite link's token, which sits in the page's `#` part and so is never sent to any server, can be put into a button that opens the tournament app's invite page. The page's policy allows only its own script, no network (`connect-src 'none'`) and no referrer, and an end-to-end test checks that the token appears in no request. Every other guide page stays script-free.

## Revision (2026-12-29)
The guide gains one page, `/guide/case-study/` (slice 8): how the project was built, what went wrong and what is not verified, for non-coders first, with an expandable section for engineers. It is static, has no script, uses the same policy and style, and is counted in the guide's size budget. Its address is shared like the others.
