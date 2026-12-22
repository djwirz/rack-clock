import { LitElement, css, html, nothing, svg } from 'lit';
import type { TemplateResult } from 'lit';
import { ifDefined } from 'lit/directives/if-defined.js';
import { graphemeCount } from '../core/names.ts';

export type Suit = 'solid' | 'stripe' | 'plain';

/** A green ball with the name on a white patch where the number would be. */
export class RcBall extends LitElement {
  static override properties = {
    name: { type: String },
    suit: { type: String },
    ring: { attribute: false },
    alarm: { type: Boolean, reflect: true },
  };
  declare name: string;
  declare suit: Suit;
  /** The shot-clock ring: the fraction of time left (0 to 1), or null for no ring. */
  declare ring: number | null;
  /** The ring has run out: a red glow. */
  declare alarm: boolean;

  constructor() {
    super();
    this.name = '';
    this.suit = 'plain';
    this.ring = null;
    this.alarm = false;
  }

  static override styles = css`
    :host {
      display: inline-block;
      width: 100%;
      height: 100%;
    }
    :host([alarm]) svg {
      filter: drop-shadow(0 0 7px #ff4d3d) drop-shadow(0 0 14px #ff4d3d);
    }
    .ring {
      fill: none;
      stroke: var(--green-300);
      stroke-width: 3;
      stroke-linecap: round;
      transform: rotate(-90deg);
      transform-origin: 50px 50px;
      transition: stroke-dashoffset 1s linear;
    }
    @media (prefers-reduced-motion: reduce) {
      .ring {
        transition: none;
      }
    }
    .ring.low {
      stroke: #ffb347;
    }
    .ring.out {
      stroke: #ff4d3d;
    }
    .track {
      fill: none;
      stroke: #2a4636;
      stroke-width: 3;
    }
    svg {
      width: 100%;
      height: 100%;
      display: block;
    }
    text {
      font-family: var(--font);
      font-weight: 800;
      fill: #0c1310;
    }
  `;

  override render(): TemplateResult {
    const n = graphemeCount(this.name);
    const size = n <= 2 ? 28 : n === 3 ? 22 : Math.max(7, Math.floor(70 / (n * 0.6)));
    const patchW = n <= 2 ? 56 : n === 3 ? 64 : Math.min(92, Math.max(56, n * size * 0.62 + 16));
    const textLength = n > 12 ? patchW - 14 : undefined;
    const body =
      this.suit === 'stripe'
        ? svg`<circle cx="50" cy="50" r="46" fill="#f3f7f4"/>
          <rect x="4" y="20" width="92" height="60" fill="#2a8a57" clip-path="url(#clip)"/>`
        : this.suit === 'solid'
          ? svg`<circle cx="50" cy="50" r="46" fill="url(#shade)"/>`
          : svg`<circle cx="50" cy="50" r="46" fill="#1c3328" stroke="#3f8f64" stroke-width="2"/>`;
    const ring =
      this.ring === null
        ? nothing
        : svg`<circle class="track" cx="50" cy="50" r="48.5" />
          <circle
            class="ring ${this.alarm ? 'out' : this.ring < 0.17 ? 'low' : ''}"
            cx="50"
            cy="50"
            r="48.5"
            pathLength="100"
            stroke-dasharray="100"
            stroke-dashoffset=${100 * (1 - Math.max(0, Math.min(1, this.ring)))}
          />`;
    return html`<svg viewBox="0 0 100 100" role="img" aria-label=${`${this.name}, ${this.suit}`}>
      <defs>
        <clipPath id="clip"><circle cx="50" cy="50" r="46" /></clipPath>
        <radialGradient id="shade" cx="35%" cy="30%" r="80%">
          <stop offset="0" stop-color="#45b878" />
          <stop offset="1" stop-color="#1d6b43" />
        </radialGradient>
      </defs>
      ${ring} ${body}
      <rect x=${50 - patchW / 2} y="30" width=${patchW} height="40" rx="20" fill="#f3f7f4" />
      <text
        x="50"
        y=${50 + size * 0.35}
        text-anchor="middle"
        font-size=${size}
        textLength=${ifDefined(textLength)}
        lengthAdjust="spacingAndGlyphs"
      >
        ${this.name}
      </text>
    </svg>`;
  }
}
customElements.define('rc-ball', RcBall);
