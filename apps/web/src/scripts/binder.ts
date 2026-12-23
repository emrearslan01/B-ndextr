// ==========================================================================
// BINDEX — the 3D product: a zip-around card binder that really opens.
//
// Book space: the spine lies along y at the origin and the inside faces +z.
// Both covers and every card page are hinged to the spine, so one number
// (`open`) folds the whole thing shut and a second one (`flip`) turns the pages.
// ==========================================================================

import { MARK, WORDMARK } from '../lib/brand';

// Three.js r149 ships no type declarations (see showroom.ts).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Three = any;
type Pt = [number, number];

/** `spine` + two boards is the total thickness: 0.61, two thirds of the first version (0.92). */
export const SIZE = { width: 3.35, height: 4, spine: 0.44 };
const { width: W, height: H, spine: S } = SIZE;
const RADIUS = 0.36; // free corners
const BOARD = 0.085; // cover thickness
const SEAM = 0.07; // outside seam, measured from the spine edge of each cover
const LINER = 0.05; // inside panel height
const TILT = 0.1; // the covers do not lie completely flat
const PAGES = 7;

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (v: number) => { const x = clamp01(v); return x * x * x * (x * (x * 6 - 15) + 10); };
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
/** Progress of one part of a longer animation. */
const part = (v: number, from: number, to: number) => smooth((v - from) / (to - from));

// --------------------------------------------------------------------------
// Textures drawn on a canvas
// --------------------------------------------------------------------------
function canvas(w: number, h: number) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  return { c, g: c.getContext('2d')! };
}

function colourTexture(T: Three, c: HTMLCanvasElement) {
  const tex = new T.CanvasTexture(c);
  tex.encoding = T.sRGBEncoding; tex.anisotropy = 8;
  return tex;
}

/** A photo of leather that repeats every `size` units (the flat parts are mapped in book units). */
function leatherTexture(T: Three, src: string, size: Pt, wrapping: Three): Promise<Three> {
  return new T.TextureLoader().loadAsync(src).then((tex: Three) => {
    tex.wrapS = tex.wrapT = wrapping; tex.repeat.set(1 / size[0], 1 / size[1]); tex.anisotropy = 16;
    return tex;
  });
}

/** The BINDEX wordmark pressed into the leather, `width` units wide; the lit lower edge gives it depth. */
function wordmarkPlane(T: Three, width: number) {
  const w = 2400, h = 344, scale = 0.42, pad = 24;
  const { c, g } = canvas(Math.ceil(w * scale + pad * 2), Math.ceil(h * scale + pad * 2));
  const path = new Path2D(WORDMARK.d);
  for (const [style, dx, dy] of [['rgba(255,255,255,0.42)', 3, 4], ['#000', -2, -3], ['#0c0c0d', 0, 0]] as Array<[string, number, number]>) {
    g.setTransform(scale, 0, 0, scale, pad + dx, pad + dy);
    g.fillStyle = style; g.fill(path, 'evenodd');
  }
  const k = width / (w * scale);
  const mat = new T.MeshBasicMaterial({ map: colourTexture(T, c), transparent: true, opacity: 0.55, depthWrite: false });
  return new T.Mesh(new T.PlaneGeometry(c.width * k, c.height * k), mat);
}

// The customer's name, foil-stamped in silver on the front cover. Sizes in book units.
const NAME = { width: 2.7, height: 0.62, size: 0.135, line: 0.2, spacing: 0.03, slant: 0.2, pad: 0.04, baseline: 0.065, letterTime: 0.42 };

/** A strip whose letters appear one by one. Text ends at the right edge, so earlier
 * letters glide to the left; long names continue on a second and third line, and then get smaller. */
async function nameStrip(T: Three) {
  await document.fonts.load('600 40px Inter', 'AĞİŞ').catch(() => []); // Turkish letters are in a second file
  const k = 720, px = NAME.size * k;
  const { c, g } = canvas(Math.round(NAME.width * k), Math.round(NAME.height * k));
  const map = colourTexture(T, c);
  const mesh = new T.Mesh(new T.PlaneGeometry(NAME.width, NAME.height), new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false }));
  mesh.visible = false;
  let letters: Array<{ ch: string; at: number; to: 0 | 1 }> = []; // at: 0 not there … 1 finished
  const foil = g.createLinearGradient(0, -px * 0.75, 0, px * 0.1);
  foil.addColorStop(0, '#fbfcfd'); foil.addColorStop(0.45, '#c3c7cd'); foil.addColorStop(0.55, '#aeb3ba'); foil.addColorStop(1, '#e9ebee');

  const paint = () => {
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height);
    g.font = `600 ${px}px Inter, 'Lucida Sans Unicode', sans-serif`;
    const widths = letters.map((l) => (g.measureText(l.ch).width + NAME.spacing * k) * smooth(l.at * 1.6));
    const room = (NAME.width - NAME.pad * 2) * k, widthOf = (from: number, to: number) => widths.slice(from, to).reduce((x, w) => x + w, 0);
    /** Where each line starts when lines break between words. */
    const breaks = (max: number) => {
      const starts = [0]; let word = 0;
      letters.forEach((l, i) => {
        if (word > starts[starts.length - 1]! && l.ch !== ' ' && widthOf(starts[starts.length - 1]!, i + 1) > max) starts.push(word);
        if (l.ch === ' ') word = i + 1;
      });
      return starts;
    };
    let s = 1, starts = breaks(room);
    const lineEnd = (n: number) => (n + 1 < starts.length ? starts[n + 1]! - 1 : letters.length); // without the space at the break
    const fits = () => starts.length * NAME.line * s <= NAME.height && starts.every((from, n) => widthOf(from, lineEnd(n)) * s <= room);
    while (!fits()) { s *= 0.94; starts = breaks(room / s); }
    starts.forEach((from, n) => {
      const to = lineEnd(n), up = (starts.length - 1 - n) * NAME.line * s;
      let x = c.width - NAME.pad * k - widthOf(from, to) * s;
      for (let i = from; i < to; i++) {
        const l = letters[i]!, p = smooth(l.at), y = (NAME.height - NAME.baseline - up) * k + (1 - p) * px * 0.22;
        g.setTransform(s, 0, -NAME.slant * s, s, x, y);
        g.globalAlpha = p * 0.6; g.fillStyle = '#000'; g.fillText(l.ch, -2, -3); // pressed-in upper edge
        g.globalAlpha = p; g.fillStyle = foil;
        g.shadowColor = `rgba(255,255,255,${(1 - p) * 0.9})`; g.shadowBlur = (1 - p) * 40;
        g.fillText(l.ch, 0, 0);
        g.shadowBlur = 0; g.shadowColor = 'transparent';
        x += widths[i]! * s;
      }
    });
    g.globalAlpha = 1; map.needsUpdate = true; mesh.visible = letters.length > 0;
  };

  return {
    mesh,
    set(text: string) {
      const old = letters.filter((l) => l.to === 1), next = [...text];
      let head = 0, tail = 0;
      while (head < Math.min(old.length, next.length) && old[head]!.ch === next[head]) head++;
      while (tail < Math.min(old.length, next.length) - head && old[old.length - 1 - tail]!.ch === next[next.length - 1 - tail]) tail++;
      const fresh = next.slice(head, next.length - tail).map((ch) => ({ ch, at: 0, to: 1 as const }));
      const gone = new Set(old.slice(head, old.length - tail));
      const before = head ? letters.indexOf(old[head - 1]!) + 1 : 0;
      letters.splice(before, 0, ...fresh);
      letters.forEach((l) => { if (gone.has(l)) l.to = 0; });
    },
    /** Moves the letters on by `dt` seconds; false when nothing is left to do. */
    step(dt: number): boolean {
      const busy = letters.filter((l) => l.at !== l.to);
      if (!busy.length) return false;
      for (const l of busy) l.at = l.to ? Math.min(1, l.at + dt / NAME.letterTime) : Math.max(0, l.at - (dt / NAME.letterTime) * 2);
      letters = letters.filter((l) => l.to === 1 || l.at > 0);
      paint();
      return true;
    },
  };
}

const PAGE = { length: 3.14, height: 3.62, bind: 0.345, card: [0.8, 1.115] as Pt, gap: 0.07 };

/** One card page: 3 × 3 pockets holding plain BX cards. Binding edge on the left. */
function pageTexture(T: Three) {
  const k = 330;
  const { c, g } = canvas(Math.round(PAGE.length * k), Math.round(PAGE.height * k));
  g.fillStyle = '#0d0d0f'; g.fillRect(0, 0, c.width, c.height);
  const box = (x: number, y: number, w: number, h: number, r: number) => { g.beginPath(); g.roundRect(x * k, y * k, w * k, h * k, r * k); };
  const [cw, ch] = PAGE.card;
  const top = (PAGE.height - ch * 3 - PAGE.gap * 2) / 2;
  const mark = new Path2D(MARK.d);
  for (let row = 0; row < 3; row++) for (let col = 0; col < 3; col++) {
    const x = PAGE.bind + 0.07 + col * (cw + PAGE.gap), y = top + row * (ch + PAGE.gap);
    const fill = g.createLinearGradient(x * k, y * k, (x + cw) * k, (y + ch) * k);
    fill.addColorStop(0, '#9b9b9d'); fill.addColorStop(0.5, '#858587'); fill.addColorStop(1, '#78787a');
    box(x, y, cw, ch, 0.05); g.fillStyle = fill; g.fill();
    // clear pocket: bright rim, shaded lower edge
    box(x - 0.018, y - 0.018, cw + 0.036, ch + 0.036, 0.06); g.lineWidth = 3; g.strokeStyle = 'rgba(255,255,255,.22)'; g.stroke();
    box(x + 0.012, y + 0.012, cw - 0.024, ch - 0.024, 0.045); g.lineWidth = 4; g.strokeStyle = 'rgba(0,0,0,.22)'; g.stroke();
    const s = (cw * 0.46 * k) / MARK.width;
    g.save(); g.translate((x + cw * 0.27) * k, (y + ch / 2) * k - (MARK.height * s) / 2); g.scale(s, s);
    g.fillStyle = '#0c0c0d'; g.fill(mark, 'evenodd'); g.restore();
  }
  // clear plastic along the free edges, so a pile of pages reads as separate sheets
  const rim = g.createLinearGradient((PAGE.length - 0.06) * k, 0, c.width, 0);
  rim.addColorStop(0, 'rgba(200,204,210,.05)'); rim.addColorStop(0.7, 'rgba(200,204,210,.28)'); rim.addColorStop(1, 'rgba(225,228,232,.75)');
  g.fillStyle = rim; g.fillRect((PAGE.length - 0.06) * k, 0, 0.06 * k, c.height);
  // seams
  g.setLineDash([9, 6]); g.lineWidth = 2; g.strokeStyle = 'rgba(0,0,0,.9)';
  box(PAGE.bind, 0.03, PAGE.length - PAGE.bind - 0.07, PAGE.height - 0.06, 0.06); g.stroke();
  g.beginPath(); g.moveTo(0.2 * k, 0); g.lineTo(0.2 * k, c.height); g.stroke();
  return colourTexture(T, c);
}

// --------------------------------------------------------------------------
// Outlines
// --------------------------------------------------------------------------
/** The three free edges of a cover: from the spine along the top, round the front edge, back along the bottom. */
function freeEdge(inset: number, side: number, from = 0): Pt[] {
  const x = W - inset, y = H / 2 - inset, r = Math.max(RADIUS - inset, 0.03), pts: Pt[] = [[from, y]];
  for (const [cy, a0] of [[y - r, Math.PI / 2], [-y + r, 0]] as Pt[]) {
    for (let i = 0; i <= 14; i++) { const a = a0 - (i / 14) * (Math.PI / 2); pts.push([x - r + Math.cos(a) * r, cy + Math.sin(a) * r]); }
  }
  pts.push([from, -y]);
  return pts.map(([px, py]) => [px * side, py]);
}

function shapeOf(T: Three, pts: Pt[]) { return new T.Shape(pts.map(([x, y]) => new T.Vector2(x, y))); }

/** Rounded rectangle, centred. */
function roundRect(T: Three, w: number, h: number, r: number) {
  const s = new T.Shape(), x = w / 2 - r, y = h / 2 - r, q = Math.PI / 2;
  s.absarc(x, y, r, 0, q); s.absarc(-x, y, r, q, 2 * q); s.absarc(-x, -y, r, 2 * q, 3 * q); s.absarc(x, -y, r, 3 * q, 4 * q);
  return s;
}

interface Step { x: number; y: number; angle: number }
/** Evenly spaced points on a polyline. */
function along(pts: Pt[], gap: number, offset = 0): Step[] {
  const out: Step[] = []; let left = offset;
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1]!, [bx, by] = pts[i]!, len = Math.hypot(bx - ax, by - ay);
    if (len === 0) continue;
    for (; left <= len; left += gap) out.push({ x: ax + ((bx - ax) * left) / len, y: ay + ((by - ay) * left) / len, angle: Math.atan2(by - ay, bx - ax) });
    left -= len;
  }
  return out;
}

// --------------------------------------------------------------------------
// The model
// --------------------------------------------------------------------------
export async function createBinder(T: Three) {
  const lin = (hex: number) => new T.Color(hex).convertSRGBToLinear();
  // outside: fine cross-grain (saffiano) leather (used as relief), inside: smooth dark leather (used as it is)
  const [crossGrain, smoothLeather] = await Promise.all([
    leatherTexture(T, '/assets/img/leather-saffiano-fine.webp', [3.5, 3.5], T.RepeatWrapping),
    leatherTexture(T, '/assets/img/leather-in.webp', [2.6, 1.73], T.MirroredRepeatWrapping),
  ]);
  smoothLeather.encoding = T.sRGBEncoding;
  crossGrain.offset.y = 0.5; // the join between two repeats falls at the stitched edge, not across the middle
  const mats = {
    leather: new T.MeshPhysicalMaterial({ envMapIntensity: 0.34, specularIntensity: 0.7, color: lin(0x232326), roughness: 0.5, map: crossGrain, bumpMap: crossGrain, bumpScale: 0.02 }),
    band: new T.MeshStandardMaterial({ envMapIntensity: 0.5, color: lin(0x111112), roughness: 0.92 }),
    pull: new T.MeshStandardMaterial({ envMapIntensity: 0.4, color: lin(0xf7d11e), roughness: 0.42 }),
  };
  // the weave is only a few pixels wide on screen: read a sharper mip level so it does not blur into plain black
  mats.leather.onBeforeCompile = (shader: Three) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', '#ifdef USE_MAP\n diffuseColor *= texture2D(map, vUv, -1.0);\n#endif');
  };
  const inside = new T.MeshPhysicalMaterial({ envMapIntensity: 0.3, specularIntensity: 0.5, color: lin(0xb4b4b6), roughness: 0.62, map: smoothLeather, bumpMap: smoothLeather, bumpScale: 0.006 });
  const matt = new T.MeshStandardMaterial({ envMapIntensity: 0.5, color: lin(0x161617), roughness: 0.62, metalness: 0.2 }); // slider and ring
  const metal = new T.MeshStandardMaterial({ envMapIntensity: 1, color: lin(0x3a3a3d), roughness: 0.32, metalness: 0.85 });
  const thread = new T.MeshLambertMaterial({ color: lin(0x050505), envMap: null }); // matt black, no highlights
  const paper = new T.MeshStandardMaterial({ envMapIntensity: 0.4, color: lin(0xf1eeec), roughness: 0.8 });
  const clear = new T.MeshPhysicalMaterial({ envMapIntensity: 1, color: lin(0xb9bcc2), roughness: 0.15, transparent: true, opacity: 0.32, side: T.DoubleSide });

  const mesh = (parent: Three, geo: Three, mat: Three, x = 0, y = 0, z = 0) => {
    const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); return m;
  };
  /** Plate of the given thickness standing on z = 0, with softened edges. */
  const plate = (shape: Three, thickness: number, bevel = 0.02) => {
    const geo = new T.ExtrudeGeometry(shape, { depth: thickness - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 4, curveSegments: 16 });
    geo.translate(0, 0, bevel); return geo;
  };
  const dummy = new T.Object3D();
  const row = (parent: Three, geo: Three, mat: Three, steps: Step[], z: number) => {
    const m = new T.InstancedMesh(geo, mat, steps.length);
    steps.forEach((s, i) => { dummy.position.set(s.x, s.y, z); dummy.rotation.set(0, 0, s.angle); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); });
    parent.add(m); return m;
  };
  const stitchGeo = new T.BoxGeometry(0.046, 0.013, 0.01);
  const stitch = (parent: Three, pts: Pt[], z: number) => row(parent, stitchGeo, thread, along(pts, 0.068), z);
  const seamGeo = new T.BoxGeometry(0.056, 0.02, 0.022);
  const seam = (parent: Three, pts: Pt[], z: number) => row(parent, seamGeo, thread, along(pts, 0.088), z - 0.006);
  const rectPts = (cx: number, cy: number, w: number, h: number): Pt[] => [[cx - w / 2, cy - h / 2], [cx + w / 2, cy - h / 2], [cx + w / 2, cy + h / 2], [cx - w / 2, cy + h / 2], [cx - w / 2, cy - h / 2]];

  const book = new T.Group();

  // ---- spine: rounded outside, padded inside
  const back = new T.Shape(), half = S / 2 + BOARD;
  back.moveTo(-half, 0); back.bezierCurveTo(-half, -0.17, -half + 0.16, -0.24, 0, -0.24); back.bezierCurveTo(half - 0.16, -0.24, half, -0.17, half, 0); back.lineTo(-half, 0);
  const spineGeo = new T.ExtrudeGeometry(back, { depth: H - 0.03, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelOffset: -0.015, bevelSegments: 3, curveSegments: 20 });
  spineGeo.rotateX(Math.PI / 2); spineGeo.translate(0, H / 2 - 0.015, -0.004);
  mesh(book, spineGeo, mats.leather);
  // the pages meet on a rounded leather roll; it relaxes a little when the book lies open
  const rollShape = new T.Shape(); rollShape.moveTo(0.17, 0); rollShape.absellipse(0, 0, 0.17, 0.38, 0, Math.PI, false, 0); rollShape.lineTo(0.17, 0);
  const rollGeo = new T.ExtrudeGeometry(rollShape, { depth: H - 0.42, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelOffset: -0.03, bevelSegments: 4, curveSegments: 40 });
  rollGeo.rotateX(Math.PI / 2); rollGeo.translate(0, (H - 0.42) / 2, 0);
  // lighter along the crest, dark where it meets the covers, so the curve reads from the front too
  const at = rollGeo.attributes.position, shade = new Float32Array(at.count * 3);
  for (let i = 0; i < at.count; i++) shade.fill(0.22 + 1.5 * clamp01(at.getZ(i) / 0.38) ** 3, i * 3, i * 3 + 3);
  rollGeo.setAttribute('color', new T.BufferAttribute(shade, 3));
  const rollMat = inside.clone(); rollMat.vertexColors = true; rollMat.roughness = 0.45;
  const roll = mesh(book, rollGeo, rollMat);
  for (const y of [1, -1]) mesh(book, new T.BoxGeometry(S - 0.02, 0.05, 0.18), mats.band, 0, y * (H / 2 - 0.19), 0.08);

  // ---- covers. Local x runs from the hinge to the free edge, inside faces +z.
  const teethGeo = new T.BoxGeometry(0.015, 0.042, 0.042);
  const makeCover = (side: 1 | -1) => {
    const g = new T.Group(); g.position.x = (side * S) / 2; book.add(g);
    mesh(g, plate(shapeOf(T, freeEdge(0, side)), BOARD, 0.035), mats.leather, 0, 0, -BOARD);
    // zipper wall and teeth
    const wall = shapeOf(T, [...freeEdge(0.06, side), ...freeEdge(0.15, side).reverse()]);
    mesh(g, new T.ExtrudeGeometry(wall, { depth: S / 2 - 0.03, bevelEnabled: false }), mats.band);
    row(g, teethGeo, metal, along(freeEdge(0.086, side), 0.03, side > 0 ? 0 : 0.015), S / 2 - 0.021);
    // outside: edge stitching and the seam next to the spine
    seam(g, freeEdge(0.11, side, SEAM), -BOARD);
    seam(g, [[side * SEAM, H / 2 - 0.05], [side * SEAM, -H / 2 + 0.05]], -BOARD);
    mesh(g, new T.BoxGeometry(0.012, H - 0.05, 0.006), mats.band, side * 0.2, 0, -BOARD);
    // inside panel
    mesh(g, plate(shapeOf(T, freeEdge(0.19, side, 0.06)), LINER, 0.025), inside);
    stitch(g, [...freeEdge(0.26, side, 0.13), [side * 0.13, H / 2 - 0.26]], LINER);
    return g;
  };
  const front = makeCover(-1), rear = makeCover(1);
  const mid = 1.61; // centre of the inside panel
  const face = 1.8; // centre of the outside, between the spine seam and the edge

  const backLogo = wordmarkPlane(T, 1.25); backLogo.position.set(face, -1.42, -BOARD - 0.003); backLogo.rotation.y = Math.PI; rear.add(backLogo);

  // ---- the customer's name, lower right of the front cover
  const name = await nameStrip(T);
  name.mesh.position.set(-(W - 0.32 - NAME.width / 2), -1.64 - NAME.baseline + NAME.height / 2, -BOARD - 0.003); name.mesh.rotation.y = Math.PI; front.add(name.mesh);

  // ---- inside the front cover: name label behind a stitched frame, BINDEX below
  const lx = -mid, ly = 1.16, fw = 2.36, fh = 0.8, notch = 0.17;
  const frame = new T.Shape();
  frame.moveTo(-fw / 2, -fh / 2); frame.lineTo(fw / 2, -fh / 2); frame.lineTo(fw / 2, fh / 2); frame.lineTo(-fw / 2, fh / 2);
  frame.lineTo(-fw / 2, notch); frame.absarc(-fw / 2, 0, notch, Math.PI / 2, -Math.PI / 2, true); frame.lineTo(-fw / 2, -fh / 2);
  const hole = new T.Path(), hw = 1.03, hh = 0.27;
  hole.moveTo(-hw + 0.03, -hh); hole.lineTo(-hw + 0.03, hh); hole.lineTo(hw, hh); hole.lineTo(hw, -hh); hole.lineTo(-hw + 0.03, -hh);
  frame.holes.push(hole);
  mesh(front, plate(frame, 0.05, 0.012), inside, lx, ly, LINER);
  mesh(front, new T.PlaneGeometry(2.055, 0.6), paper, lx + 0.0225, ly, LINER + 0.012);
  stitch(front, [[-fw / 2 + 0.05, -notch - 0.05], [-fw / 2 + 0.05, -fh / 2 + 0.05], [fw / 2 - 0.05, -fh / 2 + 0.05], [fw / 2 - 0.05, fh / 2 - 0.05], [-fw / 2 + 0.05, fh / 2 - 0.05], [-fw / 2 + 0.05, notch + 0.05]].map(([x, y]) => [x! + lx, y! + ly] as Pt), LINER + 0.05);
  const inner = wordmarkPlane(T, 1); inner.position.set(lx, -1.46, LINER + 0.003); front.add(inner);

  // ---- inside the back cover: four pockets with clear sleeves
  const pw = 1.34, ph = 0.96;
  const sleeve = new T.Shape(), sw = 1.1;
  sleeve.moveTo(-sw / 2, 0); sleeve.lineTo(sw / 2, 0); sleeve.lineTo(sw / 2, 0.76); sleeve.lineTo(sw / 2 - 0.04, 0.8); sleeve.lineTo(0.11, 0.8);
  sleeve.absarc(0, 0.8, 0.11, 0, Math.PI, true); sleeve.lineTo(-sw / 2 + 0.04, 0.8); sleeve.lineTo(-sw / 2, 0.76);
  const sleeveGeo = new T.ShapeGeometry(sleeve), sleeveEdge = new T.BufferGeometry().setFromPoints(sleeve.getPoints(12));
  const edgeMat = new T.LineBasicMaterial({ color: lin(0xb8bbc0), transparent: true, opacity: 0.7 });
  const pocketGeo = plate(roundRect(T, pw, ph, 0.04), 0.05, 0.018);
  for (const cx of [-0.7, 0.7]) for (const cy of [0.55, -0.78]) {
    const x = mid + cx;
    mesh(rear, pocketGeo, inside, x, cy, LINER);
    stitch(rear, rectPts(x, cy, pw - 0.08, ph - 0.08), LINER + 0.05);
    const s = mesh(rear, sleeveGeo, clear, x, cy - 0.13, LINER + 0.02); s.castShadow = false;
    const l = new T.LineLoop(sleeveEdge, edgeMat); l.position.copy(s.position); l.position.z += 0.002; rear.add(l);
  }

  // ---- card pages: the same drawing on both sides, mirrored on the back
  const tex = pageTexture(T);
  const pageMat = (map: Three, side: Three) => new T.MeshPhysicalMaterial({ map, side, envMapIntensity: 0.55, roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.25 });
  const SEG = 14;
  const frontMat = pageMat(tex, T.FrontSide), backMat = pageMat(mirroredPage(T, tex), T.BackSide);
  const pages = Array.from({ length: PAGES }, () => {
    const geo = new T.PlaneGeometry(PAGE.length, PAGE.height, SEG, 1);
    const g = new T.Group(); mesh(g, geo, frontMat); mesh(g, geo, backMat); book.add(g);
    return { g, geo };
  });
  const bendPage = (geo: Three, angle: number, bend: number) => {
    const pos = geo.attributes.position, ds = PAGE.length / SEG; let x = 0, z = 0;
    for (let i = 0; i <= SEG; i++) {
      for (const k of [i, i + SEG + 1]) { pos.setX(k, x); pos.setZ(k, z); }
      const a = angle + bend * ((i + 0.5) / SEG - 0.35); x += Math.cos(a) * ds; z += Math.sin(a) * ds;
    }
    pos.needsUpdate = true; geo.computeVertexNormals(); geo.computeBoundingSphere();
  };

  // ---- slider and pull, travelling along the zipper
  const track = along(freeEdge(0.05, 1), 0.02);
  const startAt = track.findIndex((p) => p.x > W - 0.06 && p.y < 1.3);
  const endAt = track.length - 1 - Math.round(0.42 / 0.02);
  const slider = new T.Group(); book.add(slider);
  mesh(slider, plate(roundRect(T, 0.17, 0.25, 0.05), 0.09, 0.025), matt, 0, 0, -0.02);
  mesh(slider, new T.BoxGeometry(0.06, 0.16, 0.05), matt, 0, 0, 0.09);
  const pull = new T.Group(); book.add(pull);
  const ring = mesh(pull, new T.TorusGeometry(0.075, 0.017, 10, 28), matt, 0, -0.07, 0.02); ring.scale.y = 1.35;
  const tag = plate(roundRect(T, 0.28, 0.56, 0.075), 0.085, 0.03); mesh(pull, tag, mats.pull, 0, -0.42, -0.02);

  /** open: 0 closed … 1 open. flip: 0 pages on the right … 1 pages on the left. */
  const pose = (open: number, flip: number) => {
    const zip = part(open, 0, 0.42), fold = part(open, 0.36, 0.92);
    const angle = mix(Math.PI / 2, TILT, fold);
    front.rotation.y = angle; rear.rotation.y = -angle;
    roll.scale.x = mix(1, 1.75, fold);

    pages.forEach(({ g, geo }, i) => {
      const fan = part(open, 0.42 + i * 0.02, 0.86 + i * 0.02);
      const n = PAGES - 1, order = n - i; // the lowest page of each pile sticks out furthest
      const f = part(flip, (i / n) * 0.4, 0.6 + (i / n) * 0.4);
      const right: Pt = [0.02 + i * 0.052, LINER + 0.07 + order * 0.021], left: Pt = [-0.02 - order * 0.052, LINER + 0.05 + i * 0.021];
      g.position.set(mix((i - n / 2) * 0.02, mix(right[0], left[0], f), fan), 0, mix(0.02, mix(right[1], left[1], f), fan));
      const moving = Math.sin(f * Math.PI) * fan + Math.sin(fan * Math.PI) * 0.4 * (f - 0.5) * 2;
      bendPage(geo, mix(Math.PI / 2, mix(TILT, Math.PI - TILT, f), fan), -0.9 * moving);
    });

    const at = track[Math.round(mix(startAt, endAt, zip))]!;
    // once open, the pull rests in front of the lower end of the spine
    const lift = part(open, 0.5, 0.9);
    slider.position.set(0, mix(at.y, -1.44, lift), mix(at.x, 0.45, lift));
    slider.rotation.x = mix(at.angle + Math.PI / 2, 0, lift) * -1;
    const out = Math.cos(slider.rotation.x);
    pull.position.set(0, slider.position.y - 0.02 - 0.08 * (1 - out), slider.position.z + 0.11 * out);
    pull.rotation.x = -0.06;
  };

  return { book, mats, pose, name };
}

/** The page seen from behind: same layout with the binding edge swapped, so logos stay readable. */
function mirroredPage(T: Three, tex: Three) {
  const src = tex.image as HTMLCanvasElement, k = src.width / PAGE.length;
  const { c, g } = canvas(src.width, src.height);
  g.drawImage(src, 0, 0);
  // Logos are mirrored by the geometry; flip each column of cards in place to undo it.
  const [cw] = PAGE.card;
  for (let col = 0; col < 3; col++) {
    const x = (PAGE.bind + 0.07 + col * (cw + PAGE.gap)) * k, w = cw * k;
    g.save(); g.translate(x * 2 + w, 0); g.scale(-1, 1); g.drawImage(src, x, 0, w, src.height, x, 0, w, src.height); g.restore();
  }
  return colourTexture(T, c);
}
