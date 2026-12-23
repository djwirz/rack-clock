// Makes the guide's pictures: halves the size of a few screenshots in docs/media (a box
// average) so they load quickly on a phone. Run by hand after `pnpm media`: `pnpm guide:media`.
// The GIF is copied as it is.
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PNG } from 'pngjs';

const root = resolve(import.meta.dirname, '..');
const from = (name: string): string => resolve(root, 'docs/media', name);
const to = (name: string): string => resolve(root, 'public/guide/img', name);

function half(name: string): void {
  const src = PNG.sync.read(readFileSync(from(name)));
  const w = src.width >> 1;
  const h = src.height >> 1;
  const out = new PNG({ width: w, height: h });
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      for (let c = 0; c < 4; c++) {
        let sum = 0;
        for (const [dx, dy] of [
          [0, 0],
          [1, 0],
          [0, 1],
          [1, 1],
        ] as const) {
          sum += src.data[((y * 2 + dy) * src.width + (x * 2 + dx)) * 4 + c] ?? 0;
        }
        out.data[(y * w + x) * 4 + c] = Math.round(sum / 4);
      }
    }
  }
  writeFileSync(to(name), PNG.sync.write(out, { colorType: 2 }));
}

for (const name of [
  'playing.png',
  'finish-who-won.png',
  'portrait-playing.png',
  'match-playing.png',
  'match-provisional.png',
]) {
  half(name);
}
copyFileSync(from('standard-game.gif'), to('standard-game.gif'));
