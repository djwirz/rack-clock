import { LitElement, css, html } from 'lit';
import type { TemplateResult } from 'lit';
import '@djwirzz/components/button';
import '@djwirzz/components/chip';
import '@djwirzz/components/field';
import { cleanName } from '../core/names.ts';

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
    css`
      :host {
        color: var(--text);
        font-family: var(--font);
      }
      .row {
        display: flex;
        gap: 10px;
        flex-wrap: wrap;
        margin-top: 12px;
      }
      .hint {
        color: var(--dim);
        font-size: 13px;
        margin: 14px 0 0;
      }
      .spacer {
        flex: 1;
      }
    `,
  ];

  override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has('name')) this.draft = this.name;
  }

  override firstUpdated(): void {
    void this.updateComplete.then(() => {
      this.shadowRoot?.querySelector('pb-field')?.focus();
    });
  }

  #fire(type: string, detail?: string): void {
    this.dispatchEvent(new CustomEvent(type, { detail, bubbles: true, composed: true }));
  }
  #save = (): void => {
    const name = cleanName(this.draft);
    if (name !== '') this.#fire('name-save', name);
  };

  override render(): TemplateResult {
    return html`
      ${
        this.circled
          ? html`<div class="row" style="margin: 0 0 14px">
              <pb-button
                @click=${() => {
                  this.#fire('name-back');
                }}
                >${this.name} is back</pb-button
              >
            </div>`
          : ''
      }
      <pb-field
        label="Name"
        label-hidden
        placeholder="Initials or a name"
        autocomplete="off"
        autocapitalize="characters"
        enterkeyhint="done"
        .value=${this.draft}
        @input=${(e: Event) => {
          this.draft = (e.currentTarget as HTMLElement & { value: string }).value;
        }}
        @keydown=${(e: KeyboardEvent) => {
          if (e.key === 'Enter') this.#save();
        }}
      ></pb-field>
      ${
        !this.editing && this.recent.length > 0
          ? html`<p class="hint">Tonight</p>
              <div class="row recent" style="margin-top: 6px">
                ${this.recent.map(
                  (r) =>
                    html`<pb-chip
                      label=${r}
                      @click=${() => {
                        this.#fire('name-save', r);
                      }}
                      >${r}</pb-chip
                    >`,
                )}
              </div>`
          : ''
      }
      <div class="row">
        <pb-button ?disabled=${this.draft.trim() === ''} @click=${this.#save}
          >${this.editing ? 'Save' : 'Add'}</pb-button
        >
        <pb-button
          variant="quiet"
          @click=${() => {
            this.#fire('sheet-close');
          }}
          >Cancel</pb-button
        >
        <span class="spacer"></span>
        ${
          this.editing
            ? html`<pb-button
                variant="quiet"
                @click=${() => {
                  this.#fire('name-remove');
                }}
                >Remove</pb-button
              >`
            : ''
        }
      </div>
    `;
  }
}
customElements.define('rc-name-sheet', RcNameSheet);
