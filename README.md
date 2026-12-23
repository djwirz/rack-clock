<div align="center">

# 🎱 rack-clock

**A scoreboard for 8-ball you prop on the pool rail.**<br>
A phone in landscape, laid out like a chess clock, with a winner-stays-on queue, and a quick **match mode** (race to N) for a scored match.

![status: prototype in planning](https://img.shields.io/badge/status-planning-2a8a57)
![no backend](https://img.shields.io/badge/backend-none-143d29)
![license: MIT](https://img.shields.io/badge/license-MIT-1f5c3a)
![built with Claude Code](https://img.shields.io/badge/built%20with-Claude%20Code-0c1310)

</div>

> **New here, or sharing this with friends?** Start with the [friendly guide](https://djwirz.github.io/rack-clock/guide/): what the clock is, how tournaments will work, and what to do as a player or a director.

> **Status:** the playable prototype is live at <https://djwirz.github.io/rack-clock/>: the table, the line, break and suit, finish game with Up, Circle and Left, undo, a winner who leaves, tonight's records and a game clock, all saved on the phone. It also installs to the Home Screen and opens with no signal (Share, then Add to Home Screen on an iPhone). The pictures below are made by a script from the real app ([how](docs/adr/0006-demo-media-generated-by-script.md)).

![A standard game: sign-up, break, play, finish game, next in line, a circled player returning, the menu](docs/media/standard-game.gif)

## What it does

Open the site on a phone, prop it on the rail, and play.

| | |
|---|---|
| **Two halves** | One per player: a green ball with their initials on it, tonight's racks, and a small "won 2 in a row". |
| **The middle** | Game number, the game clock (it runs by itself), and tonight's head-to-head. |
| **The queue** | A forest-green strip along the bottom: initials chips for who's next. Tap one to edit, tap **+** to add. Recently used initials are offered as chips. |
| **Break and suit** | The winner holds the table and breaks. The same screen shows who breaks; tap the player who has solids and the balls turn solid and striped. The table then stays quiet until the game ends. |
| **Finish game** | Who won? The loser goes to the back of the line. Tick a box if the loser isn't staying. Then the next person is asked: **Up** (plays now), **Circle** (keeps their place, the next person plays), or **Left** (removed). |
| **Undo** | A wrong winner is one tap to take back. |
| **Move to another phone** | Lost and don't want to leave your phone on the rail? A QR code or a link carries the session to another phone. No server: it travels inside the link. |
| **Shot clock** | Off by default. When on, a plain ring around the active player's ball; tap your ball to start it. Optional 10-second beep. |

In casual use everything stays on the phone. No accounts, no server, nothing carries over; tonight's records are tonight's. (Match mode is a separate, optional session on the phone; a later tournament system will take its results.) Anyone can open the site and start their own session. 8-ball only.

## A look around

| | |
|---|---|
| ![Sign-up: the strip along the bottom is the list](docs/media/signup.png)<br>**Sign up.** Before the first game the strip is the list; the first two play. | ![Break: DJW breaks, tap the player who has solids](docs/media/break.png)<br>**Break.** The winner breaks; tap the player who has solids. |
| ![Playing: solid and striped balls, the game clock, tonight's record](docs/media/playing.png)<br>**Playing.** Solid and striped, the game clock, tonight's head-to-head. | ![Who won? with the loser back in line and winner leaves boxes](docs/media/finish-who-won.png)<br>**Finish game.** Who won, and who is staying. |
| ![Next in line: Up, Circle or Left](docs/media/finish-next.png)<br>**Next in line.** Up plays now, Circle keeps their place, Left is off the list. | ![A circled player's dashed chip first in the line](docs/media/circled-in-line.png)<br>**Circled.** First in line, not playing; they are asked like anyone else next time. |
| ![A win streak badge and racks tonight](docs/media/streak.png)<br>**Streak.** "Won 2 in a row", racks tonight. | ![The shot-clock ring draining around a ball](docs/media/shot-clock.png)<br>**Shot clock.** A ring drains around the ball of whoever is shooting; red glow at zero. |
| ![Edit a name: save, cancel, remove](docs/media/edit-name.png)<br>**Edit.** Tap a chip to change or remove a name. | |
| ![Menu: shot clock, beep, keep awake, undo, move, new session](docs/media/menu.png)<br>**Menu.** Shot clock and its time, the 10-second beep, keep screen awake, swap suits, undo, move to another phone, new session. | ![Move session: a QR code, copy link, clear this phone](docs/media/share.png)<br>**Move.** Scan the code on the other phone, or send the link. |

### Held upright

Names usually get added with the phone upright, so portrait has its own layout: the balls side by side, the clock and Finish game under them, and a line that wraps.

| | | |
|---|---|---|
| ![Upright: break](docs/media/portrait-break.png) | ![Upright: playing](docs/media/portrait-playing.png) | ![Upright: adding a name](docs/media/portrait-add-name.png) |
| ![Upright: who won](docs/media/portrait-finish.png) | ![Upright: menu](docs/media/portrait-menu.png) | |

### Match mode

Menu, then **Quick match**: two names, a race to N (first to N racks), and optionally how the break is shown (alternate, winner breaks, loser breaks). The break rule is only shown, never enforced, and who breaks first can be changed any time. A match is its own session: the casual table is untouched, and several matches can be kept on one phone. When someone reaches N the result is shown as provisional; confirming it is the tournament app's job, and nothing is sent anywhere from here. Scoring comes from the [`@djwirzz/pool-match`](https://www.npmjs.com/package/@djwirzz/pool-match) contract.

| | | |
|---|---|---|
| ![Quick match setup](docs/media/match-setup.png) | ![A match in play, 2 to 1](docs/media/match-playing.png) | ![A finished match, provisional](docs/media/match-provisional.png) |
| ![Upright: setup](docs/media/portrait-match-setup.png) | ![Upright: in play](docs/media/portrait-match-playing.png) | ![Upright: provisional](docs/media/portrait-match-provisional.png) |

## How a game flows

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

## How it's built

A static TypeScript site: no backend, state in the phone's `localStorage`, deployed on GitHub Pages. Python isn't needed, and [the spec says why](docs/spec.md#4-stack-and-why-not-python). The queue and finish-game rules are a pure core with no browser code in it, tested directly; the UI is a thin layer of web components over it, which is also what makes moving the reusable pieces into [parts-bin](https://github.com/djwirz/parts-bin) a move, not a rewrite.

```mermaid
flowchart TB
    UI["src/ui — Lit components<br/>render state, send events"]
    CORE["src/core — pure TypeScript<br/>queue, finish game, clocks, stats"]
    STORE["src/store — save and load one JSON document<br/>in localStorage, validated"]
    UI -->|events| CORE
    CORE -->|state| UI
    CORE <--> STORE
```

## Where it's going

Prototype first, then move the reusable parts into parts-bin.

| # | Slice | |
|---|---|---|
| 1 | Playable prototype, deployed | done |
| 2 | Rules complete: undo, a winner who leaves, property tests | done |
| 3 | Demo media: scripted GIFs and screenshots | done |
| 4 | Move a session to another phone (link and QR) | done |
| 5 | Menu and clocks: shot-clock ring, beep, keep awake | done |
| 6 | Portrait layout | done |
| 7 | Installable, offline, checked | done |
| T1 | Match mode in the clock: a quick match, race to N, scored with `@djwirzz/pool-match`, no backend ([spec §12](docs/spec.md), [ADR 0010](docs/adr/0010-match-mode-and-the-tournament-backend.md), [ADR 0011](docs/adr/0011-match-sessions-and-the-pinned-contract.md)) | done |
| T | The tournament app and the clock's sync, in other repositories | next |
| 8 | Case study and polish | after T |
| 9 | Factor reusable pieces out into parts-bin | after T |

## Read more

- [Spec](docs/spec.md): the rules in detail, phone realities, slice plan and open questions
- [Artifact spec](docs/artifact-spec.md)
- [Decisions](docs/adr/): ADRs 0001 to 0012

Built with [Claude Code](https://claude.com/claude-code), in the open: each PR says how AI was used and what it got wrong.

[MIT license](LICENSE)

## Run it

Needs Node 22 and pnpm.

```bash
pnpm install
pnpm dev        # http://localhost:5173/rack-clock/
pnpm test      # the pure core and the saved-state loader
pnpm media     # replays a standard game and rewrites docs/media
pnpm e2e       # plays evenings in the built app on phone screens: offline, update, move, axe, fit
pnpm size      # the size budget, after a build
pnpm icons     # redraws the app icons in public/
pnpm lint && pnpm typecheck && pnpm build
```
