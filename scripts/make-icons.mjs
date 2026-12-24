// Builds the favicon set: the BX mark in white on a black tile.
//   pnpm icons
import sharp from 'sharp';
import { writeFile, mkdir } from 'node:fs/promises';
import { build } from './esbuild.mjs';

const OUT = 'apps/web/public/assets/icons';
const { outputFiles } = await build({ entryPoints: ['apps/web/src/lib/brand.ts'], bundle: true, write: false, format: 'esm' });
const { MARK } = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`);

/** width: share of the tile that the mark takes; round: rounded corners (phones round the corners themselves). */
const tile = (size, width, round) => {
  const w = size * width, h = (w * MARK.height) / MARK.width;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><rect width="${size}" height="${size}" rx="${round ? size * 0.22 : 0}" fill="#0B0B0C"/><svg x="${(size - w) / 2}" y="${(size - h) / 2}" width="${w}" height="${h}" viewBox="${MARK.viewBox}"><path fill="#FFF" fill-rule="evenodd" d="${MARK.d}"/></svg></svg>`;
};

await mkdir(OUT, { recursive: true });
await writeFile(`${OUT}/favicon.svg`, tile(64, 0.84, true));
await sharp(Buffer.from(tile(180, 0.7))).png().toFile(`${OUT}/apple-touch-icon.png`);
await sharp(Buffer.from(tile(512, 0.7))).png().toFile(`${OUT}/icon-512.png`);
await sharp(Buffer.from(tile(192, 0.7))).png().toFile(`${OUT}/icon-192.png`);
await sharp(Buffer.from(tile(32, 0.86, true))).png().toFile(`${OUT}/favicon-32.png`);
console.log('Icons written to', OUT);
