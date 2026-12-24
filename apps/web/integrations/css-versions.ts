import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AstroIntegration } from 'astro';

/**
 * /css/style.css → /css/style.css?v=<hash of the content>, in every page and in the
 * service worker. Without it browsers and the Cloudflare cache keep serving the
 * previous stylesheet for hours next to the new page.
 */
export default function cssVersions(): AstroIntegration {
  return {
    name: 'bindex-css-versions',
    hooks: {
      'astro:build:done': async ({ dir }) => {
        const out = fileURLToPath(dir);
        const versions = new Map<string, string>();
        for (const name of await readdir(join(out, 'css'))) {
          versions.set(name, createHash('sha256').update(await readFile(join(out, 'css', name))).digest('hex').slice(0, 10));
        }
        const files = (await readdir(out, { recursive: true })).filter((f) => f.endsWith('.html') || f === 'sw.js');
        for (const file of files) {
          const text = await readFile(join(out, file), 'utf8');
          const next = text.replace(/\/css\/([\w-]+\.css)(?=["'])/g, (url, name: string) => {
            const version = versions.get(name);
            if (!version) throw new Error(`${file}: ${url} does not exist`);
            return `${url}?v=${version}`;
          });
          if (next !== text) await writeFile(join(out, file), next);
        }
      },
    },
  };
}
