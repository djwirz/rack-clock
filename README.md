<div align="center">

# 🎱 rack-clock

**A scoreboard for 8-ball you prop on the pool rail.**

![status: playable](https://img.shields.io/badge/status-playable-2a8a57)
![no backend](https://img.shields.io/badge/backend-none-143d29)
![license: MIT](https://img.shields.io/badge/license-MIT-1f5c3a)
![built with Claude Code](https://img.shields.io/badge/built%20with-Claude%20Code-0c1310)

</div>

rack-clock is a pool scoreboard that lives on your phone, laid out like a chess clock: one half for each player, a line for who is next, and tonight's racks in the middle. It works with no signal and no account. It also goes with a friends' tournament app, where you play your match whenever suits you and your opponent, and everybody watches the bracket fill in.

![A standard game: sign-up, break, play, finish game, next in line, a circled player returning, the menu](docs/media/standard-game.gif)

**New here, or sharing this with friends? Start with the [plain-words guide](https://djwirz.github.io/rack-clock/guide/).** Or [open the clock](https://djwirz.github.io/rack-clock/) and play. How it was built, what went wrong and what is not proven: the [case study](https://djwirz.github.io/rack-clock/guide/case-study/).

## Status

- **Playable now:** the clock (queue, undo, shot clock, portrait, install and offline, move a session between phones) and a quick match mode (race to N).
- **Tournaments:** the tournament app is a separate project ([live](https://rack-tournaments.pages.dev/)). Formats, scoring and director tools are built there; opening the clock straight from a tournament match, texts and a final live trial are still coming. The guide says exactly what.
- Casual play needs no account and nothing leaves the phone. 8-ball only.

## For people who want the code

### What it does

Open the site on a phone, prop it on the rail, and play.

- **Two halves.** One per player: a green ball with their initials, tonight's racks, and a small "won 2 in a row".
- **The middle.** Game number, the game clock (it runs by itself) and tonight's head-to-head.
- **The queue.** A forest-green strip along the bottom with initials chips for who's next. Tap a chip to edit, tap **+** to add. Recently used initials are offered as chips.
- **Break and suit.** The winner holds the table and breaks. Tap the player who has solids and the balls turn solid and striped. The table then stays quiet until the game ends.
- **Finish game.** Who won? The loser goes to the back of the line unless you untick that box; a second box covers a winner who leaves. Then the next person is asked: **Up** (plays now), **Circle** (keeps their place, the person after plays) or **Left** (removed).
- **Undo.** A wrong winner is one tap to take back.
- **Move to another phone.** A QR code or a link carries the session across, with no server: it travels inside the link.
- **Shot clock.** Off by default. When on, a plain ring runs around the active player's ball (tap your ball to start it), with an optional 10-second beep.

Casual play needs no account, and everything stays on the phone: tonight's records are tonight's, and nothing carries over. 8-ball only.

### Screens

| | |
|---|---|
| ![Sign-up: the strip along the bottom is the list](docs/media/signup.png)<br>**Sign up.** Before the first game the strip is the list; the first two play. | ![Break: DJW breaks, tap the player who has solids](docs/media/break.png)<br>**Break.** The winner breaks; tap the player who has solids. |
| ![Playing: solid and striped balls, the game clock, tonight's record](docs/media/playing.png)<br>**Playing.** Solid and striped, the game clock, tonight's head-to-head. | ![Who won? with the loser back in line and winner leaves boxes](docs/media/finish-who-won.png)<br>**Finish game.** Who won, and who is staying. |
| ![Next in line: Up, Circle or Left](docs/media/finish-next.png)<br>**Next in line.** Up plays now, Circle keeps their place, Left is off the list. | ![A circled player's dashed chip first in the line](docs/media/circled-in-line.png)<br>**Circled.** First in line, not playing; they are asked like anyone else next time. |
| ![A win streak badge and racks tonight](docs/media/streak.png)<br>**Streak.** "Won 2 in a row", racks tonight. | ![The shot-clock ring draining around a ball](docs/media/shot-clock.png)<br>**Shot clock.** A ring drains around the ball of whoever is shooting; red glow at zero. |
| ![Edit a name: save, cancel, remove](docs/media/edit-name.png)<br>**Edit.** Tap a chip to change or remove a name. | ![Menu: shot clock, beep, keep awake, undo, move, new session](docs/media/menu.png)<br>**Menu.** Shot clock and its time, the 10-second beep, keep screen awake, swap suits, undo, move to another phone, new session. |
| ![Move session: a QR code, copy link, clear this phone](docs/media/share.png)<br>**Move.** Scan the code on the other phone, or send the link. | |

#### Held upright

Names usually get added with the phone upright, so portrait has its own layout: the balls side by side, the clock and Finish game under them, and a line that wraps.

| | | |
|---|---|---|
| ![Upright: break](docs/media/portrait-break.png) | ![Upright: playing](docs/media/portrait-playing.png) | ![Upright: adding a name](docs/media/portrait-add-name.png) |
| ![Upright: who won](docs/media/portrait-finish.png) | ![Upright: menu](docs/media/portrait-menu.png) | |

#### Match mode

Menu, then **Quick match**: two names and a race to N (first to N racks). You can also pick how the break is shown (alternate, winner breaks or loser breaks); it is never enforced, and who breaks first can be changed any time.

A match is its own session: the casual table is untouched, and one phone can keep several matches. When someone reaches N the result is provisional. Confirming it will be the tournament app's job, and nothing is sent anywhere from here. Scoring comes from [`@djwirzz/pool-match`](https://www.npmjs.com/package/@djwirzz/pool-match).

| | | |
|---|---|---|
| ![Quick match setup](docs/media/match-setup.png) | ![A match in play, 2 to 1](docs/media/match-playing.png) | ![A finished match, provisional](docs/media/match-provisional.png) |
| ![Upright: setup](docs/media/portrait-match-setup.png) | ![Upright: in play](docs/media/portrait-match-playing.png) | ![Upright: provisional](docs/media/portrait-match-provisional.png) |

### How a game flows

```mermaid
flowchart LR
    A([Game on]) --> B[Winner breaks]
    B --> C[Pick who has solids]
    C --> D[Play. The game clock runs]
    D --> E{Finish game}
    E --> F[Who won?]
    F --> G[Loser goes to the back of the line]
    G --> H{Next in line?}
    H -->|Up| I([Next game starts])
    H -->|Circle| H2[Keeps their place] --> H
    H -->|Left| H3[Removed] --> H
    I --> B
```

### How it's built

A static TypeScript site: no backend, state in the phone's `localStorage`, deployed on GitHub Pages ([why not Python](docs/spec.md#4-stack-and-why-not-python)). The queue and finish-game rules are a pure core with no browser code in it, tested directly; the UI is a thin layer of web components over it, which is also what makes moving the reusable pieces into [parts-bin](https://github.com/djwirz/parts-bin) a move, not a rewrite.

```mermaid
flowchart TB
    UI["src/ui — Lit components<br/>render state, send events"]
    CORE["src/core — pure TypeScript<br/>queue, finish game, clocks, stats"]
    STORE["src/store — save and load one JSON document<br/>in localStorage, validated"]
    UI -->|events| CORE
    CORE -->|state| UI
    CORE <--> STORE
```

### Run it

Needs Node 22 (22.18 or later) and pnpm, which `corepack enable` provides.

```bash
corepack enable
pnpm install
pnpm dev          # http://localhost:5173/rack-clock/
pnpm test         # the pure core and the saved-state loader
pnpm lint && pnpm format:check && pnpm typecheck
pnpm build
pnpm size         # the size budget, after a build
pnpm e2e          # plays evenings on phone screens: offline, update, move, axe, fit
pnpm media        # replays a standard game and rewrites docs/media
pnpm guide:media  # halves those pictures for the guide
pnpm icons        # redraws the app icons in public/
```

`pnpm e2e` and `pnpm media` need Playwright's Chromium: `pnpm exec playwright install --with-deps chromium`.

### Where it's going

Built so far: the playable table and rules, undo, scripted demo media, moving a session between phones, the menu and shot clock, portrait layout, installable and offline use, and match mode.

| Next | |
|---|---|
| Tournaments | The tournament app and the clock's sync, in other repositories ([spec §12](docs/spec.md#12-tournaments-and-match-mode-planned-adr-0010)) |
| After that | Polish from real evenings (the [case study](https://djwirz.github.io/rack-clock/guide/case-study/) is written), then moving the reusable pieces into [parts-bin](https://github.com/djwirz/parts-bin) |


### Repo map

| Path | What is in it |
| --- | --- |
| `src/core/` | the rules: pure TypeScript, no browser code, tested directly |
| `src/store/` | saved state, one validated JSON document |
| `src/ui/` | the table, using `@djwirzz/components` |
| `public/guide/` | the friends' guide (static pages; `invited/` hands a personal link to the tournament app) |
| `docs/` | spec, ADRs, generated media |
| `e2e/`, `scripts/` | Playwright tests; media and icon scripts |

### ADR index

[0001 record decisions](docs/adr/0001-record-architecture-decisions.md) · [0002 static, phone-local](docs/adr/0002-static-phone-local-app.md) · [0003 TypeScript and Vite](docs/adr/0003-typescript-and-vite.md) · [0004 pure core](docs/adr/0004-pure-core-tested-at-the-core.md) · [0005 GitHub Pages](docs/adr/0005-github-pages-deploy.md) · [0006 demo media](docs/adr/0006-demo-media-generated-by-script.md) · [0007 session in a link](docs/adr/0007-move-a-session-in-a-link-fragment.md) · [0008 settings and clocks](docs/adr/0008-device-settings-and-clocks.md) · [0009 offline](docs/adr/0009-offline-service-worker-and-checks.md) · [0010 match mode](docs/adr/0010-match-mode-and-the-tournament-backend.md) · [0011 match sessions](docs/adr/0011-match-sessions-and-the-pinned-contract.md) · [0012 the guide](docs/adr/0012-a-friendly-guide-at-guide.md) · [0013 parts-bin components](docs/adr/0013-adopt-the-parts-bin-components.md)

### Read more

- [Spec](docs/spec.md): the rules in detail, phone realities, slice plan and open questions
- [Artifact spec](docs/artifact-spec.md): the problem and the scope
- [Decisions](docs/adr/): the ADRs, including [match mode](docs/adr/0010-match-mode-and-the-tournament-backend.md) and [match sessions](docs/adr/0011-match-sessions-and-the-pinned-contract.md)

Built with [Claude Code](https://claude.com/claude-code), in the open: each PR says how AI was used and what it got wrong.

[MIT license](LICENSE)
