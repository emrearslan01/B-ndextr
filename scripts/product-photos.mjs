// Product photos for the site, from the originals in design/: the shop gallery, the picture of the
// cart, the stand-in for the 3D binder and the card for social media. The output is committed;
// run again when a photo changes, with a new output name (assets are cached for a year):  pnpm product-photos
import { mkdir } from 'node:fs/promises';
import sharp from 'sharp';

const OUT = 'apps/web/public/assets/img';
// The stage crops the sides of a 4:3 picture, so the wide photos get more background: [left, top, right, bottom]
const PHOTOS = {
  front: [0, 0, 0, 0],
  inside: [120, 154, 120, 154],
  label: [439, 0, 0, 0],
  back: [0, 0, 0, 0],
  pulls: [40, 250, 40, 253],
};

/** Continues the background of a photo beyond its edges, blurred so that no lines show. */
async function widen(file, [left, top, right, bottom]) {
  const photo = await sharp(file).removeAlpha().png().toBuffer();
  if (!(left + top + right + bottom)) return sharp(photo);
  const { width, height } = await sharp(photo).metadata();
  const wide = await sharp(photo).extend({ left, top, right, bottom, extendWith: 'copy' }).png().toBuffer();
  const soft = await sharp(wide).blur(60).png().toBuffer();
  // the photo fades into the blurred copy over the last pixels of the sides that were added
  const f = 14, x = left ? f : 0, y = top ? f : 0;
  const mask = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><filter id="b" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="${f / 3}"/></filter><rect x="${x || -60}" y="${y || -60}" width="${width - x - (right ? f : 0) + (x ? 0 : 60) + (right ? 0 : 60)}" height="${height - y - (bottom ? f : 0) + (y ? 0 : 60) + (bottom ? 0 : 60)}" fill="#fff" filter="url(#b)"/></svg>`);
  const cut = await sharp(photo).ensureAlpha().composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer();
  return sharp(await sharp(soft).composite([{ input: cut, left, top }]).png().toBuffer());
}
const save = (img, path, resize, quality) => Promise.all([
  img.clone().resize(resize).avif({ quality: quality - 18, effort: 5 }).toFile(`${path}.avif`),
  img.clone().resize(resize).webp({ quality, effort: 5 }).toFile(`${path}.webp`),
]);

await mkdir(`${OUT}/shop`, { recursive: true });
for (const [name, sides] of Object.entries(PHOTOS)) {
  const img = await widen(`design/${name}.webp`, sides);
  for (const width of [240, 800, 1440]) await save(img, `${OUT}/shop/${name}-${width}`, { width, height: (width * 3) / 4, fit: 'cover' }, 84);
}
// cart and checkout: a square with the front cover
await sharp('design/front.webp').extract({ left: 90, top: 0, width: 890, height: 1060 }).resize(320, 320, { fit: 'cover' }).webp({ quality: 84 }).toFile(`${OUT}/binder-320.webp`);
// link previews: 1200 × 630
const card = await widen('design/front.webp', [330, 0, 330, 21]);
await card.resize(1200, 630, { fit: 'cover' }).jpeg({ quality: 86, mozjpeg: true }).toFile(`${OUT}/og-binder.jpg`);
console.log('Photos written to', OUT);
