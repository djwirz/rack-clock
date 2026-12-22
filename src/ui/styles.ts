import { css } from 'lit';

/** Colours and sizes, set once on `rc-app` and inherited by every component. */
export const tokens = css`
  :host {
    --bg: #0c1310;
    --panel: #121c17;
    --line: #1a2a21;
    --green-900: #143d29;
    --green-800: #173a28;
    --green-700: #1f5c3a;
    --green-500: #2a8a57;
    --green-300: #6fe3a0;
    --text: #e7efe9;
    --dim: #a3bbab;
    --font: -apple-system, 'Helvetica Neue', Arial, sans-serif;
  }
`;

/** Shared look of buttons inside shadow roots. */
export const buttons = css`
  button {
    font: inherit;
    color: var(--text);
    border: 0;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
    touch-action: manipulation;
  }
  button:focus-visible,
  input:focus-visible {
    outline: 3px solid var(--green-300);
    outline-offset: 2px;
  }
  .btn {
    min-height: 48px;
    padding: 0 20px;
    border-radius: 14px;
    background: var(--green-800);
    font-weight: 700;
    font-size: 18px;
  }
  .btn.primary {
    background: var(--green-700);
  }
  .btn.quiet {
    background: transparent;
    color: var(--dim);
    font-weight: 500;
  }
`;
