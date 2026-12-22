import { cleanName } from './names.ts';
import type {
  Player,
  PlayerId,
  PlayerStatus,
  Result,
  SessionEvent,
  SessionState,
  Side,
} from './types.ts';

export function newSession(): SessionState {
  return {
    v: 1,
    players: [],
    queue: [],
    left: null,
    right: null,
    phase: 'waiting',
    resumePhase: 'break',
    number: 0,
    startedAt: null,
    breaker: null,
    solids: null,
    asking: null,
    results: [],
    shot: null,
    previous: null,
  };
}

/** The side a person is on, or null if they are not on the table. */
export function sideOf(state: SessionState, id: PlayerId): Side | null {
  if (state.left === id) return 'left';
  if (state.right === id) return 'right';
  return null;
}

function setStatus(state: SessionState, id: PlayerId, status: PlayerStatus): SessionState {
  return { ...state, players: state.players.map((p) => (p.id === id ? { ...p, status } : p)) };
}

function exists(state: SessionState, id: PlayerId): boolean {
  return state.players.some((p) => p.id === id);
}

/** The side that has nobody on it while the line is being asked. */
function vacantSide(state: SessionState): Side | null {
  if (state.left === null) return 'left';
  if (state.right === null) return 'right';
  return null;
}

/** Start game N+1 with `id` taking the vacant half; the person who held the table breaks. */
function startNext(state: SessionState, id: PlayerId, now: number): SessionState {
  const side = vacantSide(state);
  if (side === null) return state;
  const holder = side === 'left' ? state.right : state.left;
  const moved = setStatus({ ...state, queue: state.queue.filter((q) => q !== id) }, id, 'playing');
  return {
    ...moved,
    [side]: id,
    phase: 'break',
    resumePhase: 'break',
    number: state.number + 1,
    startedAt: now,
    breaker: holder,
    solids: null,
    asking: null,
    shot: null,
  };
}

/** Ask the person at the front of the line, or wait if the line is empty. */
function startWalk(state: SessionState): SessionState {
  const first = state.queue[0];
  if (first === undefined) return { ...state, phase: 'waiting', asking: null };
  return { ...state, phase: 'choosingNext', asking: first };
}

/** Move the walk to whoever is in line at `index`, or wait if the line has run out. */
function askAt(state: SessionState, index: number): SessionState {
  const next = state.queue[index];
  if (next === undefined) return { ...state, phase: 'waiting', asking: null };
  return { ...state, phase: 'choosingNext', asking: next };
}

function addPlayer(state: SessionState, id: PlayerId, rawName: string, now: number): SessionState {
  const name = cleanName(rawName);
  if (name === '' || exists(state, id)) return state;
  const base = { ...state, players: [...state.players, { id, name, status: 'waiting' as const }] };

  // Before the first game: the first two people sit down, the rest queue.
  if (state.number === 0) {
    if (state.left === null) {
      return { ...setStatus(base, id, 'playing'), left: id, phase: 'waiting' };
    }
    if (state.right === null) {
      return {
        ...setStatus(base, id, 'playing'),
        right: id,
        phase: 'break',
        resumePhase: 'break',
        number: 1,
        startedAt: now,
        breaker: state.left,
        solids: null,
      };
    }
  }

  const queued = { ...base, queue: [...state.queue, id] };
  if (state.phase !== 'waiting') return queued;

  // The walk had run out of people: someone new is up at once if nobody else was waiting.
  if (state.queue.length === 0) return startNext(queued, id, now);
  return startWalk(queued);
}

function removePlayer(state: SessionState, id: PlayerId): SessionState {
  const p = state.players.find((x) => x.id === id);
  if (p === undefined || p.status === 'gone') return state;
  // Before the first game the sign-up list is the table, so someone can still be taken off it.
  if (p.status === 'playing') {
    if (state.number !== 0) return state;
    const side = sideOf(state, id);
    return side === null ? state : { ...setStatus(state, id, 'gone'), [side]: null };
  }
  const index = state.queue.indexOf(id);
  const gone = setStatus({ ...state, queue: state.queue.filter((q) => q !== id) }, id, 'gone');
  if (state.asking === id) return askAt(gone, index);
  return gone;
}

function finishWinner(
  state: SessionState,
  winnerId: PlayerId,
  loserBack: boolean,
  winnerLeaves: boolean,
  now: number,
): SessionState {
  if (state.phase !== 'choosingWinner' || state.left === null || state.right === null) return state;
  const winnerSide = sideOf(state, winnerId);
  if (winnerSide === null) return state;
  const loserId = winnerSide === 'left' ? state.right : state.left;
  const loserSide: Side = winnerSide === 'left' ? 'right' : 'left';
  const result: Result = {
    number: state.number,
    winnerId,
    loserId,
    durationMs: state.startedAt === null ? 0 : Math.max(0, now - state.startedAt),
    winnerLeft: winnerLeaves,
  };
  // What undo goes back to: the table as it was before Finish game was pressed.
  const snapshot: SessionState = {
    ...state,
    phase: state.resumePhase,
    previous: null,
  };
  const base = {
    ...state,
    results: [...state.results, result],
    solids: null,
    shot: null,
    previous: snapshot,
  };

  if (winnerLeaves) {
    // The winner goes; the loser keeps their half and breaks the next game.
    const left = setStatus({ ...base, [winnerSide]: null, breaker: loserId }, winnerId, 'gone');
    return startWalk(left);
  }

  const queue = loserBack ? [...state.queue, loserId] : state.queue;
  const next = setStatus(
    { ...base, [loserSide]: null, queue, breaker: winnerId },
    loserId,
    loserBack ? 'waiting' : 'gone',
  );
  // Nobody else is waiting, so the loser plays the winner again.
  if (loserBack && queue.length === 1) return startNext(next, loserId, now);
  return startWalk(next);
}

/**
 * Put the table back as it was before the last finished game. People added since stay,
 * at the back of the line, and renamed people keep their new names. One level only.
 */
function undo(state: SessionState): SessionState {
  const before = state.previous;
  if (before === null) return state;
  const now = new Map(state.players.map((p) => [p.id, p]));
  const restored = before.players.map((p) => ({ ...p, name: now.get(p.id)?.name ?? p.name }));
  const added = state.players.filter((p) => !before.players.some((q) => q.id === p.id));
  const stillHere = added.filter((p) => p.status !== 'gone');
  return {
    ...before,
    players: [
      ...restored,
      ...added.map((p) => ({
        ...p,
        status: p.status === 'gone' ? ('gone' as const) : ('waiting' as const),
      })),
    ],
    queue: [...before.queue, ...stillHere.map((p) => p.id)],
    previous: null,
  };
}

function decide(
  state: SessionState,
  playerId: PlayerId,
  choice: 'up' | 'circle' | 'left',
  now: number,
): SessionState {
  if (state.phase !== 'choosingNext' || state.asking !== playerId) return state;
  const index = state.queue.indexOf(playerId);
  if (index < 0) return state;
  if (choice === 'up') return startNext(state, playerId, now);
  if (choice === 'circle') return askAt(setStatus(state, playerId, 'circled'), index + 1);
  const left = setStatus(
    { ...state, queue: state.queue.filter((q) => q !== playerId) },
    playerId,
    'gone',
  );
  return askAt(left, index);
}

function returnFromCircle(state: SessionState, id: PlayerId): SessionState {
  const p = state.players.find((x) => x.id === id);
  if (p?.status !== 'circled') return state;
  const back = setStatus(state, id, 'waiting');
  // The line had run dry: they are asked at once.
  return state.phase === 'waiting' && state.number > 0 ? startWalk(back) : back;
}

export function reduce(state: SessionState, event: SessionEvent, now: number): SessionState {
  switch (event.type) {
    case 'addPlayer':
      return addPlayer(state, event.id, event.name, now);
    case 'editPlayer': {
      const name = cleanName(event.name);
      if (name === '' || !exists(state, event.id)) return state;
      return {
        ...state,
        players: state.players.map((p): Player => (p.id === event.id ? { ...p, name } : p)),
      };
    }
    case 'removePlayer':
      return removePlayer(state, event.id);
    case 'chooseSuit': {
      if (state.phase !== 'break' && state.phase !== 'playing') return state;
      const side = sideOf(state, event.solidsId);
      if (side === null) return state;
      return { ...state, solids: side, phase: 'playing', resumePhase: 'playing' };
    }
    case 'finishOpen':
      if (state.phase !== 'break' && state.phase !== 'playing') return state;
      return { ...state, phase: 'choosingWinner', resumePhase: state.phase, shot: null };
    case 'finishCancel':
      return state.phase === 'choosingWinner' ? { ...state, phase: state.resumePhase } : state;
    case 'finishWinner':
      return finishWinner(state, event.winnerId, event.loserBack, event.winnerLeaves === true, now);
    case 'undo':
      return undo(state);
    case 'shotTap':
      if (state.phase !== 'playing' || state[event.side] === null) return state;
      if (state.shot?.side === event.side) return state;
      return { ...state, shot: { side: event.side, startedAt: now } };
    case 'swapSuits':
      if (state.phase !== 'playing' || state.solids === null) return state;
      return { ...state, solids: state.solids === 'left' ? 'right' : 'left' };
    case 'decide':
      return decide(state, event.playerId, event.choice, now);
    case 'returnFromCircle':
      return returnFromCircle(state, event.id);
  }
}
