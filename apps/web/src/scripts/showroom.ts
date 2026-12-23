// ==========================================================================
// BINDEX — 3D product view (Three.js r149, UMD global window.THREE) + configurator
//
// A white studio with a procedural zip-around binder: leather covers with the
// embossed BX mark, zipper on three sides and a BX pull. Drag or use the arrow
// buttons to turn it. Frames are drawn only while something moves.
// ==========================================================================

import { MARK } from '../lib/brand';
import { COLORS, PULLS, DEFAULT_SELECTION, SHOWROOM, type LeatherColor, type PullColor } from './config';
import { isEn, t as tr } from './i18n';

// Three.js r149 is loaded at runtime as a UMD global (vendor/three.min.js). That build
// ships no type declarations, so the scene code below treats the library as untyped.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Three = any;
declare global {
  interface Window {
    THREE?: Three;
  }
}

/** Detail of the `bx:selection` event the configurator dispatches on every change. */
export interface Selection {
  color: LeatherColor;
  pull: PullColor;
}

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));

function hasWebGL() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch (_) { return false; }
}

function loadScript(src: string): Promise<void> {
  if (window.THREE) return Promise.resolve();
  return new Promise<void>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src; s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('Failed to load ' + src));
    document.head.appendChild(s);
  });
}

const nameOf = (item: LeatherColor | PullColor): string => (isEn ? item.nameEn : item.name);

// --------------------------------------------------------------------------
// Configurator (UI) — works with or without WebGL
// --------------------------------------------------------------------------
function createConfigurator(section: HTMLElement, onChange: (color: LeatherColor, pull: PullColor) => void) {
  const state = { ...DEFAULT_SELECTION };
  const colorWrap = section.querySelector<HTMLElement>('[data-swatches="colors"]')!;
  const pullWrap = section.querySelector<HTMLElement>('[data-swatches="pulls"]')!;
  const colorName = section.querySelector<HTMLElement>('[data-bind="colorName"]')!;
  const pullName = section.querySelector<HTMLElement>('[data-bind="pullName"]')!;
  const live = section.querySelector('[data-bind="liveStatus"]');

  const makeButton = (item: LeatherColor | PullColor, kind: 'color' | 'pull') => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'hm-swatch';
    b.dataset.id = item.id;
    b.setAttribute('aria-label', kind === 'pull' ? `${nameOf(item)} ${tr('çekecek', 'zipper pull')}` : nameOf(item));
    b.setAttribute('aria-pressed', 'false');
    const chip = document.createElement('span');
    chip.className = 'hm-dot';
    chip.style.setProperty('--chip', item.swatch);
    b.appendChild(chip);
    b.addEventListener('click', () => {
      state[kind] = item.id;
      render(true);
    });
    return b;
  };

  // Arrow keys move focus within a swatch group (Tab still moves between groups)
  const roving = (wrap: HTMLElement) => wrap.addEventListener('keydown', (e) => {
    const keys: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
    const step = keys[e.key];
    if (step === undefined) return;
    const btns = Array.from(wrap.querySelectorAll('button'));
    const i = btns.indexOf(document.activeElement as HTMLButtonElement);
    if (i < 0) return;
    e.preventDefault();
    btns[(i + step + btns.length) % btns.length]?.focus();
  });

  colorWrap.replaceChildren(...COLORS.map((c) => makeButton(c, 'color')));
  pullWrap.replaceChildren(...PULLS.map((p) => makeButton(p, 'pull')));
  roving(colorWrap); roving(pullWrap);

  function render(announce: boolean) {
    const c = COLORS.find((x) => x.id === state.color) ?? COLORS[0]!;
    const p = PULLS.find((x) => x.id === state.pull) ?? PULLS[0]!;
    colorWrap.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === c.id)));
    pullWrap.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === p.id)));
    colorName.textContent = nameOf(c);
    pullName.textContent = nameOf(p);
    if (announce && live) live.textContent = tr(`Seçim: ${c.name}, ${p.name} çekecek`, `Selected: ${c.nameEn}, ${p.nameEn} zipper pull`);
    onChange(c, p);
    section.dispatchEvent(new CustomEvent<Selection>('bx:selection', { detail: { color: c, pull: p }, bubbles: true }));
  }

  return { render };
}

// --------------------------------------------------------------------------
// Procedural textures (generated on a 2D canvas)
// --------------------------------------------------------------------------
function saffianoBump(T: Three) {
  const tc = document.createElement('canvas'); tc.width = tc.height = 512;
  const g = tc.getContext('2d')!;
  g.fillStyle = '#808080'; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 14000; i++) {
    const x = Math.random() * 512, y = Math.random() * 512, l = 3 + Math.random() * 7, d = Math.random() < 0.5 ? 1 : -1;
    const v = Math.floor(70 + Math.random() * 120);
    g.strokeStyle = 'rgb(' + v + ',' + v + ',' + v + ')'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + l, y + l * d); g.stroke();
  }
  const bump = new T.CanvasTexture(tc);
  bump.wrapS = bump.wrapT = T.RepeatWrapping; bump.repeat.set(1.6, 1.6);
  return bump;
}

/** Draws the BX mark. "emboss" adds a lit lower edge so it looks pressed into the leather. */
function markTexture(T: Three, kind: 'emboss' | 'print') {
  const pad = 40, scale = 0.4;
  const c = document.createElement('canvas');
  c.width = MARK.width * scale + pad * 2; c.height = MARK.height * scale + pad * 2;
  const g = c.getContext('2d')!;
  const path = new Path2D(MARK.d);
  const draw = (style: string, dx: number, dy: number) => {
    g.setTransform(scale, 0, 0, scale, pad + dx, pad + dy);
    g.fillStyle = style; g.fill(path, 'evenodd');
  };
  if (kind === 'emboss') {
    draw('rgba(255,255,255,0.38)', 3, 4);
    draw('rgba(0,0,0,1)', -2, -3);
    draw('rgba(12,12,13,1)', 0, 0);
  } else draw('#0A0A0A', 0, 0);
  const tex = new T.CanvasTexture(c);
  tex.encoding = T.sRGBEncoding; tex.anisotropy = 8;
  return tex;
}

function contactShadowTexture(T: Three) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d')!;
  const grd = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  grd.addColorStop(0, 'rgba(0,0,0,0.6)'); grd.addColorStop(0.45, 'rgba(0,0,0,0.22)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 256, 256);
  return new T.CanvasTexture(c);
}

// --------------------------------------------------------------------------
// Procedural product model, centred on the origin, 2.7 × 4.0 × 0.56 units.
// --------------------------------------------------------------------------
function rr(T: Three, w: number, h: number, r: number) {
  const s = new T.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

function buildBinder(T: Three, mats: Record<'leather' | 'band' | 'teeth' | 'pullMat', Three>) {
  const W = 2.7, H = 4.0, R = 0.28;
  const model = new T.Group();
  const slab = (w: number, h: number, r: number, depth: number, bev: number) => {
    const geo = new T.ExtrudeGeometry(rr(T, w - bev * 2, h - bev * 2, Math.max(r - bev, 0.02)), { depth, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 6, curveSegments: 28 });
    geo.center(); return geo;
  };
  const add = (geo: Three, mat: Three, x = 0, y = 0, z = 0) => {
    const m = new T.Mesh(geo, mat); m.position.set(x, y, z); model.add(m); return m;
  };

  // covers, zipper tape between them, closed spine on the left
  const cover = slab(W, H, R, 0.05, 0.055);
  add(cover, mats.leather, 0, 0, 0.2);
  add(cover, mats.leather, 0, 0, -0.2);
  const tape = new T.ExtrudeGeometry(rr(T, W - 0.09, H - 0.09, R - 0.04), { depth: 0.32, bevelEnabled: false, curveSegments: 28 });
  tape.center(); add(tape, mats.band);
  add(slab(0.5, H - 0.06, 0.24, 0.3, 0.03), mats.leather, -W / 2 + 0.26);

  // zipper teeth: top, right and bottom edge
  const ring = rr(T, W - 0.07, H - 0.07, R - 0.03).getSpacedPoints(420).filter((p: Three) => p.x > -W / 2 + 0.5);
  const start = ring.findIndex((p: Three, i: number) => i > 0 && p.distanceTo(ring[i - 1]) > 0.5);
  const pts = (start > 0 ? [...ring.slice(start), ...ring.slice(0, start)] : ring).map((p: Three) => new T.Vector3(p.x, p.y, 0));
  add(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 420, 0.032, 8, false), mats.teeth);

  // stitching on both covers
  for (const z of [0.284, -0.284]) {
    const sp = rr(T, W - 0.17, H - 0.17, R - 0.06).getSpacedPoints(360).map((p: Three) => new T.Vector3(p.x, p.y, z));
    const line = new T.LineLoop(new T.BufferGeometry().setFromPoints(sp), new T.LineDashedMaterial({ color: 0xffffff, dashSize: 0.045, gapSize: 0.035, transparent: true, opacity: 0.4 }));
    line.computeLineDistances(); model.add(line);
  }

  // embossed BX mark on the front cover
  const ratio = (MARK.height * 0.4 + 80) / (MARK.width * 0.4 + 80);
  add(new T.PlaneGeometry(1.35, 1.35 * ratio), new T.MeshBasicMaterial({ map: markTexture(T, 'emboss'), transparent: true, opacity: 0.5, depthWrite: false }), 0, 0, 0.2845);

  // slider and BX pull, bottom right
  const slider = add(slab(0.16, 0.24, 0.05, 0.08, 0.02), mats.teeth, W / 2, -H / 2 + 0.72, 0);
  slider.rotation.y = Math.PI / 2;
  const pull = new T.Group();
  pull.add(new T.Mesh(slab(0.3, 0.72, 0.1, 0.05, 0.025), mats.pullMat));
  const label = new T.MeshBasicMaterial({ map: markTexture(T, 'print'), transparent: true, depthWrite: false });
  for (const side of [1, -1]) {
    const m = new T.Mesh(new T.PlaneGeometry(0.52, 0.52 * ratio), label);
    m.position.z = side * 0.0515; m.rotation.set(0, side < 0 ? Math.PI : 0, Math.PI / 2); pull.add(m);
  }
  pull.position.set(W / 2 + 0.1, -H / 2 + 0.3, 0); pull.rotation.set(0, 1.05, 0.05);
  model.add(pull);
  return model;
}

// --------------------------------------------------------------------------
// Scene
// --------------------------------------------------------------------------
async function createScene(canvas: HTMLCanvasElement) {
  const T: Three = window.THREE;
  const lin = (hex: number) => new T.Color(hex).convertSRGBToLinear();

  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.outputEncoding = T.sRGBEncoding;
  renderer.toneMapping = T.NoToneMapping; // keeps the swatch colours saturated
  renderer.setClearColor(0xffffff, 0);

  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(26, 1, 0.1, 60);

  // --- studio environment (soft boxes) for realistic reflections
  const pm = new T.PMREMGenerator(renderer);
  const env = new T.Scene();
  env.add(new T.Mesh(new T.BoxGeometry(30, 30, 30), new T.MeshBasicMaterial({ color: new T.Color(0.55, 0.55, 0.56), side: T.BackSide })));
  const soft = (w: number, h: number, level: number, x: number, y: number, z: number, rx: number, ry: number) => {
    const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(level, level, level), side: T.DoubleSide }));
    m.position.set(x, y, z); m.rotation.set(rx, ry, 0); env.add(m);
  };
  soft(12, 6, 6, 0, 9, 3, Math.PI / 2, 0);
  soft(5, 9, 4, -10, 2, 4, 0, Math.PI / 2);
  soft(5, 9, 3.4, 10, 1, 2, 0, -Math.PI / 2);
  scene.environment = pm.fromScene(env, 0.04).texture;
  pm.dispose();
  env.traverse((o: Three) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });

  const key = new T.DirectionalLight(0xffffff, 0.75); key.position.set(-4, 6, 8); scene.add(key);
  const side = new T.DirectionalLight(0xffffff, 0.4); side.position.set(8, 2, 5); scene.add(side);
  scene.add(new T.HemisphereLight(0xffffff, 0xd8d4d4, 0.25));

  await nextFrame(); // split heavy texture generation across frames
  const mats = {
    leather: new T.MeshPhysicalMaterial({ envMapIntensity: 0.45, color: lin(0x1e1e20), roughness: 0.62, metalness: 0, bumpMap: saffianoBump(T), bumpScale: 0.012, clearcoat: 0.2, clearcoatRoughness: 0.5 }),
    band: new T.MeshStandardMaterial({ envMapIntensity: 0.5, color: lin(0x111112), roughness: 0.92, metalness: 0 }),
    teeth: new T.MeshStandardMaterial({ envMapIntensity: 1, color: lin(0x3a3a3d), roughness: 0.32, metalness: 0.85 }),
    pullMat: new T.MeshStandardMaterial({ envMapIntensity: 0.4, color: lin(0xf7d11e), roughness: 0.42, metalness: 0 }),
  };

  const spin = new T.Group();
  spin.add(buildBinder(T, mats));
  scene.add(spin);

  const shadow = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: contactShadowTexture(T), transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = -2.16; scene.add(shadow);

  // ---- state: the case makes one full turn when it first appears
  const REST_YAW = -0.46;
  const t = {
    raf: 0, running: false, visible: false,
    yaw: reducedMotion() ? REST_YAW : REST_YAW - Math.PI * 2, pitch: 0.1,
    dragYaw: 0, dragPitch: 0, vel: 0, dragging: false,
    target: { leather: lin(0x1e1e20), band: lin(0x111112), pull: lin(0xf7d11e) },
  };
  const cleanup: Array<() => void> = [];
  const draw = () => {
    spin.rotation.set(t.pitch, t.yaw, 0);
    shadow.scale.set(0.9 + 2.9 * Math.abs(Math.cos(t.yaw)) + 0.6 * Math.abs(Math.sin(t.yaw)), 1.5, 1);
    renderer.render(scene, camera);
  };

  // ---- sizing: the whole case stays in frame at any angle
  const resize = () => {
    const r = canvas.parentElement!.getBoundingClientRect();
    const w = Math.max(1, r.width), h = Math.max(1, r.height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, SHOWROOM.maxPixelRatio));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const fit = 2 * Math.tan((camera.fov * Math.PI) / 360);
    const d = Math.max(4.9 / fit, 3.9 / (fit * camera.aspect));
    camera.position.set(0, 0.5, d);
    camera.lookAt(0, -0.08, 0);
    camera.updateProjectionMatrix();
    draw();
  };
  resize();
  const ro = new ResizeObserver(resize); ro.observe(canvas.parentElement!);
  cleanup.push(() => ro.disconnect());

  // ---- drag to rotate (touch: horizontal only — vertical swipes keep scrolling the page)
  let lastX = 0, lastY = 0, pointerType = 'mouse';
  const down = (e: PointerEvent) => {
    if (e.button !== undefined && e.button !== 0) return;
    t.dragging = true; pointerType = e.pointerType; lastX = e.clientX; lastY = e.clientY; t.vel = 0;
    try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
  };
  const move = (e: PointerEvent) => {
    if (!t.dragging) return;
    const dx = e.clientX - lastX, dy = e.clientY - lastY; lastX = e.clientX; lastY = e.clientY;
    t.dragYaw += dx * 0.009; t.vel = dx * 0.009;
    if (pointerType !== 'touch') t.dragPitch = Math.max(-0.35, Math.min(0.45, t.dragPitch + dy * 0.004));
    start();
  };
  const up = () => { t.dragging = false; };
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('lostpointercapture', up);
  cleanup.push(() => {
    canvas.removeEventListener('pointerdown', down); canvas.removeEventListener('pointermove', move);
    canvas.removeEventListener('pointerup', up); canvas.removeEventListener('pointercancel', up);
    canvas.removeEventListener('lostpointercapture', up);
  });

  // ---- render loop: stops as soon as everything has settled
  const frame = () => {
    if (!t.dragging) { t.dragYaw += t.vel; t.vel *= 0.94; t.dragPitch *= 0.94; }
    const ease = reducedMotion() ? 1 : 0.07;
    const dYaw = REST_YAW + t.dragYaw - t.yaw, dPitch = 0.1 + t.dragPitch - t.pitch;
    t.yaw += dYaw * ease;
    t.pitch += dPitch * ease;
    let shift = 0;
    for (const [mat, to] of [[mats.leather, t.target.leather], [mats.band, t.target.band], [mats.pullMat, t.target.pull]]) {
      shift += Math.abs(mat.color.r - to.r) + Math.abs(mat.color.g - to.g) + Math.abs(mat.color.b - to.b);
      mat.color.lerp(to, 0.14);
    }
    draw();
    if (!t.dragging && Math.abs(dYaw) + Math.abs(dPitch) + Math.abs(t.vel) < 0.0008 && shift < 0.002) { stop(); return; }
    t.raf = requestAnimationFrame(frame);
  };
  function start() {
    if (t.running || !t.visible || document.hidden) return;
    t.running = true; t.raf = requestAnimationFrame(frame);
  }
  function stop() {
    t.running = false; cancelAnimationFrame(t.raf);
  }

  const io = new IntersectionObserver((es) => {
    t.visible = es[0]?.isIntersecting ?? false;
    if (t.visible) start();
    else stop();
  }, { threshold: 0.25 });
  io.observe(canvas);
  cleanup.push(() => io.disconnect());
  const onVis = () => {
    if (document.hidden) stop();
    else start();
  };
  document.addEventListener('visibilitychange', onVis);
  cleanup.push(() => document.removeEventListener('visibilitychange', onVis));

  return {
    setColors(color: LeatherColor, pull: PullColor, immediate: boolean) {
      t.target = { leather: lin(color.leather), band: lin(color.band), pull: lin(pull.hex) };
      if (immediate) {
        mats.leather.color.copy(t.target.leather);
        mats.band.color.copy(t.target.band);
        mats.pullMat.color.copy(t.target.pull);
        draw();
      }
      start();
    },
    turn(dir: number) { t.dragYaw += (dir * Math.PI) / 3; start(); },
    destroy() { stop(); cleanup.forEach((f) => f()); renderer.dispose(); },
  };
}

// --------------------------------------------------------------------------
// Public entry
// --------------------------------------------------------------------------
export function initShowroom(section: HTMLElement | null): void {
  if (!section) return;
  const stage = section.querySelector<HTMLElement>('.bx3-stage')!;
  const canvas = section.querySelector<HTMLCanvasElement>('.bx3-canvas')!;
  const fallback = section.querySelector<HTMLElement>('.bx3-fallback')!;
  let scene: Awaited<ReturnType<typeof createScene>> | null = null;
  let current: Selection | null = null;

  const showFallback = () => {
    scene?.destroy(); scene = null;
    stage.classList.add('bx3--fallback');
    fallback.hidden = false;
  };

  createConfigurator(section, (color, pull) => {
    current = { color, pull };
    canvas.setAttribute('aria-label', tr(`3D BINDEX: ${color.name}, ${pull.name} çekecek`, `3D BINDEX: ${color.nameEn}, ${pull.nameEn} zipper pull`));
    fallback.style.setProperty('--fx-pos', color.photoX + '%');
    scene?.setColors(color, pull, false);
  }).render(false);

  section.querySelectorAll<HTMLButtonElement>('[data-turn]').forEach((b) => b.addEventListener('click', () => scene?.turn(Number(b.dataset.turn))));

  if (!hasWebGL()) { showFallback(); return; }

  // Load Three.js (~600 KB) only when the visitor approaches the section.
  const io = new IntersectionObserver(async (es) => {
    if (!es.some((e) => e.isIntersecting)) return;
    io.disconnect();
    try {
      await loadScript(SHOWROOM.threeSrc);
      scene = await createScene(canvas);
      if (current) scene.setColors(current.color, current.pull, true);
      // GPU reset: the canvas stays blank, so show the photo instead
      canvas.addEventListener('webglcontextlost', showFallback, { once: true });
    } catch (e) {
      console.warn('BINDEX 3D init failed, showing photo fallback', e);
      showFallback();
    }
  }, { rootMargin: '50% 0px' });
  io.observe(section);
}
