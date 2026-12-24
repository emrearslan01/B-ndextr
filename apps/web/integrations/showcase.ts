import { readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AstroIntegration } from 'astro';

/** Pages about ordering, and legal texts still waiting for a lawyer's approval. */
const LEFT_OUT = ['odeme', 'siparis-takip', 'sss', 'yasal'];

/** Showcase build only (see src/lib/showcase.ts): removes those pages and their sitemap entries. */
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
        logger.info(`left out: ${LEFT_OUT.join(', ')}`);
      },
    },
  };
}
