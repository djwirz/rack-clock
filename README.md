# rack-clock

A scoreboard for 8-ball that you prop on the pool rail: a phone in landscape, laid out like a chess clock. One half per player with a green ball and their initials, tonight's racks, and a small win streak. In the middle: the game number, the game clock and tonight's head-to-head. Along the bottom: who's next, as a strip of initials.

The winner breaks; one tap says who has solids and who has stripes, and then the table stays quiet until the game ends. When a game ends you say who won; the loser goes to the back of the line, and the app asks the next person in line whether they're up, circled (stepped away, keeps their place), or gone. An optional shot clock is a plain ring around the active player's ball.

Everything lives on the phone. There are no accounts and no server; tonight's records are tonight's only. Anyone can open the site and start their own session. "rack-clock" is a working name.

**Status:** planning. PR #1 has the design, no code yet.

- [Spec](docs/spec.md): what it does, how the queue works, slices and open questions
- [Artifact spec](docs/artifact-spec.md)
- [Decisions](docs/adr/)

Built with [Claude Code](https://claude.com/claude-code), in the open: each PR says how AI was used and what it got wrong.

[MIT license](LICENSE)
