import '@djwirzz/tokens/felt-night.css';
import '@djwirzz/components/announcer';
import './ui/rc-app.ts';

// Keep the app for offline use (ADR 0009). Only in the built site: the dev server has no worker.
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, {
      scope: import.meta.env.BASE_URL,
    });
  });
}
