import { readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AstroIntegration } from 'astro';
import { build } from '../../../scripts/esbuild.mjs';

/** Pages after an order. */
const LEFT_OUT = ['odeme/sonuc', 'siparis-takip'];

/** Showcase build only (see src/lib/showcase.ts): removes those pages and their sitemap entries, and adds the votes API. */
export default function showcase(): AstroIntegration {
  return {
    name: 'bindex-showcase',
    hooks: {
      'astro:build:done': async ({ dir, logger }) => {
        const out = fileURLToPath(dir);
        for (const page of LEFT_OUT) {
          await rm(join(out, `${page}.html`), { force: true });
          await rm(join(out, page), { recursive: true, force: true });
        }
        const sitemap = join(out, 'sitemap.xml');
        const lines = (await readFile(sitemap, 'utf8')).split('\n');
        await writeFile(sitemap, lines.filter((l) => !LEFT_OUT.some((page) => new RegExp(`bindextr\\.com/${page}[/<]`).test(l))).join('\n'));
        await build({
          entryPoints: [fileURLToPath(new URL('../../api/src/votes-only.ts', import.meta.url))],
          outfile: join(out, '_worker.js'),
          bundle: true, format: 'esm', target: 'es2022', minify: true, legalComments: 'none', logLevel: 'warning',
        });
        // everything else is a plain file and does not count as a request to the Worker
        await writeFile(join(out, '_routes.json'), JSON.stringify({ version: 1, include: ['/api/votes'], exclude: [] }));
        logger.info(`left out: ${LEFT_OUT.join(', ')}`);
      },
    },
  };
}
