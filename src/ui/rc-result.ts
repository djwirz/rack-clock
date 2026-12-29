import { LitElement, css, html } from 'lit';
import type { TemplateResult } from 'lit';
import { buttons } from './styles.ts';

/**
 * Send a match's racks back by a link, or copy them as text (ADR 0014). The clock only offers the
 * link; nothing is sent from here. There is no confirm button: confirming is done elsewhere.
 */
export class RcResult extends LitElement {
  static override properties = {
    link: { type: String },
    code: { type: String },
    racks: { type: Number },
    sent: { state: true },
    offline: { state: true },
    copied: { state: true },
  };
  declare link: string;
  declare code: string;
  declare racks: number;
  declare sent: boolean;
  declare offline: boolean;
  declare copied: 'no' | 'yes' | 'failed';

  constructor() {
    super();
    this.link = '';
    this.code = '';
    this.racks = 0;
    this.sent = false;
    this.offline = false;
    this.copied = 'no';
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
      a.btn {
        display: flex;
        align-items: center;
        justify-content: center;
        text-decoration: none;
        color: var(--text);
        box-sizing: border-box;
      }
      a:focus-visible {
        outline: 3px solid var(--green-300);
        outline-offset: 2px;
      }
      .note {
        color: var(--dim);
        font-size: 14px;
        line-height: 1.35;
        margin: 0;
      }
      .warn {
        color: var(--text);
        font-size: 15px;
        margin: 0;
      }
      input {
        font: inherit;
        font-size: 14px;
        color: var(--text);
        background: var(--panel);
        border: 1px solid var(--line);
        border-radius: 10px;
        padding: 10px;
        min-width: 0;
        width: 100%;
        box-sizing: border-box;
      }
      label {
        font-size: 13px;
        color: var(--dim);
      }
    `,
  ];

  #fire(type: string): void {
    this.dispatchEvent(new CustomEvent(type, { bubbles: true, composed: true }));
  }

  #go = (e: Event): void => {
    if (!navigator.onLine) {
      // Going nowhere would only show a browser error; the match stays safe on this phone.
      e.preventDefault();
      this.offline = true;
      return;
    }
    this.offline = false;
    this.sent = true;
  };

  async #copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.code);
      this.copied = 'yes';
    } catch {
      this.copied = 'failed';
      this.renderRoot.querySelector('input')?.select();
    }
  }

  override render(): TemplateResult {
    return html`<div class="col">
      <p class="note">
        ${this.racks === 0 ? 'No racks yet.' : `${String(this.racks)} ${this.racks === 1 ? 'rack' : 'racks'} to send.`}
        Sending is safe to repeat. You can still undo a rack before you send.
      </p>
      <a class="btn primary" href=${this.link} @click=${this.#go}>
        ${this.sent ? 'Send again' : 'Send result'}
      </a>
      <p class="warn" role="status">
        ${
          this.offline
            ? 'No signal. The result is safe on this phone. Tap Send result again when you are back online, or copy it.'
            : ''
        }
      </p>
      <label for="code">Result code</label>
      <input
        id="code"
        readonly
        .value=${this.code}
        @focus=${(e: Event) => {
          (e.target as HTMLInputElement).select();
        }}
      />
      <button class="btn" @click=${() => void this.#copy()}>Copy result</button>
      <p class="note" role="status">
        ${
          this.copied === 'yes'
            ? 'Copied. Paste it where the result is asked for.'
            : this.copied === 'failed'
              ? 'Couldn’t copy. Select the code above and copy it.'
              : ''
        }
      </p>
      <button
        class="btn quiet"
        @click=${() => {
          this.#fire('result-close');
        }}
      >
        Close
      </button>
    </div>`;
  }
}
customElements.define('rc-result', RcResult);
