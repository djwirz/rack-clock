// Hands a personal invite on to the tournament app. The token lives in this page's # part,
// which a browser never sends anywhere. It is checked, put into the button's link, and
// nothing else: no request, no storage, no logging.
const APP = 'https://rack-tournaments.pages.dev/';
const TOKEN = /^[0-9a-f]{64}$/;

const token = decodeURIComponent(location.hash.replace(/^#\/?/, ''));
const open = document.getElementById('open');
const ok = document.getElementById('has-link');
const missing = document.getElementById('no-link');

if (open instanceof HTMLAnchorElement && TOKEN.test(token)) {
  open.href = `${APP}#/i/${token}`;
  open.hidden = false;
  if (ok) ok.hidden = false;
} else if (missing) {
  missing.hidden = false;
}
