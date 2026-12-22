import { LitElement, css, html } from 'lit';
import type { TemplateResult } from 'lit';
import { buttons } from './styles.ts';
import { MAX_NAME_LENGTH } from '../core/types.ts';

/**
 * Add or edit a name. Fires `name-save` (detail: name), `name-remove`, `name-back`
 * (a circled person is back) and `sheet-close`.
 */
export class RcNameSheet extends LitElement {
  static override properties = {
    name: { type: String },
    editing: { type: Boolean },
    circled: { type: Boolean },
    recent: { attribute: false },
    draft: { state: true },
  };
  declare name: string;
  declare editing: boolean;
  declare circled: boolean;
  declare recent: readonly string[];
  declare draft: string;

  constructor() {
    super();
    this.name = '';
    this.editing = false;
    this.circled = false;
    this.recent = [];
    this.draft = '';
  }

  static override styles = [
    buttons,
    css`
      :host {
        color: var(--text);
        font-family: var(--font);
      }
      input {
        box-sizing: border-box;
        width: 100%;
        font: inherit;
        font-size: 24px;
        font-weight: 700;
        padding: 10px 14px;
        border-radius: 14px;
        border: 2px solid var(--line);
        background: var(--bg);
        color: var(--text);
      }
      .row {
        display: flex;
        gap: 10px;
        flex-wrap: wrap;
        margin-top: 12px;
      }
      .recent .btn {
        min-height: 44px;
        padding: 0 16px;
        background: var(--green-500);
      }
      .hint {
        color: var(--dim);
        font-size: 13px;
        margin: 14px 0 0;
      }
      .spacer {
        flex: 1;
      }
      .danger {
        color: #f08a7e;
      }
    `,
  ];

  override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has('name')) this.draft = this.name;
  }

  override firstUpdated(): void {
    this.shadowRoot?.querySelector('input')?.focus();
  }

  #fire(type: string, detail?: string): void {
    this.dispatchEvent(new CustomEvent(type, { detail, bubbles: true, composed: true }));
  }
  #save = (): void => {
    if (this.draft.trim() !== '') this.#fire('name-save', this.draft);
  };

  override render(): TemplateResult {
    return html`
      ${
        this.circled
          ? html`<div class="row" style="margin: 0 0 14px">
              <button
                class="btn primary"
                @click=${() => {
                  this.#fire('name-back');
                }}
              >
                ${this.name} is back
              </button>
            </div>`
          : ''
      }
      <input
        type="text"
        maxlength=${MAX_NAME_LENGTH}
        aria-label="Name"
        placeholder="Initials or a name"
        autocomplete="off"
        autocapitalize="characters"
        .value=${this.draft}
        @input=${(e: Event) => {
          this.draft = (e.target as HTMLInputElement).value;
        }}
        @keydown=${(e: KeyboardEvent) => {
          if (e.key === 'Enter') this.#save();
        }}
      />
      ${
        !this.editing && this.recent.length > 0
          ? html`<p class="hint">Tonight</p>
              <div class="row recent" style="margin-top: 6px">
                ${this.recent.map(
                  (r) =>
                    html`<button
                      class="btn"
                      @click=${() => {
                        this.#fire('name-save', r);
                      }}
                    >
                      ${r}
                    </button>`,
                )}
              </div>`
          : ''
      }
      <div class="row">
        <button class="btn primary" ?disabled=${this.draft.trim() === ''} @click=${this.#save}>
          ${this.editing ? 'Save' : 'Add'}
        </button>
        <button
          class="btn quiet"
          @click=${() => {
            this.#fire('sheet-close');
          }}
        >
          Cancel
        </button>
        <span class="spacer"></span>
        ${
          this.editing
            ? html`<button
                class="btn quiet danger"
                @click=${() => {
                  this.#fire('name-remove');
                }}
              >
                Remove
              </button>`
            : ''
        }
      </div>
    `;
  }
}
customElements.define('rc-name-sheet', RcNameSheet);
