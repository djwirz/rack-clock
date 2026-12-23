import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import process from 'node:process';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

// The site is served under the repository name on GitHub Pages (ADR 0005).
// A short build id for the menu: the commit in CI, "dev" on a laptop.
const build = (process.env.GITHUB_SHA ?? 'dev').slice(0, 7);

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : [path];
  });
}

/** After the build, write dist/sw.js: the worker with this build's file list and cache name. */
function serviceWorker(): Plugin {
  let outDir = 'dist';
  return {
    name: 'rack-clock-service-worker',
    apply: 'build',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      const built = files(outDir)
        .map((f) => relative(outDir, f))
        .filter((f) => f !== 'sw.js')
        .sort();
      // The guide is for sharing, not for playing: clock users never download it (ADR 0011).
      const cached = built.filter((f) => !f.startsWith('guide/'));
      const hash = createHash('sha256');
      for (const f of built) hash.update(f).update(readFileSync(join(outDir, f)));
      const list = ['./', ...cached.filter((f) => f !== 'index.html')];
      const template = readFileSync(resolve(import.meta.dirname, 'sw/sw.template.js'), 'utf8');
      writeFileSync(
        join(outDir, 'sw.js'),
        template
          .replace('__CACHE__', `rack-clock-${hash.digest('hex').slice(0, 12)}`)
          .replace('__FILES__', JSON.stringify(list)),
      );
    },
  };
}

export default defineConfig({
  plugins: [serviceWorker()],
  base: '/rack-clock/',
  define: { __BUILD_ID__: JSON.stringify(build) },
  test: { include: ['src/**/*.test.ts'] },
});
