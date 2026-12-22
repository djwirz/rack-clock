import { LitElement, css, html } from 'lit';
import type { TemplateResult } from 'lit';
import { buttons } from './styles.ts';

/** A modal panel over the table. Fires `sheet-close` on the backdrop or Escape. */
export class RcSheet extends LitElement {
  static override properties = { heading: { type: String }, dismissable: { type: Boolean } };
  declare heading: string;
  declare dismissable: boolean;

  constructor() {
    super();
    this.heading = '';
    this.dismissable = true;
  }

  static override styles = [
    buttons,
    css`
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

  override connectedCallback(): void {
    super.connectedCallback();
    this.addEventListener('keydown', this.#onKey);
  }
  override disconnectedCallback(): void {
    this.removeEventListener('keydown', this.#onKey);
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
      <div class="panel" role="dialog" aria-modal="true" aria-label=${this.heading}>
        <h2>${this.heading}</h2>
        <slot></slot>
      </div>
    </div>`;
  }
}
customElements.define('rc-sheet', RcSheet);
