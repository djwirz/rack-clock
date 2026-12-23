# ADR-0009: A small hand-written service worker for offline use, and what checks the page

- Status: accepted; the content-security policy is relaxed for match mode by ADR 0010
- Date: 2026-12-22

## Context
Slice 7 makes the app installable and usable with no signal. A service worker is the expensive-to-reverse part: a worker that serves a stale build can trap a phone on it, and the only cure is the person removing the app. ADR 0002 forbids network calls at run time; ADR 0005 says the worker must be scoped to the base path and must update safely. The slice also needs a page-quality check, and the spec asked for one in CI.

## Options considered
1. **A library (vite-plugin-pwa, Workbox).** Handles precaching and updates, but adds a large dependency tree and a generated worker nobody here would read, for one page and one bundle.
2. **A hand-written worker (about 60 lines)**, filled in by a small Vite plugin with this build's file list and a cache name taken from a hash of the files. Easy to read and test; we own the update behaviour.
3. **No worker; rely on the browser cache.** Not reliable offline on a phone, and iOS clears it.

For the page-quality check: **Lighthouse in CI** (heavy, scores wobble between runs, mostly tests things we have no server to tune), or **axe plus assertions in the end-to-end test plus a size budget** (steady, fast, fails on a specific thing).

## Decision
- Option 2. The worker keeps every built file on install. Built files have content hashes in their names, so a kept copy is served first. The page itself is served from the kept copy and a fresh one is fetched for the next open (stale-while-revalidate), so it opens offline and is at most one open behind. A changed build gets a new cache name; the old caches are deleted when the new worker activates, which it does at once (`skipWaiting`, `clients.claim`). That is safe here because there is one bundle and no lazy chunks: an open page keeps the code it loaded, and a reload picks up the new one. Only our own files, under the base path, are touched; every other request goes through untouched.
- The worker is registered only in the built site, with the scope set to the base path.
- The manifest uses relative `start_url` and `scope`, so renaming the repository does not break it (ADR 0005).
- A Content-Security-Policy meta tag allows only our own origin (and inline styles, which the page's one style block needs).
- Checks: `@playwright/test` end-to-end on a landscape and a portrait phone (an evening, the shot clock, offline, an update, a move between phones, fit at four sizes); axe on every screen failing on serious problems; the manifest and icons asserted from the page; a gzip size budget (`pnpm size`). The end-to-end job runs in the same pinned Playwright image as the media job. It is not a required check yet.

## Why
The page is small and used for one evening at a time, where a failure costs a bad night: a plain worker whose whole behaviour is tested (including "a new build shows up and the open page is undisturbed") is worth more than a feature-rich one. No library means nothing new to keep patched.

## Consequences
- If a phone is ever stuck on an old build, removing the Home Screen app and reopening the site clears it. There is no "update available" banner; the next open is new. Revisit if real evenings show it is needed.
- iOS gives a Home Screen app its own storage, so a session begun in Safari is not in the installed app. The menu says so (until installed) and Move session carries one across (ADR 0007).
- Every new file must go through the build so it reaches the file list; a file added by hand outside the build is not kept for offline use.
- Not covered by any test here: the real Add to Home Screen flow and how iOS treats the worker for an installed app.
- Revisit Lighthouse if the end-to-end checks prove not enough.
