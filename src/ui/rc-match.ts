import { LitElement, css, html, nothing } from 'lit';
import type { TemplateResult } from 'lit';
import { breaker, canUndo, matchState } from '../core/match.ts';
import type { MatchSession } from '../core/match.ts';
import './rc-ball.ts';
import '@djwirzz/components/sheet';
import { buttons } from './styles.ts';

type Panel = 'menu' | 'first' | 'end' | null;

/** The match table: one half per player, the score as the big number, no queue. */
export class RcMatch extends LitElement {
  static override properties = {
    match: { attribute: false },
    panel: { state: true },
  };
  declare match: MatchSession;
  declare panel: Panel;

  constructor() {
    super();
    this.panel = null;
  }

  static override styles = [
    buttons,
    css`
      :host {
        display: block;
        height: 100dvh;
        background: var(--bg);
        color: var(--text);
        font-family: var(--font);
        user-select: none;
        -webkit-user-select: none;
      }
      .table {
        position: relative;
        box-sizing: border-box;
        height: 100%;
        display: grid;
        grid-template-columns: 1fr minmax(180px, 1.1fr) 1fr;
        padding: max(8px, env(safe-area-inset-top)) max(8px, env(safe-area-inset-right))
          max(8px, env(safe-area-inset-bottom)) max(8px, env(safe-area-inset-left));
      }
      .half,
      .middle {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 8px;
        min-width: 0;
        min-height: 0;
      }
      .middle {
        border-inline: 1px solid var(--line);
        text-align: center;
      }
      .ball {
        display: block;
        width: min(30vh, 26vw);
        height: min(30vh, 26vw);
      }
      .score {
        font-size: clamp(40px, 20vh, 96px);
        font-weight: 800;
        font-variant-numeric: tabular-nums;
        line-height: 1;
      }
      .small {
        font-size: clamp(11px, 3.4vh, 14px);
        letter-spacing: 0.16em;
        color: var(--dim);
        text-transform: uppercase;
      }
      .race {
        font-size: clamp(20px, 8vh, 34px);
        font-weight: 800;
      }
      .breaks {
        font-size: clamp(14px, 4.4vh, 20px);
        font-weight: 700;
        color: var(--green-300);
      }
      .won {
        min-height: 56px;
        padding: 0 18px;
        font-size: 20px;
      }
      .result {
        margin: 0;
        font-size: clamp(18px, 6vh, 28px);
        font-weight: 800;
        color: var(--green-300);
      }
      .note {
        margin: 0;
        padding: 0 8px;
        font-size: 14px;
        color: var(--dim);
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
      .names .btn {
        min-height: 72px;
        font-size: 26px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .names .btn[aria-pressed='true'] {
        background: var(--green-700);
        box-shadow: inset 0 0 0 3px var(--green-300);
      }
      @media (orientation: portrait) {
        .table {
          grid-template-columns: 1fr 1fr;
          grid-template-rows: auto auto;
          grid-template-areas: 'left right' 'mid mid';
          align-content: start;
          overflow-y: auto;
          padding-top: 56px;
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
        }
        .ball {
          width: min(44vw, 24dvh);
          height: min(44vw, 24dvh);
        }
        .score {
          font-size: clamp(56px, 12dvh, 96px);
        }
        .race {
          font-size: 24px;
        }
        .breaks,
        .small,
      `,
  ];

  #fire(name: string, detail?: unknown): void {
    this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
  }

  #half(index: 0 | 1, side: 'left' | 'right', over: boolean) {
    const p = this.match.setup.players[index];
    const score = matchState(this.match).score[index];
    return html`<div class="half ${side}">
      <rc-ball class="ball" .name=${p.name} suit="plain"></rc-ball>
      <div class="score" aria-label="${p.name}'s racks">${String(score)}</div>
      <button
        class="btn primary won"
        ?disabled=${over}
        @click=${() => {
          this.#fire('match-rack', p.id);
        }}
      >
        ${p.name} won the rack
      </button>
    </div>`;
  }

  #middle(): TemplateResult {
    const m = this.match;
    const s = matchState(m);
    const [p1, p2] = m.setup.players;
    const next = breaker(m);
    const nextName = m.setup.players.find((p) => p.id === next)?.name;
    const winner = m.setup.players.find((p) => p.id === s.winner);
    const high = Math.max(...s.score);
    const low = Math.min(...s.score);
    return html`<div class="middle">
      <div class="small">Quick match</div>
      <div class="race">Race to ${String(m.setup.raceTo)}</div>
      ${winner === undefined ? html`<div class="small">Rack ${String(s.racks.length + 1)}</div>` : nothing}
      ${
        winner === undefined
          ? nextName === undefined
            ? nothing
            : html`<div class="breaks">${nextName} breaks</div>`
          : html`<p class="result">
                Provisional: ${winner.name} wins ${String(high)}–${String(low)}
              </p>
              <p class="note">
                ${p1.name} and ${p2.name}: the other player confirms the result in the tournament
                app, when there is one. Nothing is sent from here.
              </p>`
      }
    </div>`;
  }

  #panel(): TemplateResult | typeof nothing {
    const m = this.match;
    const close = () => {
      this.panel = null;
    };
    if (this.panel === 'menu') {
      return html`<pb-sheet
        open
        hide-close
        placement="orientation"
        label="Match menu"
        @pb-close=${close}
      >
        <div class="col">
          <button
            class="btn"
            ?disabled=${!canUndo(m)}
            @click=${() => {
              this.#fire('match-undo');
              close();
            }}
          >
            Undo last rack
          </button>
          ${
            m.setup.breakRule !== undefined && m.setup.breakRule !== 'none'
              ? html`<button
                  class="btn"
                  @click=${() => {
                    this.panel = 'first';
                  }}
                >
                  Change who breaks first
                </button>`
              : nothing
          }
          <button
            class="btn"
            @click=${() => {
              this.#fire('match-back');
              close();
            }}
          >
            Back to the casual table
          </button>
          <button
            class="btn"
            @click=${() => {
              this.panel = 'end';
            }}
          >
            End match
          </button>
          <button class="btn quiet" @click=${close}>Close</button>
        </div>
      </pb-sheet>`;
    }
    if (this.panel === 'first') {
      return html`<pb-sheet
        open
        hide-close
        placement="orientation"
        label="Who breaks first?"
        @pb-close=${close}
      >
        <div class="col">
          <div class="names">
            ${m.setup.players.map(
              (p) =>
                html`<button
                  class="btn"
                  aria-pressed=${String(m.firstBreaker === p.id)}
                  @click=${() => {
                    this.#fire('match-first', p.id);
                    close();
                  }}
                >
                  ${p.name}
                </button>`,
            )}
          </div>
          <p class="note">
            This only changes who the clock shows. The match score is not affected.
          </p>
          <button class="btn quiet" @click=${close}>Cancel</button>
        </div>
      </pb-sheet>`;
    }
    if (this.panel === 'end') {
      return html`<pb-sheet
        open
        hide-close
        placement="orientation"
        label="End this match?"
        @pb-close=${close}
      >
        <div class="col">
          <p class="note">
            The match and its racks are deleted from this phone. It can't be undone.
          </p>
          <button
            class="btn primary"
            @click=${() => {
              this.#fire('match-end');
              close();
            }}
          >
            Yes, delete this match
          </button>
          <button class="btn quiet" @click=${close}>Keep it</button>
        </div>
      </pb-sheet>`;
    }
    return nothing;
  }

  override render(): TemplateResult {
    const m = this.match;
    const over = matchState(m).status !== 'inProgress';
    return html`<div class="table">
        ${this.#half(0, 'left', over)} ${this.#middle()} ${this.#half(1, 'right', over)}
        <button
          class="menu"
          aria-label="Match menu"
          @click=${() => {
            this.panel = 'menu';
          }}
        >
          ☰
        </button>
      </div>
      ${this.#panel()}`;
  }
}
customElements.define('rc-match', RcMatch);
