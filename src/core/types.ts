// The pure core's data. Plain, serialisable values only (ADR 0004).

export type PlayerId = string;
export type Side = 'left' | 'right';

/** `playing`: on the table. `waiting` and `circled`: in the queue. `gone`: removed, kept for tonight's results. */
export type PlayerStatus = 'playing' | 'waiting' | 'circled' | 'gone';

export interface Player {
  readonly id: PlayerId;
  readonly name: string;
  readonly status: PlayerStatus;
}

/**
 * `waiting`: fewer than two on the table, or the walk ran out with nobody up.
 * `break`: a game is on and the suit is not chosen yet. `playing`: suit chosen.
 * `choosingWinner` and `choosingNext`: the Finish game flow.
 */
export type Phase = 'waiting' | 'break' | 'playing' | 'choosingWinner' | 'choosingNext';

export interface Result {
  readonly number: number;
  readonly winnerId: PlayerId;
  readonly loserId: PlayerId;
  readonly durationMs: number;
  /** The winner left on the win: the win counts, and the loser stayed on. */
  readonly winnerLeft: boolean;
}

export interface Shot {
  readonly side: Side;
  readonly startedAt: number;
}

export interface SessionState {
  readonly v: 1;
  readonly players: readonly Player[];
  /** Ids of `waiting` and `circled` players, front of the line first. */
  readonly queue: readonly PlayerId[];
  readonly left: PlayerId | null;
  readonly right: PlayerId | null;
  readonly phase: Phase;
  /** Where Finish game came from, so cancelling can go back. */
  readonly resumePhase: 'break' | 'playing';
  /** 0 until the first game starts. */
  readonly number: number;
  readonly startedAt: number | null;
  readonly breaker: PlayerId | null;
  /** Which half has solids; null until chosen. */
  readonly solids: Side | null;
  /** In `choosingNext`: the person being asked Up, Circle or Left. */
  readonly asking: PlayerId | null;
  readonly results: readonly Result[];
  /** The running shot-clock ring, if any: only while `playing`. */
  readonly shot: Shot | null;
  /** The table as it was before the last finished game (one level of undo); null if none. */
  readonly previous: SessionState | null;
}

export type Choice = 'up' | 'circle' | 'left';

export type SessionEvent =
  | { readonly type: 'addPlayer'; readonly id: PlayerId; readonly name: string }
  | { readonly type: 'editPlayer'; readonly id: PlayerId; readonly name: string }
  | { readonly type: 'removePlayer'; readonly id: PlayerId }
  | { readonly type: 'chooseSuit'; readonly solidsId: PlayerId }
  | { readonly type: 'finishOpen' }
  | { readonly type: 'finishCancel' }
  | {
      readonly type: 'finishWinner';
      readonly winnerId: PlayerId;
      readonly loserBack: boolean;
      /** The winner leaves instead of staying on; the loser stays and breaks. */
      readonly winnerLeaves?: boolean;
    }
  | { readonly type: 'undo' }
  /** A player tapped their ball with the shot clock on: their ring starts. */
  | { readonly type: 'shotTap'; readonly side: Side }
  /** The suit was chosen the wrong way round. */
  | { readonly type: 'swapSuits' }
  | { readonly type: 'decide'; readonly playerId: PlayerId; readonly choice: Choice }
  | { readonly type: 'returnFromCircle'; readonly id: PlayerId };

export const MAX_NAME_LENGTH = 20;
