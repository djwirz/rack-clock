import { LitElement, css, html, nothing } from 'lit';
import type { TemplateResult } from 'lit';
import { beepDue, elapsedMs, formatElapsed, shotRemainingMs } from '../core/clock.ts';
import { newMatch, matchState, scoreRack, setFirstBreaker, undoRack } from '../core/match.ts';
import type { MatchSession, NewMatch } from '../core/match.ts';
import { reduce } from '../core/reduce.ts';
import { headToHead, racks, recentNames, streak } from '../core/stats.ts';
import type { Choice, Player, PlayerId, SessionEvent, SessionState, Side } from '../core/types.ts';
import {
  deleteMatch,
  getActive,
  listMatches,
  loadMatch,
  saveMatch,
  setActive,
} from '../store/matches.ts';
import { clear, load, save } from '../store/persist.ts';
import { loadSettings, saveSettings } from '../store/settings.ts';
import type { Settings } from '../store/settings.ts';
import {
  canTransfer,
  decodeSession,
  encodeSession,
  payloadFromHash,
  sessionLink,
} from '../transfer/codec.ts';
import '@djwirzz/components/ball';
import '@djwirzz/components/ring';
import './rc-name-sheet.ts';
import { LOAD_MESSAGES, loadFromHash, parseLoad } from '../transfer/playnow.ts';
import type { LoadError } from '../transfer/playnow.ts';
import './rc-match.ts';
import './rc-match-setup.ts';
import './rc-menu.ts';
import './rc-queue.ts';
import './rc-share.ts';
import '@djwirzz/components/sheet';
import { beep, unlockAudio } from './audio.ts';
import type { MatchStart } from './rc-match-setup.ts';
import type { MenuAction } from './rc-menu.ts';
import { buttons, tokens } from './styles.ts';
import { holdWake, releaseWake, wakeSupported } from './wake.ts';

type Sheet =
  | { kind: 'name'; id: PlayerId | null }
  | { kind: 'menu' }
  | { kind: 'match-setup' }
  | { kind: 'match-list' }
  | { kind: 'play'; match: NewMatch | null; error: LoadError | null; saved: MatchSession | null }
  | { kind: 'share'; link: string; failed: boolean }
  | { kind: 'import'; state: SessionState | null; decodedAt: number }
  | null;

function newId(): string {
  return typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `p${String(Date.now())}${String(Math.floor(Math.random() * 1e6))}`;
}

export class RcApp extends LitElement {
  static override properties = {
    state: { state: true },
    now: { state: true },
    sheet: { state: true },
    loserBack: { state: true },
    settings: { state: true },
    winnerLeaves: { state: true },
    match: { state: true },
    saved: { state: true },
  };
  declare state: SessionState;
  declare now: number;
  declare sheet: Sheet;
  declare loserBack: boolean;
  declare settings: Settings;
  declare winnerLeaves: boolean;
  /** The match on the table, or null for the casual table. */
  declare match: MatchSession | null;
  /** Saved matches, for the menu's count and list. */
  declare saved: MatchSession[];

  #timer: number | undefined;
  /** The last time left seen on the running ring, to sound the beep once as it crosses. */
  #seen: { key: string; ms: number } | null = null;

  constructor() {
    super();
    this.state = load(localStorage);
    this.now = Date.now();
    this.sheet = null;
    this.loserBack = true;
    this.settings = loadSettings(localStorage);
    this.winnerLeaves = false;
    this.saved = listMatches(localStorage);
    const active = getActive(localStorage);
    this.match = active === null ? null : loadMatch(localStorage, active);
  }

  static override styles = [
    tokens,
    buttons,
    css`
      :host {
        display: grid;
        grid-template-columns: minmax(0, 1fr);
        grid-template-rows: 1fr auto;
        height: 100dvh;
        background: var(--bg);
        color: var(--text);
        font-family: var(--font);
        user-select: none;
        -webkit-user-select: none;
      }
      .table {
        display: grid;
        grid-template-columns: 1fr minmax(180px, 1.1fr) 1fr;
        min-height: 0;
        padding: max(8px, env(safe-area-inset-top)) max(8px, env(safe-area-inset-right)) 4px
          max(8px, env(safe-area-inset-left));
        position: relative;
      }
      .head {
        display: none;
      }
      .half {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 6px;
        min-width: 0;
        min-height: 0;
      }
      .ball {
        width: min(34vh, 30vw);
        height: min(34vh, 30vw);
        padding: 0;
        background: none;
        border-radius: 50%;
      }
      .ball[disabled] {
        cursor: default;
      }
      .racks {
        font-size: clamp(14px, 4.2vh, 22px);
        color: var(--dim);
      }
      .racks b {
        color: var(--text);
        font-size: 1.25em;
      }
      .streak {
        font-size: clamp(11px, 3.4vh, 14px);
        padding: 3px 12px;
        border-radius: 999px;
        background: var(--green-800);
        color: #8fe8b3;
        min-height: 1.4em;
      }
      .streak.none {
        visibility: hidden;
      }
      .middle {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 4px;
        border-inline: 1px solid var(--line);
        text-align: center;
        min-width: 0;
      }
      .small {
        font-size: clamp(11px, 3.4vh, 14px);
        letter-spacing: 0.16em;
        color: var(--dim);
        text-transform: uppercase;
      }
      .clock {
        font-size: clamp(34px, 17vh, 76px);
        font-weight: 800;
        font-variant-numeric: tabular-nums;
        line-height: 1.05;
      }
      .h2h {
        font-size: clamp(18px, 7vh, 32px);
        font-weight: 800;
        white-space: nowrap;
        max-width: 100%;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .h2h em {
        font-style: normal;
        color: var(--green-300);
        padding: 0 0.3em;
      }
      .breaks {
        font-size: clamp(14px, 4.4vh, 20px);
        font-weight: 700;
        color: var(--green-300);
      }
      .hint {
        font-size: clamp(11px, 3.4vh, 14px);
        color: var(--dim);
      }
      /* Held upright: the balls sit side by side, with the clock block under them. */
      @media (orientation: portrait) {
        .table {
          grid-template-columns: 1fr 1fr;
          grid-template-rows: auto auto auto;
          grid-template-areas: 'head head' 'left right' 'mid mid';
          align-content: start;
          overflow-y: auto;
          padding-top: max(8px, env(safe-area-inset-top));
        }
        .head {
          grid-area: head;
          display: flex;
          align-items: center;
          min-height: 48px;
          padding: 0 56px 0 8px;
          font-size: 14px;
          letter-spacing: 0.16em;
          text-transform: uppercase;
          color: var(--dim);
        }
        .half.left {
          grid-area: left;
        }
        .half.right {
          grid-area: right;
        }
        .middle {
          grid-area: mid;
          border-inline: 0;
          border-top: 1px solid var(--line);
          margin-top: 12px;
          padding: 12px 8px;
          gap: 8px;
        }
        .middle .gamelabel {
          display: none;
        }
        .half {
          min-height: auto;
          justify-content: flex-start;
        }
        .ball {
          width: min(44vw, 26dvh);
          height: min(44vw, 26dvh);
        }
        .racks {
          font-size: 18px;
        }
        .streak {
          font-size: 13px;
        }
        .clock {
          font-size: clamp(44px, 9dvh, 80px);
        }
        .h2h {
          font-size: clamp(20px, 3.4dvh, 30px);
        }
        .breaks {
          font-size: 20px;
        }
        .hint,
        .small {
          font-size: 14px;
        }
        .middle > .btn {
          align-self: stretch;
          min-height: 56px;
          font-size: 20px;
        }
      }
      .menu {
        position: absolute;
        top: max(6px, env(safe-area-inset-top));
        right: max(6px, env(safe-area-inset-right));
        width: 48px;
        height: 48px;
        background: none;
        color: var(--dim);
        font-size: 26px;
      }
      .col {
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .names {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 12px;
      }
      .names .btn,
      .choices .btn {
        min-height: 72px;
        font-size: 28px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .choices {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: 10px;
      }
      .summary {
        font-size: 22px;
        font-weight: 700;
        margin: 0 0 8px;
      }
      .check {
        display: flex;
        align-items: center;
        gap: 12px;
        min-height: 48px;
        font-size: 18px;
      }
      .check input {
        width: 26px;
        height: 26px;
        accent-color: var(--green-500);
      }
      .asked {
        font-size: 34px;
        font-weight: 800;
        text-align: center;
        margin: 4px 0 8px;
      }
      .note {
        color: var(--dim);
        font-size: 14px;
        margin: 0;
      }
    `,
  ];

  override connectedCallback(): void {
    super.connectedCallback();
    this.#timer = window.setInterval(() => {
      this.now = Date.now();
    }, 1000);
    void this.#readLink();
    window.addEventListener('hashchange', this.#onHash);
    this.addEventListener('pointerdown', this.#onTap);
    void this.#syncWake();
    document.addEventListener('visibilitychange', this.#onVisible);
  }
  override disconnectedCallback(): void {
    window.clearInterval(this.#timer);
    document.removeEventListener('visibilitychange', this.#onVisible);
    window.removeEventListener('hashchange', this.#onHash);
    this.removeEventListener('pointerdown', this.#onTap);
    super.disconnectedCallback();
  }
  // A link opened in a tab that is already showing the app only changes the # part.
  #onHash = (): void => {
    void this.#readLink();
  };
  #onVisible = (): void => {
    this.now = Date.now();
    void this.#syncWake();
  };
  // Audio and the wake lock may only start after a tap, so every tap tries.
  #onTap = (): void => {
    unlockAudio();
    void this.#syncWake();
  };
  async #syncWake(): Promise<void> {
    if (this.settings.keepAwake) await holdWake();
    else await releaseWake();
  }

  override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has('now') || changed.has('state')) this.#checkBeep();
  }
  #checkBeep(): void {
    const { shot } = this.state;
    if (shot === null) {
      this.#seen = null;
      return;
    }
    const ms = shotRemainingMs(shot, this.settings.shotSeconds * 1000, this.now) ?? 0;
    const key = `${shot.side}${String(shot.startedAt)}`;
    const before = this.#seen?.key === key ? this.#seen.ms : null;
    if (this.settings.shotClock && this.settings.beep && beepDue(before, ms)) beep();
    this.#seen = { key, ms };
  }

  #setSettings(next: Settings): void {
    this.settings = next;
    saveSettings(localStorage, next);
    void this.#syncWake();
  }

  #menuAction(action: MenuAction): void {
    const close = () => {
      this.sheet = null;
    };
    switch (action) {
      case 'beep-test':
        unlockAudio();
        beep();
        return;
      case 'swap':
        this.#dispatch({ type: 'swapSuits' });
        close();
        return;
      case 'undo':
        this.#dispatch({ type: 'undo' });
        close();
        return;
      case 'move':
        void this.#openShare();
        return;
      case 'match-new':
        this.sheet = { kind: 'match-setup' };
        return;
      case 'match-list':
        this.saved = listMatches(localStorage);
        this.sheet = { kind: 'match-list' };
        return;
      case 'new':
        clear(localStorage);
        this.state = load(localStorage);
        close();
        return;
      case 'close':
        close();
    }
  }

  /** Show this match (or the casual table for null) and remember which. */
  #openMatch(m: MatchSession | null): void {
    this.match = m;
    setActive(localStorage, m?.id ?? null);
    this.saved = listMatches(localStorage);
  }

  #changeMatch(m: MatchSession): void {
    this.match = m;
    saveMatch(localStorage, m);
    this.saved = listMatches(localStorage);
  }

  #startMatch(start: MatchStart): void {
    const [pa, pb] = [newId(), newId()];
    const m = newMatch(
      {
        id: newId(),
        players: [
          { id: pa, name: start.names[0] },
          { id: pb, name: start.names[1] },
        ],
        raceTo: start.raceTo,
        ...(start.breakRule === undefined ? {} : { breakRule: start.breakRule }),
        firstBreaker: start.firstBreaker,
      },
      Date.now(),
    );
    this.sheet = null;
    if (m === null) return;
    saveMatch(localStorage, m);
    this.#openMatch(m);
  }

  /** A match from a link (ADR 0014): ask first; carry on with a saved one, never overwrite it. */
  #playSheet(): TemplateResult | typeof nothing {
    const sheet = this.sheet;
    if (sheet?.kind !== 'play') return nothing;
    const close = () => {
      this.sheet = null;
    };
    const m = sheet.match;
    if (m === null || sheet.error !== null) {
      return html`<pb-sheet
        open
        hide-close
        placement="orientation"
        label="Match link"
        @pb-close=${close}
      >
        <p class="note">${LOAD_MESSAGES[sheet.error ?? 'bad']}</p>
        <div class="col"><button class="btn primary" @click=${close}>OK</button></div>
      </pb-sheet>`;
    }
    const [a, b] = m.players;
    const saved = sheet.saved;
    return html`<pb-sheet
      open
      hide-close
      placement="orientation"
      label=${saved === null ? 'Open this match?' : 'Match already on this phone'}
      @pb-close=${close}
    >
      <p class="summary">${a.name} vs ${b.name}, race to ${String(m.raceTo)}</p>
      ${
        saved === null
          ? html`<p class="note">It opens as a match of its own. The casual table is untouched.</p>`
          : html`<p class="note">
              This match is already on this phone. Carrying on where you left off.
            </p>`
      }
      <div class="col">
        <button
          class="btn primary"
          @click=${() => {
            const mine = saved ?? newMatch(m, Date.now());
            close();
            if (mine === null) return;
            if (saved === null) saveMatch(localStorage, mine);
            this.#openMatch(mine);
          }}
        >
          ${saved === null ? 'Start the match' : 'Carry on'}
        </button>
        <button class="btn quiet" @click=${close}>Not now</button>
      </div>
    </pb-sheet>`;
  }

  #matchSetupSheet(): TemplateResult | typeof nothing {
    if (this.sheet?.kind !== 'match-setup') return nothing;
    const close = () => {
      this.sheet = null;
    };
    return html`<pb-sheet open hide-close placement="top" label="Quick match" @pb-close=${close}>
      <rc-match-setup
        @match-start=${(e: CustomEvent<MatchStart>) => {
          this.#startMatch(e.detail);
        }}
        @sheet-close=${close}
      ></rc-match-setup>
    </pb-sheet>`;
  }

  #matchListSheet(): TemplateResult | typeof nothing {
    if (this.sheet?.kind !== 'match-list') return nothing;
    const close = () => {
      this.sheet = null;
    };
    return html`<pb-sheet
      open
      hide-close
      placement="orientation"
      label="Matches on this phone"
      @pb-close=${close}
    >
      <div class="col">
        ${this.saved.map((m) => {
          const s = matchState(m);
          const [p1, p2] = m.setup.players;
          return html`<button
            class="btn"
            @click=${() => {
              this.#openMatch(m);
              close();
            }}
          >
            ${p1.name} ${String(s.score[0])}–${String(s.score[1])}
            ${p2.name}${s.status === 'inProgress' ? '' : ' (provisional)'}
          </button>`;
        })}
        <button class="btn quiet" @click=${close}>Close</button>
      </div>
    </pb-sheet>`;
  }

  #matchView(m: MatchSession): TemplateResult {
    return html`<rc-match
        .match=${m}
        @match-rack=${(e: CustomEvent<string>) => {
          this.#changeMatch(scoreRack(m, e.detail, newId(), Date.now()));
        }}
        @match-undo=${() => {
          this.#changeMatch(undoRack(m));
        }}
        @match-first=${(e: CustomEvent<string>) => {
          this.#changeMatch(setFirstBreaker(m, e.detail));
        }}
        @match-back=${() => {
          this.#openMatch(null);
        }}
        @match-end=${() => {
          deleteMatch(localStorage, m.id);
          this.#openMatch(null);
        }}
      ></rc-match>
      ${this.#importSheet()} ${this.#playSheet()}`;
  }

  #dispatch(event: SessionEvent): void {
    this.now = Date.now();
    this.state = reduce(this.state, event, this.now);
    save(localStorage, this.state);
  }

  /** A link to a session opens a sheet; nothing changes until the person agrees. */
  async #readLink(): Promise<void> {
    const play = loadFromHash(location.hash);
    if (play !== null) {
      history.replaceState(null, '', location.pathname + location.search);
      const r = parseLoad(play);
      this.sheet = r.ok
        ? { kind: 'play', match: r.match, error: null, saved: loadMatch(localStorage, r.match.id) }
        : { kind: 'play', match: null, error: r.error, saved: null };
      return;
    }
    const payload = payloadFromHash(location.hash);
    if (payload === null) return;
    // Take it out of the address so a reload or a bookmark does not offer it again.
    history.replaceState(null, '', location.pathname + location.search);
    const now = Date.now();
    this.sheet = { kind: 'import', state: await decodeSession(payload, now), decodedAt: now };
  }

  async #openShare(): Promise<void> {
    const now = Date.now();
    try {
      const payload = await encodeSession(this.state, now);
      const base = location.origin + location.pathname;
      this.sheet = { kind: 'share', link: sessionLink(base, payload), failed: false };
    } catch {
      this.sheet = { kind: 'share', link: '', failed: true };
    }
  }

  #shareSheet(): TemplateResult | typeof nothing {
    if (this.sheet?.kind !== 'share') return nothing;
    const close = () => {
      this.sheet = null;
    };
    return html`<pb-sheet
      open
      hide-close
      placement="orientation"
      label="Move session to another phone"
      @pb-close=${close}
    >
      <rc-share
        .link=${this.sheet.link}
        .failed=${this.sheet.failed}
        @share-close=${close}
        @share-clear=${() => {
          clear(localStorage);
          this.state = load(localStorage);
          close();
        }}
      ></rc-share>
    </pb-sheet>`;
  }

  #importSheet(): TemplateResult | typeof nothing {
    const sheet = this.sheet;
    if (sheet?.kind !== 'import') return nothing;
    const close = () => {
      this.sheet = null;
    };
    const c = sheet.state;
    if (c === null) {
      return html`<pb-sheet
        open
        hide-close
        placement="orientation"
        label="Session link"
        @pb-close=${close}
      >
        <p class="note">That link didn’t work. This phone’s session is untouched.</p>
        <div class="col"><button class="btn primary" @click=${close}>OK</button></div>
      </pb-sheet>`;
    }
    const name = (id: PlayerId | null) => c.players.find((p) => p.id === id)?.name;
    const table = [name(c.left), name(c.right)].filter((n) => n !== undefined);
    const summary =
      c.number === 0
        ? `Sign-up: ${String(c.players.length)} ${c.players.length === 1 ? 'name' : 'names'}`
        : `Game ${String(c.number)}${table.length === 2 ? `: ${table.join(' vs ')}` : ''}, ${String(c.queue.length)} in line, ${String(c.results.length)} ${c.results.length === 1 ? 'game' : 'games'} played`;
    const hasOwn = this.state.players.length > 0;
    return html`<pb-sheet
      open
      hide-close
      placement="orientation"
      label="Open this session here?"
      @pb-close=${close}
    >
      <p class="summary">${summary}</p>
      ${
        hasOwn
          ? html`<p class="note">This phone has a session too. Opening this one replaces it.</p>`
          : ''
      }
      <div class="col">
        <button
          class="btn primary"
          @click=${() => {
            // The clock waits while the sheet is open.
            const late = Date.now() - sheet.decodedAt;
            this.state = { ...c, startedAt: c.startedAt === null ? null : c.startedAt + late };
            save(localStorage, this.state);
            this.now = Date.now();
            close();
          }}
        >
          Open it here
        </button>
        <button class="btn quiet" @click=${close}>Keep this phone’s session</button>
      </div>
    </pb-sheet>`;
  }

  #player(id: PlayerId | null): Player | undefined {
    return id === null ? undefined : this.state.players.find((p) => p.id === id);
  }

  #suit(side: Side): 'solid' | 'stripe' | 'plain' {
    const { solids, phase } = this.state;
    if (solids === null || phase === 'waiting') return 'plain';
    return solids === side ? 'solid' : 'stripe';
  }

  #half(side: Side): TemplateResult {
    const id = this.state[side];
    const p = this.#player(id);
    if (p === undefined) {
      // Everything is added from the strip along the bottom, so an empty half only says so.
      return html`<div class="half ${side}">
        <div class="small">${this.state.number > 0 ? 'Waiting for a player' : 'Sign up below'}</div>
      </div>`;
    }
    const { phase, shot } = this.state;
    const pickable = phase === 'break' || phase === 'playing';
    // With the shot clock on, a tap during play runs the ring; the suit is set at the break.
    const ringTap = phase === 'playing' && this.settings.shotClock;
    const s = streak(this.state, p.id);
    const limit = this.settings.shotSeconds * 1000;
    const left = shot?.side === side ? shotRemainingMs(shot, limit, this.now) : null;
    return html`<div class="half ${side}">
      <button
        class="ball"
        ?disabled=${!pickable}
        aria-label=${ringTap ? `${p.name}, start shot clock` : pickable ? `${p.name} has solids` : p.name}
        @click=${() => {
          if (ringTap) this.#dispatch({ type: 'shotTap', side });
          else this.#dispatch({ type: 'chooseSuit', solidsId: p.id });
        }}
      >
        <pb-ball .name=${p.name} .suit=${this.#suit(side)}>
          ${
            left === null
              ? nothing
              : html`<pb-ring
                  slot="ring"
                  .remaining=${left / limit}
                  eased
                  .summary=${
                    left === 0
                      ? `${p.name}: shot clock out`
                      : `${p.name}: ${String(Math.ceil(left / 1000))} seconds left on the shot clock`
                  }
                ></pb-ring>`
          }
        </pb-ball>
      </button>
      <div class="racks">
        <b>${racks(this.state, p.id)}</b> ${racks(this.state, p.id) === 1 ? 'rack' : 'racks'}
        tonight
      </div>
      <div class="streak ${s >= 2 ? '' : 'none'}">won ${s} in a row</div>
    </div>`;
  }

  #headLabel(): string {
    const { number } = this.state;
    return number > 0 ? `Game ${String(number)}` : 'rack-clock';
  }

  #middle(): TemplateResult {
    const { state: s } = this;
    const l = this.#player(s.left);
    const r = this.#player(s.right);
    const both = l !== undefined && r !== undefined;
    const record = both ? headToHead(s, l.id, r.id) : null;
    const breaker = this.#player(s.breaker);
    const onGame = s.phase === 'break' || s.phase === 'playing' || s.phase === 'choosingWinner';
    return html`<div class="middle">
      <div class="small gamelabel">${this.#headLabel()}</div>
      ${
        onGame && breaker !== undefined && s.phase === 'break'
          ? html`<div class="breaks">${breaker.name} breaks</div>`
          : nothing
      }
      <div class="clock" aria-label="Game clock">
        ${formatElapsed(onGame || s.phase === 'choosingNext' ? elapsedMs(s.startedAt, this.now) : 0)}
      </div>
      ${s.phase === 'break' ? html`<div class="hint">Tap the player who has solids</div>` : nothing}
      ${
        s.phase === 'playing' && this.settings.shotClock && s.shot === null
          ? html`<div class="hint">Tap a ball to start the shot clock</div>`
          : nothing
      }
      ${
        record !== null && both
          ? html`<div class="small">Tonight</div>
              <div class="h2h">
                ${l.name}<em>${String(record.a)} – ${String(record.b)}</em>${r.name}
              </div>`
          : nothing
      }
      ${
        s.number > 0
          ? html` <button
              class="btn primary"
              style="margin-top: 8px"
              ?disabled=${!both || !(s.phase === 'break' || s.phase === 'playing')}
              @click=${() => {
                this.#dispatch({ type: 'finishOpen' });
              }}
            >
              Finish game
            </button>`
          : nothing
      }
    </div>`;
  }

  #finishSheet(): TemplateResult | typeof nothing {
    const { state: s } = this;
    if (s.phase === 'choosingWinner') {
      const l = this.#player(s.left);
      const r = this.#player(s.right);
      if (l === undefined || r === undefined) return nothing;
      return html`<pb-sheet
        open
        hide-close
        placement="orientation"
        label="Who won?"
        @pb-close=${() => {
          this.#dispatch({ type: 'finishCancel' });
        }}
      >
        <div class="col">
          <div class="names">
            ${[l, r].map(
              (p) =>
                html`<button
                  class="btn primary"
                  @click=${() => {
                    this.#dispatch({
                      type: 'finishWinner',
                      winnerId: p.id,
                      loserBack: this.loserBack,
                      winnerLeaves: this.winnerLeaves,
                    });
                    // The boxes are for this game only.
                    this.loserBack = true;
                    this.winnerLeaves = false;
                  }}
                >
                  ${p.name}
                </button>`,
            )}
          </div>
          ${
            this.winnerLeaves
              ? nothing
              : html`<label class="check">
                  <input
                    type="checkbox"
                    .checked=${this.loserBack}
                    @change=${(e: Event) => {
                      this.loserBack = (e.target as HTMLInputElement).checked;
                    }}
                  />
                  Loser is back in line
                </label>`
          }
          <label class="check">
            <input
              type="checkbox"
              .checked=${this.winnerLeaves}
              @change=${(e: Event) => {
                this.winnerLeaves = (e.target as HTMLInputElement).checked;
              }}
            />
            Winner leaves
          </label>
          <button
            class="btn quiet"
            @click=${() => {
              this.#dispatch({ type: 'finishCancel' });
            }}
          >
            Cancel
          </button>
        </div>
      </pb-sheet>`;
    }
    if (s.phase === 'choosingNext') {
      const asked = this.#player(s.asking);
      if (asked === undefined) return nothing;
      const choose = (choice: Choice) => () => {
        this.#dispatch({ type: 'decide', playerId: asked.id, choice });
      };
      return html`<pb-sheet
        open
        hide-close
        placement="orientation"
        label="Next in line"
        @pb-close=${(e: Event) => {
          e.preventDefault();
        }}
      >
        <div class="col">
          <div class="asked">${asked.name}</div>
          <div class="choices">
            <button class="btn primary" @click=${choose('up')}>Up</button>
            <button class="btn" @click=${choose('circle')}>Circle</button>
            <button class="btn" @click=${choose('left')}>Left</button>
          </div>
          <p class="note">
            Up plays now. Circle keeps their place and the next person plays. Left is off the list.
          </p>
        </div>
      </pb-sheet>`;
    }
    return nothing;
  }

  #nameSheet(): TemplateResult | typeof nothing {
    if (this.sheet?.kind !== 'name') return nothing;
    const id = this.sheet.id;
    const p = this.#player(id);
    const close = () => {
      this.sheet = null;
    };
    return html`<pb-sheet
      open
      hide-close
      placement="top"
      label=${p === undefined ? 'Add a name' : 'Edit name'}
      @pb-close=${close}
      @sheet-close=${close}
    >
      <rc-name-sheet
        .name=${p?.name ?? ''}
        .editing=${p !== undefined}
        .circled=${p?.status === 'circled'}
        .recent=${recentNames(this.state)}
        @name-save=${(e: CustomEvent<string>) => {
          this.#dispatch(
            p === undefined
              ? { type: 'addPlayer', id: newId(), name: e.detail }
              : { type: 'editPlayer', id: p.id, name: e.detail },
          );
          close();
        }}
        @name-remove=${() => {
          if (p !== undefined) this.#dispatch({ type: 'removePlayer', id: p.id });
          close();
        }}
        @name-back=${() => {
          if (p !== undefined) this.#dispatch({ type: 'returnFromCircle', id: p.id });
          close();
        }}
      ></rc-name-sheet>
    </pb-sheet>`;
  }

  #menuSheet(): TemplateResult | typeof nothing {
    if (this.sheet?.kind !== 'menu') return nothing;
    const close = () => {
      this.sheet = null;
    };
    return html`<pb-sheet open hide-close placement="orientation" label="Menu" @pb-close=${close}>
      <rc-menu
        .settings=${this.settings}
        .wakeSupported=${wakeSupported()}
        .canMove=${canTransfer()}
        .canSwap=${this.state.phase === 'playing' && this.state.solids !== null}
        .matchCount=${this.saved.length}
        .undoGame=${this.state.previous?.number ?? null}
        build=${__BUILD_ID__}
        @settings-change=${(e: CustomEvent<Settings>) => {
          this.#setSettings(e.detail);
        }}
        @menu-action=${(e: CustomEvent<MenuAction>) => {
          this.#menuAction(e.detail);
        }}
      ></rc-menu>
    </pb-sheet>`;
  }

  override render(): TemplateResult {
    if (this.match !== null) return this.#matchView(this.match);
    // Before the first game the strip is the sign-up list: the first two will play.
    const ids =
      this.state.number === 0
        ? [this.state.left, this.state.right, ...this.state.queue]
        : this.state.queue;
    const line = ids.map((id) => this.#player(id)).filter((p): p is Player => p !== undefined);
    return html`
      <div class="table">
        <div class="head">${this.#headLabel()}</div>
        ${this.#half('left')} ${this.#middle()} ${this.#half('right')}
        <button
          class="menu"
          aria-label="Menu"
          @click=${() => {
            this.sheet = { kind: 'menu' };
          }}
        >
          ☰
        </button>
      </div>
      <rc-queue
        .people=${line}
        .signUp=${this.state.number === 0}
        @chip-tap=${(e: CustomEvent<string>) => {
          this.sheet = { kind: 'name', id: e.detail };
        }}
        @chip-add=${() => {
          this.sheet = { kind: 'name', id: null };
        }}
      ></rc-queue>
      ${this.#finishSheet()} ${this.#nameSheet()} ${this.#menuSheet()} ${this.#shareSheet()}
      ${this.#importSheet()} ${this.#playSheet()} ${this.#matchSetupSheet()}
      ${this.#matchListSheet()}
    `;
  }
}
customElements.define('rc-app', RcApp);
