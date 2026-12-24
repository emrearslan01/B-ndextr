// Pictures of the shop page, taken from the 3D binder (apps/web/src/scripts/binder.ts).
// The output is committed; run again when the binder changes:  pnpm shop-photos [folder]
import { mkdir } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import sharp from 'sharp';
import { build } from './esbuild.mjs';

const PUBLIC = 'apps/web/public';
const OUT = process.argv[2] ?? `${PUBLIC}/assets/img/shop`;
const WIDTHS = [240, 800, 1600];
const PHOTO = { w: 1600, h: 1200 };

// yaw/pitch turn the binder, at is the point the camera looks at, far its distance.
const SHOTS = {
  open: { open: 1, yaw: 0, pitch: 0.1, at: [0, -0.06, 0], far: 13 },
  leather: { yaw: -0.62, pitch: 0.3, at: [0.95, 1.12, 0], far: 4.4 },
};
// Straight on, for the size drawing: transparent and cut to the outline.
const FLAT = { 'size-front': { yaw: 0 }, 'size-side': { yaw: -Math.PI / 2 } };

const scene = `
import { SIZE, createBinder } from './apps/web/src/scripts/binder.ts';
const T = window.THREE;
window.setup = async () => {
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.outputEncoding = T.sRGBEncoding;
  renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.setClearColor(0, 0);
  document.body.append(renderer.domElement);
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(26, 1, 0.1, 200);
  const pm = new T.PMREMGenerator(renderer), env = new T.Scene();
  env.add(new T.Mesh(new T.BoxGeometry(30, 30, 30), new T.MeshBasicMaterial({ color: new T.Color(.1, .1, .11), side: T.BackSide })));
  const soft = (w, h, l, x, y, z, rx, ry) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(l, l, l), side: T.DoubleSide })); m.position.set(x, y, z); m.rotation.set(rx, ry, 0); env.add(m); };
  soft(12, 6, 7, 0, 9, 3, Math.PI / 2, 0); soft(5, 9, 5, -10, 2, 4, 0, Math.PI / 2); soft(5, 9, 4, 10, 1, 2, 0, -Math.PI / 2);
  scene.environment = pm.fromScene(env, .04).texture;
  const key = new T.DirectionalLight(0xffffff, .95); key.position.set(-4, 6, 8); key.castShadow = true;
  key.shadow.mapSize.set(4096, 4096); key.shadow.radius = 5; key.shadow.normalBias = .02;
  Object.assign(key.shadow.camera, { left: -5, right: 5, top: 4.6, bottom: -4.6, near: 1, far: 22 }); scene.add(key);
  const side = new T.DirectionalLight(0xffffff, .22); side.position.set(8, 2, 5); scene.add(side, new T.HemisphereLight(0xffffff, 0x8a8a92, .12));
  const { book, pose, mats } = await createBinder(T);
  mats.pull.color.set(0xf5b800).convertSRGBToLinear(); // the film curve below brightens it to the yellow of the photos
  const spin = new T.Group(); spin.add(book); scene.add(spin);
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'), r = g.createRadialGradient(256, 256, 0, 256, 256, 256);
  r.addColorStop(0, 'rgba(12,16,24,.62)'); r.addColorStop(.4, 'rgba(12,16,24,.25)'); r.addColorStop(1, 'rgba(12,16,24,0)'); g.fillStyle = r; g.fillRect(0, 0, 512, 512);
  const ground = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, depthWrite: false })); ground.rotation.x = -Math.PI / 2; ground.position.y = -2.08; scene.add(ground);
  window.shoot = (o, w, h, flat) => {
    const k = o.open ?? 0; pose(k, 1);
    book.rotation.y = (1 - k) * Math.PI / 2; const depth = (1 - k) * (SIZE.width / 2 - .08) + k * .2;
    book.position.set(-Math.sin(book.rotation.y) * depth, 0, -Math.cos(book.rotation.y) * depth);
    spin.rotation.set(o.pitch ?? 0, o.yaw, 0);
    ground.visible = !flat; ground.scale.set(1.1 + (4 + k * 4) * Math.abs(Math.cos(o.yaw)) + 1.2 * Math.abs(Math.sin(o.yaw)), 2 + 2.4 * Math.abs(Math.sin(o.yaw)), 1);
    camera.fov = flat ? 3 : 26; const [x, y, z] = o.at ?? [0, 0, 0], d = flat ? 95 : o.far;
    camera.position.set(x, y + (flat ? 0 : d * .05), d); camera.lookAt(x, y, z);
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); renderer.render(scene, camera);
    return renderer.domElement.toDataURL('image/png');
  };
};`;

const { outputFiles } = await build({ stdin: { contents: scene, resolveDir: '.', loader: 'js' }, bundle: true, write: false, format: 'iife' });
const TYPES = { webp: 'image/webp', js: 'text/javascript' };
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage();
page.on('pageerror', (e) => { throw e; });
await page.route('http://studio.test/**', (route) => {
  const { pathname } = new URL(route.request().url());
  return pathname === '/' ? route.fulfill({ contentType: 'text/html', body: '<body>' }) : route.fulfill({ path: PUBLIC + pathname, contentType: TYPES[pathname.split('.').pop()] });
});
await page.goto('http://studio.test/');
await page.addScriptTag({ url: '/vendor/three.min.js' });
await page.addScriptTag({ content: outputFiles[0].text });
await page.evaluate(() => window.setup());
const shoot = async (...args) => Buffer.from((await page.evaluate((a) => window.shoot(...a), args)).split(',')[1], 'base64');
await mkdir(OUT, { recursive: true });

const backdrop = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${PHOTO.w}" height="${PHOTO.h}"><defs>
<radialGradient id="g" cx=".5" cy=".4" r=".8"><stop stop-color="#EFEDF4"/><stop offset=".55" stop-color="#E2E0E9"/><stop offset="1" stop-color="#C6C4CF"/></radialGradient></defs>
<rect width="100%" height="100%" fill="url(#g)"/></svg>`);
const save = (img, name, widths, quality) => Promise.all(widths.flatMap((w) => [
  img.clone().resize({ width: w }).avif({ quality: quality - 18, effort: 5 }).toFile(`${OUT}/${name}-${w}.avif`),
  img.clone().resize({ width: w }).webp({ quality, effort: 5 }).toFile(`${OUT}/${name}-${w}.webp`),
]));

for (const [name, shot] of Object.entries(SHOTS)) {
  const raw = await sharp(await shoot(shot, PHOTO.w * 2, PHOTO.h * 2, false)).resize(PHOTO.w, PHOTO.h).png().toBuffer();
  await save(sharp(await sharp(backdrop).composite([{ input: raw }]).png().toBuffer()), name, WIDTHS, 82);
}
// Both views at the same scale, so their heights match in the drawing.
for (const [name, shot] of Object.entries(FLAT)) {
  const cut = await sharp(await shoot(shot, 2400, 2400, true)).trim({ threshold: 1 }).png().toBuffer();
  const { width, height } = await sharp(cut).metadata();
  console.log(name, width, height);
  await sharp(cut).resize({ height: 1000 }).avif({ quality: 64 }).toFile(`${OUT}/${name}.avif`);
  await sharp(cut).resize({ height: 1000 }).webp({ quality: 82 }).toFile(`${OUT}/${name}.webp`);
}
await browser.close();
console.log('Pictures written to', OUT);
