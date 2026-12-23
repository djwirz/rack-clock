// A size budget for the built app (slice 7). Fails if the gzip size of the scripts, or of
// everything in dist, grows past the limit. The limits are today's size plus about a third:
// a bump should be a decision, not an accident. Run after `pnpm build`.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import process from 'node:process';
import { gzipSync } from 'node:zlib';

const dist = resolve(import.meta.dirname, '..', 'dist');

// Measured when the budget was set: scripts about 23 KB, whole site about 153 KB (gzip; most of the rest is the app icons).
const BUDGET = { scripts: 32 * 1024, site: 200 * 1024 } as const;
// The guide (ADR 0012) is counted apart, and is never in the offline copy. Measured when the budget was set:
// about 400 KB gzip, mostly the demo GIF and a few screenshots; the limit is that plus about a third.
const GUIDE_BUDGET = 540 * 1024;

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : [path];
  });
}

let scripts = 0;
let site = 0;
let guide = 0;
for (const f of files(dist)) {
  const size = gzipSync(readFileSync(f)).length;
  if (relative(dist, f).startsWith('guide')) {
    guide += size;
    continue;
  }
  site += size;
  if (f.endsWith('.js') && !f.endsWith('sw.js')) scripts += size;
}

const kb = (n: number): string => `${(n / 1024).toFixed(1)} KB`;
console.log(
  `scripts ${kb(scripts)} of ${kb(BUDGET.scripts)}; site ${kb(site)} of ${kb(BUDGET.site)}; guide ${kb(guide)} of ${kb(GUIDE_BUDGET)} (gzip)`,
);
if (scripts > BUDGET.scripts || site > BUDGET.site || guide > GUIDE_BUDGET) {
  console.error(
    'Over the size budget. If the growth is wanted, raise the limit in scripts/size.ts.',
  );
  process.exit(1);
}
