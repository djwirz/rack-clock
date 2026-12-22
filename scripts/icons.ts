// Draws the app icon (a green ball on the dark background) and writes the PNG sizes the
// manifest and iOS need into public/. Run by hand when the look changes: `pnpm icons`.
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

const root = resolve(import.meta.dirname, '..');

// `pad` leaves room around the ball: maskable icons are cropped to a circle or rounded square.
const svg = (pad: number): string => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <defs>
    <radialGradient id="shade" cx="35%" cy="30%" r="80%">
      <stop offset="0" stop-color="#45b878"/><stop offset="1" stop-color="#1d6b43"/>
    </radialGradient>
  </defs>
  <rect width="100" height="100" fill="#0c1310"/>
  <g transform="translate(50 50) scale(${String(1 - pad)}) translate(-50 -50)">
    <circle cx="50" cy="50" r="44" fill="url(#shade)"/>
    <rect x="28" y="36" width="44" height="28" rx="14" fill="#f3f7f4"/>
  </g>
</svg>`;

const icons: readonly { file: string; size: number; pad: number }[] = [
  { file: 'icon-192.png', size: 192, pad: 0.1 },
  { file: 'icon-512.png', size: 512, pad: 0.1 },
  { file: 'icon-maskable-512.png', size: 512, pad: 0.3 },
  { file: 'apple-touch-icon.png', size: 180, pad: 0.1 },
];

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  for (const { file, size, pad } of icons) {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(
      `<body style="margin:0">${svg(pad).replace('<svg ', `<svg width="${String(size)}" height="${String(size)}" `)}</body>`,
    );
    writeFileSync(resolve(root, 'public', file), await page.screenshot({ type: 'png' }));
    console.log(`public/${file}`);
  }
} finally {
  await browser.close();
}
