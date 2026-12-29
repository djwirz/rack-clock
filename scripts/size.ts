// A size budget for the built app (slice 7). Fails if the gzip size of the scripts, or of
// everything in dist, grows past the limit. The limits are today's size plus about a third:
// a bump should be a decision, not an accident. Run after `pnpm build`.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import process from 'node:process';
import { gzipSync } from 'node:zlib';

const dist = resolve(import.meta.dirname, '..', 'dist');

// Measured when the budget was set: scripts about 23 KB, whole site about 153 KB (gzip; most of the rest is the app icons).
// Slice 9, adoption 2: scripts raised 32 to 34 KB. pb-sheet (about 4.4 KB gzip) replaced rc-sheet (net +1.7 KB, 32.7 KB measured); the rest is headroom until later adoptions delete rc-ball, rc-queue and the old styles.
// Slice 9f: scripts raised 34 to 38 KB. pb-match-table (with pb-ball) and pb-choice-group replaced rc-match's table and the setup's buttons: measured 36.8 KB, up 3.9 KB from 32.9 KB; 9d (rc-ball) and 9g (cleanup) should give some back.
// Slice 9e: scripts raised 38 to 42 KB. pb-chip, pb-chip-strip and pb-field replaced the queue's and the name sheet's local buttons and input: measured 40.2 KB, up 2.6 KB from 37.6 KB. That is the last adoption; nothing more is left to delete but rc-queue's styles, already gone.
// Slice T2 (Play now): scripts raised 42 to 46 KB. The link reader, the result sheet and their checks add about 2.3 KB gzip (42.5 KB measured, up from 40.2 KB); the rest is headroom.
const BUDGET = { scripts: 46 * 1024, site: 200 * 1024 } as const;
// The guide (ADR 0012) is counted apart, and is never in the offline copy. Measured when the budget was set:
// about 400 KB gzip, mostly the demo GIF and a few screenshots; the limit is that plus about a third.
// Raised 540 to 1100 KB with the guide refresh: six phone screenshots of the tournament app (about 600 KB; PNGs do not gzip), each shown only on the page that uses it.
const GUIDE_BUDGET = 1100 * 1024;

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
