import { LitElement, css, html, svg } from 'lit';
import type { TemplateResult } from 'lit';
import { encode } from 'uqr';
import { buttons } from './styles.ts';

/** Above this a QR code gets too dense to scan across a pool table; the link still works. */
const MAX_QR_CHARS = 1200;

/** The "move this session" panel: a QR code, share and copy buttons, and clearing this phone. */
export class RcShare extends LitElement {
  static override properties = {
    link: { type: String },
    failed: { type: Boolean },
    copied: { state: true },
    confirmClear: { state: true },
  };
  declare link: string;
  declare failed: boolean;
  declare copied: boolean;
  declare confirmClear: boolean;

  constructor() {
    super();
    this.link = '';
    this.failed = false;
    this.copied = false;
    this.confirmClear = false;
  }

  static override styles = [
    buttons,
    css`
      :host {
        display: block;
      }
      .wrap {
        display: flex;
        gap: 18px;
        align-items: center;
      }
      @media (orientation: portrait) {
        .wrap {
          flex-direction: column;
          align-items: stretch;
        }
        .qr {
          align-self: center;
          width: min(70vw, 280px);
          height: min(70vw, 280px);
        }
      }
      .qr {
        flex: none;
        width: 168px;
        height: 168px;
        border-radius: 10px;
        background: #fff;
        display: grid;
        place-items: center;
      }
      .qr svg {
        width: 100%;
        height: 100%;
        display: block;
      }
      .col {
        flex: 1;
        display: flex;
        flex-direction: column;
        gap: 8px;
        min-width: 0;
      }
      .note {
        color: var(--dim);
        font-size: 13px;
        line-height: 1.35;
        margin: 0;
      }
      .danger {
        color: #f08a7e;
      }
    `,
  ];

  #fire(type: string): void {
    this.dispatchEvent(new CustomEvent(type, { bubbles: true, composed: true }));
  }

  #qr(): TemplateResult | null {
    if (this.link === '' || this.link.length > MAX_QR_CHARS) return null;
    const { data, size } = encode(this.link, { ecc: 'L', border: 4 });
    let d = '';
    data.forEach((row, y) => {
      row.forEach((on, x) => {
        if (on) d += `M${String(x)} ${String(y)}h1v1h-1z`;
      });
    });
    return html`<div class="qr" role="img" aria-label="QR code of the link">
      <svg viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges">
        ${svg`<path d=${d} fill="#000" />`}
      </svg>
    </div>`;
  }

  #copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(this.link);
      this.copied = true;
    } catch {
      this.copied = false;
    }
  };

  #share = async (): Promise<void> => {
    try {
      await navigator.share({ title: 'rack-clock session', url: this.link });
    } catch {
      // The person closed the share sheet; nothing to do.
    }
  };

  override render(): TemplateResult {
    if (this.failed) {
      return html`<p class="note">This session is too big to put in a link.</p>
        <button
          class="btn quiet"
          @click=${() => {
            this.#fire('share-close');
          }}
        >
          Close
        </button>`;
    }
    if (this.confirmClear) {
      return html`<div class="col">
        <p class="note">
          This empties this phone: tonight's games and the line. Do it only once the other phone has
          opened the session.
        </p>
        <button
          class="btn primary"
          @click=${() => {
            this.#fire('share-clear');
          }}
        >
          Yes, clear this phone
        </button>
        <button
          class="btn quiet"
          @click=${() => {
            this.confirmClear = false;
          }}
        >
          Keep it
        </button>
      </div>`;
    }
    const qr = this.#qr();
    return html`<div class="wrap">
      ${qr ?? ''}
      <div class="col">
        <p class="note">
          ${
            qr === null
              ? 'Too long for a QR code. Send the link instead.'
              : 'Point the other phone’s camera at this, or send the link.'
          }
          It holds the names and results, so share it only with the person taking over.
        </p>
        ${
          typeof navigator.share === 'function'
            ? html`<button class="btn primary" @click=${this.#share}>Share link</button>`
            : ''
        }
        <button class="btn" @click=${this.#copy}>${this.copied ? 'Copied' : 'Copy link'}</button>
        <button
          class="btn quiet danger"
          @click=${() => {
            this.confirmClear = true;
          }}
        >
          Clear this phone…
        </button>
        <button
          class="btn quiet"
          @click=${() => {
            this.#fire('share-close');
          }}
        >
          Close
        </button>
      </div>
    </div>`;
  }
}
customElements.define('rc-share', RcShare);
