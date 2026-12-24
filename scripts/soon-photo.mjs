// The "coming soon" band of the home page from an upright photo of a lit doorway.
// Usage: node scripts/soon-photo.mjs <photo> <image folder>
// Wide: the doorway on the left, the dark wall carried on to both sides. Phone: the photo itself.
import sharp from 'sharp';
const [, , photo, out] = process.argv;
const W = 2420, H = 630, LEFT = 296, TOP = 240, FADE = 90;
const { data, info } = await sharp(photo).removeAlpha().greyscale().raw().toBuffer({ resolveWithObject: true });
const w = info.width, ch = info.channels;
const at = (x, y) => data[(y * w + x) * ch];
const side = (from) => { // mean tone at one edge of the photo, smoothed downwards
  const rows = Array.from({ length: H }, (_, y) => { let s = 0; for (let i = 0; i < 24; i++) s += at(from + i, y + TOP); return s / 24; });
  return rows.map((_, y) => { let s = 0, n = 0; for (let d = -40; d <= 40; d++) if (rows[y + d] !== undefined) { s += rows[y + d]; n++; } return s / n; });
};
const l = side(4), r = side(w - 28);
const buf = Buffer.alloc(W * H);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const px = x - LEFT, wall = (px < w / 2 ? l : r)[y] + (Math.random() - 0.5) * 2;
  const k = Math.max(0, Math.min(1, Math.min(px, w - 1 - px) / FADE)), t = k * k * (3 - 2 * k);
  buf[y * W + x] = Math.max(0, Math.round(t ? at(px, y + TOP) * t + wall * (1 - t) : wall));
}
const wide = sharp(buf, { raw: { width: W, height: H, channels: 1 } });
const phone = sharp(photo).greyscale().extract({ left: 0, top: 290, width: w - 4, height: info.height - 296 });
const save = async (img, name, width) => {
  const p = img.clone().resize({ width });
  await Promise.all([p.clone().avif({ quality: 82 }).toFile(`${out}/${name}.avif`), p.clone().webp({ quality: 93 }).toFile(`${out}/${name}.webp`)]);
};
await Promise.all([save(wide, 'soon-2420', W), save(wide, 'soon-1400', 1400), save(phone, 'soon-phone', w - 4)]);
