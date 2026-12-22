# ADR-0003: TypeScript and Vite, not Python

- Status: accepted
- Date: 2026-12-22

## Context
Dan wants more Python in their projects in general. For this project the work is a state machine (queue, finish game, circle), a timer, and a touch UI on a phone, all of which must run in the browser with no server (ADR 0002). Dan also wants a quick prototype first, then to move reusable pieces into parts-bin, which is TypeScript with Lit web components, pnpm and Vitest.

## Options considered
1. **TypeScript with Vite.** Runs natively in the browser, types catch bad states in the queue logic, the build is small, and it is the same stack as parts-bin so factoring pieces out is a move, not a rewrite.
2. **Plain JavaScript, no build step.** Fastest to start; no types for a state machine that has several easy-to-break rules.
3. **Python logic with Pyodide or similar in the browser.** Keeps Python, but ships a multi-megabyte runtime to a phone for a few hundred lines of logic, slows first load on a bad signal, and gives up the offline simplicity.
4. **Python backend plus a JavaScript page.** Needs hosting, a network at the table and a server that may sleep on a free tier (other projects here, on Render's free tier, show that cost). It also contradicts ADR 0002.
5. **A native app (Swift or Kotlin).** Not what "open a link and start a session" means, and two platforms.

## Decision
TypeScript, built with Vite, tested with Vitest, linted with ESLint and formatted with Prettier, managed with pnpm and a current Node LTS, matching parts-bin's choices. The UI layer is plain TypeScript for the prototype; the plan is Lit web components so pieces move to parts-bin unchanged (ADR 0002 there). Whether the prototype uses Lit from the start is an open question for Dan (spec §10); the core is the same either way.

## Why
Python is not needed here and would cost more than it gives: the logic has to run on the phone, offline, with no server. The sensible place for Python in Dan's portfolio is a project that has a server. TypeScript is the native language of the place the code runs, and strict types fit a queue with several states per person (waiting, circled, playing).

## Consequences
- This project adds no Python. The build-plan's preference for Python is served by other projects.
- Strict TypeScript settings; the core compiles without DOM types (ADR 0004).
- Dependencies stay few: build and test tooling only, nothing at run time except possibly Lit.
- Revisit if the project gains a backend, which would be a new ADR and likely a Python one.
