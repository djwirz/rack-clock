// A size budget for the built app (slice 7). Fails if the gzip size of the scripts, or of
// everything in dist, grows past the limit. The limits are today's size plus about a third:
// a bump should be a decision, not an accident. Run after `pnpm build`.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { gzipSync } from 'node:zlib';

const dist = resolve(import.meta.dirname, '..', 'dist');

// Measured when the budget was set: scripts about 23 KB, whole site about 153 KB (gzip; most of the rest is the app icons).
const BUDGET = { scripts: 32 * 1024, site: 200 * 1024 } as const;

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : [path];
  });
}

let scripts = 0;
let site = 0;
for (const f of files(dist)) {
  const size = gzipSync(readFileSync(f)).length;
  site += size;
  if (f.endsWith('.js') && !f.endsWith('sw.js')) scripts += size;
}

const kb = (n: number): string => `${(n / 1024).toFixed(1)} KB`;
console.log(
  `scripts ${kb(scripts)} of ${kb(BUDGET.scripts)}; site ${kb(site)} of ${kb(BUDGET.site)} (gzip)`,
);
if (scripts > BUDGET.scripts || site > BUDGET.site) {
  console.error(
    'Over the size budget. If the growth is wanted, raise the limit in scripts/size.ts.',
  );
  process.exit(1);
}
