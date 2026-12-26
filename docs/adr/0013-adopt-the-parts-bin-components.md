# ADR-0013: Slice 9 goes first: the UI adopts the parts-bin components

- Status: accepted; supersedes ADR 0010 in part (the order of slices only)
- Date: 2026-12-26

## Context
ADR 0010 put tournaments ahead of the case study and the parts-bin move. Dan has now asked for most of the UI to move into `@djwirzz/components` (parts-bin) first, keeping the app's look. ADR 0003 said dependencies stay few (build tools and Lit), and the size budget (`scripts/size.ts`) was set on that basis.

## Options considered
1. **Keep the order** (tournaments, then parts-bin). Leaves the sync and sign-in screens to be built on local pieces and moved later.
2. **Move slice 9 first, piece by piece**, one adoption PR per piece after its parts-bin release.
3. **One large swap at the end.** Too large to review and to test.

## Decision
Option 2.
- The app depends on `@djwirzz/tokens` and `@djwirzz/components`, exact-pinned like `@djwirzz/pool-match` and bumped only in reviewed PRs, because every component is still `prototype`. Our own packages are exempt from pnpm's release-age window (parts-bin `docs/release.md`); the first adoption PR adds that exemption to `pnpm-workspace.yaml`.
- The look stays: a new dark-only theme, `felt-night`, decided in parts-bin (its ADR 0015), not an extension of `crapless`.
- The pure core is untouched (ADR 0004). Components take plain props; the core's view-model maps state to props. `cleanName` stays the only place names are cut; name fields get no `maxlength`.
- Match-mode screens move last, so they do not collide with the sync work; the sync UI is built on adopted pieces.
- The size budget may rise only in an adoption PR that states the measured numbers. Components are imported from their own entry points, never from the package root.
- End-to-end test names stay stable; media is regenerated in each adoption PR.
- Parts-bin work happens in sessions whose home is the parts-bin repo; a session here never edits it.

## Consequences
- Tournament work in this repo waits behind slice 9; the tournament repos are unaffected.
- The app visibly depends on 0.x prototypes: a bump needs a changelog read and a full check run.
- ADR 0003's "dependencies stay few" now includes two of our own packages.
