import { LitElement, css, html, nothing } from 'lit';
import type { TemplateResult } from 'lit';
import type { BreakRule } from '@djwirzz/pool-match';
import { cleanName } from '../core/names.ts';
import { MAX_RACE_TO } from '../core/match.ts';
import { buttons } from './styles.ts';

export interface MatchStart {
  readonly names: readonly [string, string];
  readonly raceTo: number;
  readonly breakRule: BreakRule | undefined;
  readonly firstBreaker: 0 | 1;
}

const RULES: readonly { value: BreakRule | 'off'; label: string }[] = [
  { value: 'off', label: 'Not shown' },
  { value: 'alternate', label: 'Alternate' },
  { value: 'winnerBreaks', label: 'Winner breaks' },
  { value: 'loserBreaks', label: 'Loser breaks' },
];

/** The quick-match form: two names, a race length and how the break is shown. */
export class RcMatchSetup extends LitElement {
  static override properties = {
    a: { state: true },
    b: { state: true },
    raceTo: { state: true },
    rule: { state: true },
    first: { state: true },
  };
  declare a: string;
  declare b: string;
  declare raceTo: number;
  declare rule: BreakRule | 'off';
  declare first: 0 | 1;

  constructor() {
    super();
    this.a = '';
    this.b = '';
    this.raceTo = 5;
    this.rule = 'off';
    this.first = 0;
  }

  static override styles = [
    buttons,
    css`
      :host {
        display: block;
      }
      .col {
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .names {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 10px;
      }
      input[type='text'] {
        box-sizing: border-box;
        width: 100%;
        min-height: 52px;
        padding: 0 14px;
        border-radius: 14px;
        border: 2px solid var(--line);
        background: var(--bg);
        color: var(--text);
        font: inherit;
        font-size: 20px;
      }
      label.field,
      .legend {
        font-size: 14px;
        letter-spacing: 0.12em;
        text-transform: uppercase;
        color: var(--dim);
      }
      .step {
        display: flex;
        align-items: center;
        gap: 14px;
      }
      .step .btn {
        min-width: 56px;
        padding: 0;
        font-size: 26px;
      }
      output {
        min-width: 3ch;
        text-align: center;
        font-size: 28px;
        font-weight: 800;
        font-variant-numeric: tabular-nums;
      }
      .seg {
        display: grid;
        grid-template-columns: repeat(2, 1fr);
        gap: 8px;
      }
      .seg .btn {
        font-size: 16px;
        padding: 0 8px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .seg .btn[aria-pressed='true'] {
        background: var(--green-700);
        box-shadow: inset 0 0 0 3px var(--green-300);
      }
      .note {
        color: var(--dim);
        font-size: 14px;
        margin: 0;
      }
      .row {
        display: flex;
        gap: 10px;
      }
      .row .btn {
        flex: 1;
      }
    `,
  ];

  #name(side: 'a' | 'b'): string {
    return cleanName(this[side]);
  }

  #fire(name: string, detail?: unknown): void {
    this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
  }

  #start = (): void => {
    const names: [string, string] = [this.#name('a'), this.#name('b')];
    if (names[0] === '' || names[1] === '') return;
    this.#fire('match-start', {
      names,
      raceTo: this.raceTo,
      breakRule: this.rule === 'off' ? undefined : this.rule,
      firstBreaker: this.first,
    } satisfies MatchStart);
  };

  #input(label: string, side: 'a' | 'b', placeholder: string): TemplateResult {
    return html`<input
      type="text"
      aria-label=${label}
      placeholder=${placeholder}
      autocomplete="off"
      autocapitalize="characters"
      .value=${this[side]}
      @input=${(e: Event) => {
        this[side] = (e.target as HTMLInputElement).value;
      }}
      @keydown=${(e: KeyboardEvent) => {
        if (e.key === 'Enter') this.#start();
      }}
    />`;
  }

  override render(): TemplateResult {
    const na = this.#name('a');
    const nb = this.#name('b');
    return html`<div class="col">
      <div class="names">
        ${this.#input('First player', 'a', 'Player 1')}
        ${this.#input('Second player', 'b', 'Player 2')}
      </div>
      <div class="legend" id="race">Race to (first to this many racks)</div>
      <div class="step" role="group" aria-labelledby="race">
        <button
          class="btn"
          aria-label="Shorter race"
          ?disabled=${this.raceTo <= 1}
          @click=${() => {
            this.raceTo -= 1;
          }}
        >
          −
        </button>
        <output aria-label="Race to">${String(this.raceTo)}</output>
        <button
          class="btn"
          aria-label="Longer race"
          ?disabled=${this.raceTo >= MAX_RACE_TO}
          @click=${() => {
            this.raceTo += 1;
          }}
        >
          +
        </button>
      </div>
      <div class="legend" id="rule">Show who breaks</div>
      <div class="seg" role="group" aria-labelledby="rule">
        ${RULES.map(
          (r) =>
            html`<button
              class="btn"
              aria-pressed=${String(this.rule === r.value)}
              @click=${() => {
                this.rule = r.value;
              }}
            >
              ${r.label}
            </button>`,
        )}
      </div>
      ${
        this.rule === 'off'
          ? nothing
          : html`<div class="legend" id="first">Who breaks the first rack</div>
              <div class="seg" role="group" aria-labelledby="first">
                ${([0, 1] as const).map(
                  (i) =>
                    html`<button
                      class="btn"
                      aria-pressed=${String(this.first === i)}
                      @click=${() => {
                        this.first = i;
                      }}
                    >
                      ${(i === 0 ? na : nb) || `Player ${String(i + 1)}`}
                    </button>`,
                )}
              </div>
              <p class="note">Only shown on screen, never enforced. You can change it later.</p>`
      }
      <div class="row">
        <button class="btn primary" ?disabled=${na === '' || nb === ''} @click=${this.#start}>
          Start match
        </button>
        <button
          class="btn quiet"
          @click=${() => {
            this.#fire('sheet-close');
          }}
        >
          Cancel
        </button>
      </div>
    </div>`;
  }
}
customElements.define('rc-match-setup', RcMatchSetup);
