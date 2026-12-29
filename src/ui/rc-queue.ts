import { LitElement, css, html } from 'lit';
import type { TemplateResult } from 'lit';
import '@djwirzz/components/chip';
import type { Player } from '../core/types.ts';

/**
 * The bottom strip: who is next. Each chip gets its `label` so its name follows the person when Lit reuses
 * the element (pb-chip 0.19.0 reads its name from the slot only on slotchange, which a text edit
 * does not fire). Fires `chip-tap` (detail: id) and `chip-add`. */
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

  static override styles = css`
    :host {
      display: block;
      background: var(--green-900);
      color: var(--text);
      font-family: var(--font);
    }
    pb-chip-strip {
      padding-inline: max(16px, env(safe-area-inset-right)) max(16px, env(safe-area-inset-left));
      padding-bottom: max(8px, env(safe-area-inset-bottom));
    }
    /* Before the first game the strip is the main screen, so it gets more room. */
    :host([sign-up]) pb-chip-strip {
      --pb-chip-strip-max: 62dvh;
    }
  `;

  override render(): TemplateResult {
    return html`<pb-chip-strip
      label=${this.signUp ? 'SIGN UP' : 'NEXT'}
      empty-text=${this.signUp ? 'Add the first two names; they play' : 'Nobody waiting'}
    >
      ${this.people.map(
        (p) =>
          html`<pb-chip
            look=${p.status === 'circled' ? 'circled' : 'filled'}
            label=${p.status === 'circled' ? `${p.name}, circled` : p.name}
            @click=${() => {
              this.dispatchEvent(new CustomEvent('chip-tap', { detail: p.id }));
            }}
            >${p.name}</pb-chip
          >`,
      )}
      <pb-chip
        slot="add"
        look="add"
        label="Add a name to the line"
        @click=${() => {
          this.dispatchEvent(new CustomEvent('chip-add'));
        }}
        >+</pb-chip
      >
    </pb-chip-strip>`;
  }
}
customElements.define('rc-queue', RcQueue);
