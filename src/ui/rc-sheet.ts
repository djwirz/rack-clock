import { LitElement, css, html } from 'lit';
import type { TemplateResult } from 'lit';
import { buttons } from './styles.ts';

/** A modal panel over the table. Fires `sheet-close` on the backdrop or Escape. */
export class RcSheet extends LitElement {
  static override properties = {
    heading: { type: String },
    dismissable: { type: Boolean },
    top: { type: Boolean, reflect: true },
  };
  declare heading: string;
  declare dismissable: boolean;
  /** Keep the panel near the top, clear of the keyboard, for sheets with a text field. */
  declare top: boolean;

  constructor() {
    super();
    this.heading = '';
    this.dismissable = true;
    this.top = false;
  }

  static override styles = [
    buttons,
    css`
      .panel:focus {
        outline: none;
      }
      @media (prefers-reduced-motion: reduce) {
        * {
          animation: none !important;
          transition: none !important;
        }
      }
      .backdrop {
        position: fixed;
        inset: 0;
        background: rgb(0 0 0 / 0.6);
        display: grid;
        place-items: center;
        padding: env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom)
          env(safe-area-inset-left);
        z-index: 10;
      }
      .panel {
        box-sizing: border-box;
        width: min(560px, 94vw);
        max-height: 92dvh;
        overflow: auto;
        background: var(--panel);
        border: 2px solid var(--line);
        border-radius: 24px;
        padding: 16px 20px 18px;
        color: var(--text);
        font-family: var(--font);
      }
      /* Upright: the panel fills the width and sits at the bottom, where a thumb is; the name
         sheet stays at the top so the on-screen keyboard does not cover it. */
      @media (orientation: portrait) {
        .backdrop {
          place-items: end center;
          padding: 0;
        }
        :host([top]) .backdrop {
          place-items: start center;
          padding-top: env(safe-area-inset-top);
        }
        .panel {
          width: 100%;
          max-height: 90dvh;
          border-radius: 24px 24px 0 0;
          border-width: 2px 0 0;
          padding: 18px max(18px, env(safe-area-inset-right)) max(22px, env(safe-area-inset-bottom))
            max(18px, env(safe-area-inset-left));
        }
        :host([top]) .panel {
          border-radius: 0 0 24px 24px;
          border-width: 0 0 2px;
          padding-top: max(18px, env(safe-area-inset-top));
          padding-bottom: 18px;
        }
      }
      h2 {
        margin: 0 0 12px;
        font-size: 14px;
        letter-spacing: 0.14em;
        text-transform: uppercase;
        color: var(--dim);
        font-weight: 600;
      }
    `,
  ];

  /** What had focus before the sheet opened; it gets focus back when the sheet closes. */
  #returnTo: HTMLElement | null = null;

  override connectedCallback(): void {
    super.connectedCallback();
    this.#returnTo = deepActive();
    this.addEventListener('keydown', this.#onKey);
  }
  override firstUpdated(): void {
    // Move focus into the dialog, unless a field inside it already asked for it (autofocus).
    if (deepActive() === this.#returnTo || deepActive() === document.body) {
      this.renderRoot.querySelector<HTMLElement>('.panel')?.focus({ preventScroll: true });
    }
  }
  override disconnectedCallback(): void {
    this.removeEventListener('keydown', this.#onKey);
    const back = this.#returnTo;
    // Later, not now: closing from an Enter keypress would otherwise click the button we focus.
    setTimeout(() => {
      if (back?.isConnected === true) back.focus({ preventScroll: true });
    }, 0);
    super.disconnectedCallback();
  }
  #onKey = (e: KeyboardEvent): void => {
    if (e.key === 'Escape') this.#close();
  };
  #close(): void {
    if (this.dismissable)
      this.dispatchEvent(new CustomEvent('sheet-close', { bubbles: true, composed: true }));
  }

  override render(): TemplateResult {
    return html`<div
      class="backdrop"
      @click=${(e: Event) => {
        if (e.target === e.currentTarget) this.#close();
      }}
    >
      <div class="panel" role="dialog" aria-modal="true" aria-label=${this.heading} tabindex="-1">
        <h2>${this.heading}</h2>
        <slot></slot>
      </div>
    </div>`;
  }
}

/** The focused element, looking through shadow roots. */
function deepActive(): HTMLElement | null {
  let el: Element | null = document.activeElement;
  while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
  return el instanceof HTMLElement ? el : null;
}

customElements.define('rc-sheet', RcSheet);
