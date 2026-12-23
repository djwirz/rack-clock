import { LitElement, css, html, nothing } from 'lit';
import type { TemplateResult } from 'lit';
import { formatElapsed } from '../core/clock.ts';
import { MAX_SHOT_SECONDS, MIN_SHOT_SECONDS, SHOT_STEP_SECONDS } from '../store/settings.ts';
import type { Settings } from '../store/settings.ts';
import { buttons } from './styles.ts';

export type MenuAction =
  'undo' | 'swap' | 'move' | 'new' | 'beep-test' | 'close' | 'match-new' | 'match-list';

/** The menu: settings on the left, what to do with the session on the right. */
export class RcMenu extends LitElement {
  static override properties = {
    settings: { attribute: false },
    wakeSupported: { type: Boolean },
    canMove: { type: Boolean },
    canSwap: { type: Boolean },
    matchCount: { type: Number },
    undoGame: { attribute: false },
    build: { type: String },
    confirm: { state: true },
  };
  declare settings: Settings;
  declare wakeSupported: boolean;
  declare canMove: boolean;
  declare canSwap: boolean;
  /** How many saved matches there are. */
  declare matchCount: number;
  /** The number of the game Undo would put back, or null if there is nothing to undo. */
  declare undoGame: number | null;
  declare build: string;
  declare confirm: 'undo' | 'new' | null;

  constructor() {
    super();
    this.wakeSupported = false;
    this.canMove = false;
    this.canSwap = false;
    this.matchCount = 0;
    this.undoGame = null;
    this.build = '';
    this.confirm = null;
  }

  static override styles = [
    buttons,
    css`
      :host {
        display: block;
      }
      .cols {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 22px;
      }
      @media (max-width: 520px) {
        .cols {
          grid-template-columns: 1fr;
        }
      }
      .col {
        display: flex;
        flex-direction: column;
        gap: 8px;
        min-width: 0;
      }
      .check {
        display: flex;
        align-items: center;
        gap: 12px;
        min-height: 44px;
        font-size: 18px;
      }
      .check input {
        width: 26px;
        height: 26px;
        accent-color: var(--green-500);
        flex: none;
      }
      .check[aria-disabled='true'] {
        opacity: 0.5;
      }
      .step {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding-left: 38px;
        font-size: 18px;
      }
      .step .btn {
        min-height: 44px;
        min-width: 56px;
        padding: 0;
        font-size: 24px;
      }
      .step output {
        font-weight: 800;
        font-size: 22px;
        min-width: 3.2em;
        text-align: center;
      }
      .note {
        color: var(--dim);
        font-size: 13px;
        line-height: 1.35;
        margin: 0;
      }
      .install {
        margin: 12px 0 0;
        font-size: 13px;
        line-height: 1.4;
        color: var(--dim);
      }
      .build {
        margin-top: 10px;
        color: var(--dim);
        font-size: 11px;
        letter-spacing: 0.06em;
      }
    `,
  ];

  #act(action: MenuAction): void {
    this.dispatchEvent(
      new CustomEvent('menu-action', { detail: action, bubbles: true, composed: true }),
    );
  }
  #change(patch: Partial<Settings>): void {
    this.dispatchEvent(
      new CustomEvent('settings-change', {
        detail: { ...this.settings, ...patch },
        bubbles: true,
        composed: true,
      }),
    );
  }
  #step(delta: number): void {
    const s = Math.min(
      MAX_SHOT_SECONDS,
      Math.max(MIN_SHOT_SECONDS, this.settings.shotSeconds + delta),
    );
    this.#change({ shotSeconds: s });
  }

  #switch(
    label: string,
    on: boolean,
    onChange: (on: boolean) => void,
    disabled = false,
  ): TemplateResult {
    return html`<label class="check" aria-disabled=${String(disabled)}>
      <input
        type="checkbox"
        role="switch"
        .checked=${on}
        ?disabled=${disabled}
        @change=${(e: Event) => {
          onChange((e.target as HTMLInputElement).checked);
        }}
      />
      ${label}
    </label>`;
  }

  override render(): TemplateResult {
    if (this.confirm === 'new') {
      return html`<div class="col">
        <p class="note">This clears tonight's games and the line. It can't be undone.</p>
        <button
          class="btn primary"
          @click=${() => {
            this.#act('new');
          }}
        >
          Yes, start a new session
        </button>
        <button
          class="btn quiet"
          @click=${() => {
            this.confirm = null;
          }}
        >
          Keep this session
        </button>
      </div>`;
    }
    if (this.confirm === 'undo' && this.undoGame !== null) {
      return html`<div class="col">
        <p class="note">
          Put the table back as it was before game ${String(this.undoGame)} finished? The result is
          taken out of tonight's record.
        </p>
        <button
          class="btn primary"
          @click=${() => {
            this.#act('undo');
          }}
        >
          Yes, undo it
        </button>
        <button
          class="btn quiet"
          @click=${() => {
            this.confirm = null;
          }}
        >
          Keep it
        </button>
      </div>`;
    }
    const s = this.settings;
    return html`<div class="cols">
        <div class="col">
          ${this.#switch('Shot clock', s.shotClock, (on) => {
            this.#change({ shotClock: on });
          })}
          ${
            s.shotClock
              ? html`<div class="step">
                  <button
                    class="btn"
                    aria-label="Shorter"
                    ?disabled=${s.shotSeconds <= MIN_SHOT_SECONDS}
                    @click=${() => {
                      this.#step(-SHOT_STEP_SECONDS);
                    }}
                  >
                    −
                  </button>
                  <output aria-label="Shot clock time"
                    >${formatElapsed(s.shotSeconds * 1000)}</output
                  >
                  <button
                    class="btn"
                    aria-label="Longer"
                    ?disabled=${s.shotSeconds >= MAX_SHOT_SECONDS}
                    @click=${() => {
                      this.#step(SHOT_STEP_SECONDS);
                    }}
                  >
                    +
                  </button>
                </div>`
              : nothing
          }
          ${this.#switch('10-second beep', s.beep, (on) => {
            this.#change({ beep: on });
            if (on) this.#act('beep-test');
          })}
          ${this.#switch(
            'Keep screen awake',
            s.keepAwake && this.wakeSupported,
            (on) => {
              this.#change({ keepAwake: on });
            },
            !this.wakeSupported,
          )}
          ${this.wakeSupported ? nothing : html`<p class="note">Not available in this browser.</p>`}
        </div>
        <div class="col">
          ${
            this.canSwap
              ? html`<button
                  class="btn"
                  @click=${() => {
                    this.#act('swap');
                  }}
                >
                  Swap suits
                </button>`
              : nothing
          }
          <button
            class="btn"
            ?disabled=${this.undoGame === null}
            @click=${() => {
              this.confirm = 'undo';
            }}
          >
            Undo last game
          </button>
          ${
            this.canMove
              ? html`<button
                  class="btn"
                  @click=${() => {
                    this.#act('move');
                  }}
                >
                  Move session to another phone
                </button>`
              : nothing
          }
          <button
            class="btn"
            @click=${() => {
              this.#act('match-new');
            }}
          >
            Quick match
          </button>
          ${
            this.matchCount > 0
              ? html`<button
                  class="btn"
                  @click=${() => {
                    this.#act('match-list');
                  }}
                >
                  Matches (${String(this.matchCount)})
                </button>`
              : nothing
          }
          <button
            class="btn"
            @click=${() => {
              this.confirm = 'new';
            }}
          >
            New session
          </button>
          <button
            class="btn quiet"
            @click=${() => {
              this.#act('close');
            }}
          >
            Close
          </button>
        </div>
      </div>
      ${installed() ? nothing : html`<p class="install">For full screen and offline use, add this page to your Home Screen (Share, then Add to Home Screen). The Home Screen copy keeps its own session; use Move session to carry one across.</p>`}
      <div class="build">rack-clock · build ${this.build}</div>`;
  }
}
/** Running from the Home Screen: full screen, so no need to suggest adding it. */
function installed(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

customElements.define('rc-menu', RcMenu);
