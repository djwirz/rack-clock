import { LitElement, css, html } from 'lit';
import type { TemplateResult } from 'lit';
import { buttons } from './styles.ts';
import type { Player } from '../core/types.ts';

/** The bottom strip: who is next. Fires `chip-tap` (detail: id) and `chip-add`. */
export class RcQueue extends LitElement {
  static override properties = {
    people: { attribute: false },
    signUp: { type: Boolean, reflect: true, attribute: 'sign-up' },
  };
  declare people: readonly Player[];
  declare signUp: boolean;

  constructor() {
    super();
    this.people = [];
    this.signUp = false;
  }

  static override styles = [
    buttons,
    css`
      :host {
        display: block;
        background: var(--green-900);
        color: var(--text);
        font-family: var(--font);
      }
      .strip {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 8px max(16px, env(safe-area-inset-right)) max(8px, env(safe-area-inset-bottom))
          max(16px, env(safe-area-inset-left));
        overflow-x: auto;
        min-height: 56px;
      }
      .label {
        font-size: 12px;
        letter-spacing: 0.16em;
        color: var(--dim);
        margin-right: 4px;
        flex: none;
      }
      .item {
        display: contents;
      }
      .chip {
        flex: none;
        min-width: 48px;
        height: 48px;
        padding: 0 14px;
        border-radius: 24px;
        background: var(--green-500);
        font-weight: 800;
        font-size: 20px;
        max-width: 11em;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .chip.circled {
        background: transparent;
        border: 3px dashed var(--green-300);
        color: var(--green-300);
      }
      .add {
        flex: none;
        width: 48px;
        height: 48px;
        border-radius: 50%;
        background: transparent;
        border: 2px solid #3f8f64;
        color: var(--green-300);
        font-size: 30px;
        line-height: 1;
      }
      /* Upright there is room to go down, not along: the chips wrap and the list scrolls inside
         itself once it gets long. Before the first game it is the main screen, so it gets more. */
      @media (orientation: portrait) {
        .strip {
          flex-wrap: wrap;
          overflow-x: hidden;
          overflow-y: auto;
          align-content: flex-start;
          max-height: 30dvh;
          padding-top: 12px;
          gap: 10px;
        }
        :host([sign-up]) .strip {
          max-height: 62dvh;
        }
        .label {
          flex-basis: 100%;
          margin: 0;
        }
        .chip,
        .add {
          height: 52px;
        }
        .add {
          width: 52px;
        }
      }
      .empty {
        color: var(--dim);
        font-size: 14px;
      }
    `,
  ];

  override render(): TemplateResult {
    return html`<div
      class="strip"
      role="list"
      aria-label=${this.signUp ? 'Sign-up list' : 'Next in line'}
    >
      <span class="label">${this.signUp ? 'SIGN UP' : 'NEXT'}</span>
      ${this.people.map(
        (p) =>
          html`<span class="item" role="listitem"
            ><button
              class="chip ${p.status === 'circled' ? 'circled' : ''}"
              aria-label=${p.status === 'circled' ? `${p.name}, circled` : p.name}
              @click=${() => {
                this.dispatchEvent(new CustomEvent('chip-tap', { detail: p.id }));
              }}
            >
              ${p.name}
            </button></span
          >`,
      )}
      ${this.people.length === 0 ? html`<span class="empty">${this.signUp ? 'Add the first two names; they play' : 'Nobody waiting'}</span>` : ''}
      <button
        class="add"
        aria-label="Add a name to the line"
        @click=${() => {
          this.dispatchEvent(new CustomEvent('chip-add'));
        }}
      >
        +
      </button>
    </div>`;
  }
}
customElements.define('rc-queue', RcQueue);
