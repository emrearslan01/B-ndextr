import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AstroIntegration } from 'astro';

/** px → rem (16px = 1rem). PX in capitals stays: lengths inside an SVG, which grows by itself. Conditions of @media stay in px: they ask about the real window. */
export function pxToRem(css: string): string {
  return css
    .split(/(\/\*[\s\S]*?\*\/|@media[^{]*|url\([^)]*\))/)
    .map((part, i) => (i % 2 ? part : part.replace(/(?<![\w.#-])(-?)(\d*\.?\d+)px\b/g, (_, sign: string, n: string) => (Number(n) ? `${sign}${+(Number(n) / 16).toFixed(5)}rem` : '0rem'))))
    .join('');
}

/**
 * Stylesheets are written in px for a 1440px wide window. The built files use rem, and
 * css/style.css lets 1rem grow with the window ("html{font-size:…}"), so a big monitor
 * shows the same composition, only larger. Phones and laptops keep 1rem = 16px.
 */
export default function cssScale(): AstroIntegration {
  return {
    name: 'bindex-css-scale',
    hooks: {
      'astro:build:done': async ({ dir }) => {
        const css = join(fileURLToPath(dir), 'css');
        for (const name of await readdir(css)) {
          const file = join(css, name);
          // The one rule that defines the size of 1rem is marked and stays as it is.
          const [before = '', rule = '', after = ''] = (await readFile(file, 'utf8')).split(/(html\{font-size:[^}]*\})/);
          await writeFile(file, pxToRem(before) + rule + pxToRem(after));
        }
      },
    },
  };
}
