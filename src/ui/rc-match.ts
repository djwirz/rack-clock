import { LitElement, css, html, nothing } from 'lit';
import type { TemplateResult } from 'lit';
import { breaker, canUndo, matchRacks, matchState } from '../core/match.ts';
import { encodeResult, resultLink } from '../transfer/playnow.ts';
import type { MatchSession } from '../core/match.ts';
import '@djwirzz/components/match-table';
import '@djwirzz/components/sheet';
import './rc-result.ts';
import { buttons } from './styles.ts';

type Panel = 'menu' | 'first' | 'end' | 'send' | null;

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
        font-family: var(--font);
      }
      pb-match-table {
        height: 100%;
      }
      .bandrow {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .menu {
        flex: none;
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
      .sendnow {
        min-height: 44px;
        margin-left: 8px;
      }
      .note {
        margin: 0;
        padding: 0 8px;
        font-size: 14px;
        color: var(--dim);
      }
    `,
  ];

  #fire(name: string, detail?: unknown): void {
    this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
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
          ${
            m.handBack !== undefined
              ? html`<button
                  class="btn"
                  @click=${() => {
                    this.panel = 'send';
                  }}
                >
                  Send result
                </button>`
              : nothing
          }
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
    if (this.panel === 'send' && m.handBack !== undefined) {
      const code = encodeResult(m) ?? '';
      return html`<pb-sheet
        open
        hide-close
        placement="orientation"
        label="Send result"
        @pb-close=${close}
      >
        <rc-result
          .link=${resultLink(m.handBack, code)}
          .code=${code}
          .racks=${matchRacks(m).length}
          @result-close=${close}
        ></rc-result>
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
    const s = matchState(m);
    const [p1, p2] = m.setup.players;
    const over = s.status !== 'inProgress';
    return html`<pb-match-table
        label="Quick match"
        .sides=${[
          { id: p1.id, name: p1.name },
          { id: p2.id, name: p2.name },
        ]}
        .score=${[s.score[0], s.score[1]]}
        race-to=${String(m.setup.raceTo)}
        status=${over ? 'provisional' : 'inProgress'}
        .winner=${s.winner ?? null}
        .breaker=${over ? null : (breaker(m) ?? null)}
        .canScore=${over ? [] : [p1.id, p2.id]}
        ?can-undo=${canUndo(m)}
        @pb-rack-won=${(e: CustomEvent<{ side: string }>) => {
          this.#fire('match-rack', e.detail.side);
        }}
        @pb-undo=${() => {
          this.#fire('match-undo');
        }}
      >
        <div slot="band" class="bandrow">
          <span>Quick match</span>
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
        ${
          over
            ? html`<p slot="footer" class="note">
                Provisional result. Confirm it with your opponent.
                ${
                  m.handBack === undefined
                    ? nothing
                    : html`<button
                        class="btn primary sendnow"
                        @click=${() => {
                          this.panel = 'send';
                        }}
                      >
                        Send result
                      </button>`
                }
              </p>`
            : nothing
        }
      </pb-match-table>
      ${this.#panel()}`;
  }
}
customElements.define('rc-match', RcMatch);
