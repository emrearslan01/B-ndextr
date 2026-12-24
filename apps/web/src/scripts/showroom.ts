// ==========================================================================
// BINDEX — 3D product view (Three.js r149, UMD global window.THREE) + configurator
//
// A white studio around the binder from binder.ts. Drag or use the arrow buttons
// to turn it; "look inside" unzips and opens it. Frames are drawn only while
// something moves.
// ==========================================================================

import { SIZE, createBinder } from './binder';
import { SHOWROOM, type PullColor } from './config';
import { createConfigurator } from './configurator';
import { t as tr } from './i18n';
import type { Opening } from './opening';
import { warmUpShaders } from './shader-warmup';

// Three.js r149 is loaded at runtime as a UMD global (vendor/three.min.js). That build
// ships no type declarations, so the scene code below treats the library as untyped.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Three = any;
declare global {
  interface Window {
    THREE?: Three;
  }
}


const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));

function hasWebGL() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch (_) { return false; }
}

/** No graphics card behind WebGL: the processor draws every pixel, so keep the picture small. */
function drawsInSoftware(gl: WebGLRenderingContext) {
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  return /swiftshader|llvmpipe|software|basic render/i.test(String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)));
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


function contactShadowTexture(T: Three) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d')!;
  const grd = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  grd.addColorStop(0, 'rgba(0,0,0,0.6)'); grd.addColorStop(0.45, 'rgba(0,0,0,0.22)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 256, 256);
  return new T.CanvasTexture(c);
}

// --------------------------------------------------------------------------
// Scene
// --------------------------------------------------------------------------
async function createScene(canvas: HTMLCanvasElement) {
  const T: Three = window.THREE;
  const lin = (hex: number) => new T.Color(hex).convertSRGBToLinear();

  const setUp = (r: Three) => {
    r.outputEncoding = T.sRGBEncoding;
    r.toneMapping = T.NoToneMapping; // keeps the swatch colours saturated
    r.setClearColor(0xffffff, 0);
    r.shadowMap.enabled = true;
    r.shadowMap.type = T.PCFSoftShadowMap;
  };

  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(26, 1, 0.1, 60);

  // --- studio environment (soft boxes) for realistic reflections
  const env = new T.Scene();
  env.add(new T.Mesh(new T.BoxGeometry(30, 30, 30), new T.MeshBasicMaterial({ color: new T.Color(0.55, 0.55, 0.56), side: T.BackSide })));
  const soft = (w: number, h: number, level: number, x: number, y: number, z: number, rx: number, ry: number) => {
    const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(level, level, level), side: T.DoubleSide }));
    m.position.set(x, y, z); m.rotation.set(rx, ry, 0); env.add(m);
  };
  soft(12, 6, 6, 0, 9, 3, Math.PI / 2, 0);
  soft(5, 9, 4, -10, 2, 4, 0, Math.PI / 2);
  soft(5, 9, 3.4, 10, 1, 2, 0, -Math.PI / 2);
  const lightUp = (r: Three) => {
    const pm = new T.PMREMGenerator(r);
    scene.environment = pm.fromScene(env, 0.04).texture;
    pm.dispose();
  };

  const key = new T.DirectionalLight(0xffffff, 0.75); key.position.set(-4, 6, 8); scene.add(key);
  key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 5; key.shadow.normalBias = 0.02;
  Object.assign(key.shadow.camera, { left: -4.6, right: 4.6, top: 4.2, bottom: -4.2, near: 1, far: 20 });
  const side = new T.DirectionalLight(0xffffff, 0.4); side.position.set(8, 2, 5); scene.add(side);
  scene.add(new T.HemisphereLight(0xffffff, 0xd8d4d4, 0.25));

  await nextFrame(); // split heavy texture generation across frames
  const { book, mats, pose, name } = await createBinder(T);
  const spin = new T.Group();
  spin.add(book);
  scene.add(spin);

  const shadow = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: contactShadowTexture(T), transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = -2.16; scene.add(shadow);

  // also what the camera does not see yet, such as the inside: opening the binder must not wait
  const parts: Three[] = [];
  scene.traverse((o: Three) => { if (o.material) { parts.push(o); o.frustumCulled = false; } });
  // the graphics card prepares the materials while the page stays free; then the real thing
  await warmUpShaders(T, (r) => { setUp(r); lightUp(r); r.render(scene, camera); });
  await nextFrame();
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.debug.checkShaderErrors = false; // the check waits for the graphics card
  setUp(renderer);
  lightUp(renderer);
  env.traverse((o: Three) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
  // the first picture is the slow one: draw it unseen, one more material per frame
  canvas.style.visibility = 'hidden';
  parts.forEach((o) => o.layers.disable(0));
  for (const material of new Set(parts.map((o) => o.material))) {
    await nextFrame();
    parts.forEach((o) => { if (o.material === material) o.layers.enable(0); });
    renderer.render(scene, camera);
  }
  await nextFrame();
  parts.forEach((o) => { o.frustumCulled = true; });
  canvas.style.visibility = '';

  // ---- state: the case makes one full turn when it first appears
  const REST_YAW = -0.5, OPEN_YAW = 0;
  const OPENING = 2.9, CLOSING = 2.1, FLIPPING = 1.7; // seconds
  const t = {
    raf: 0, running: false, visible: false,
    yaw: reducedMotion() ? REST_YAW : REST_YAW - Math.PI * 2, pitch: 0.1,
    dragYaw: 0, dragPitch: 0, vel: 0, dragging: false,
    open: 0, openTo: 0, flip: 1, flipTo: 1, last: 0,
    pull: lin(0xf7d11e),
  };
  const cleanup: Array<() => void> = [];
  const ease01 = (v: number) => v * v * (3 - 2 * v);
  /** The part of the opening in which the covers move (the zipper comes first). */
  const unfolded = () => ease01(Math.max(0, Math.min(1, (t.open - 0.32) / 0.6)));
  let posed = '';
  const draw = () => {
    const k = unfolded(), key = t.open + '/' + t.flip;
    if (key !== posed) { pose(t.open, t.flip); posed = key; }
    // closed, the front cover faces the visitor; open, the inside does
    book.rotation.y = (1 - k) * (Math.PI / 2);
    const depth = (1 - k) * (SIZE.width / 2 - 0.08) + k * 0.2;
    book.position.set(-Math.sin(book.rotation.y) * depth, 0, -Math.cos(book.rotation.y) * depth);
    // an open wing pointing at the visitor: look at it straight on and from further away
    const wing = k * Math.abs(Math.sin(t.yaw));
    spin.rotation.set(t.pitch * (1 - 0.7 * wing), t.yaw, 0);
    const wide = 3.6 + k * 4, deep = 0.8;
    shadow.scale.set(0.5 + wide * Math.abs(Math.cos(t.yaw)) + deep * Math.abs(Math.sin(t.yaw)), 1.6 + 0.5 * wide * Math.abs(Math.sin(t.yaw)), 1);
    // the camera steps back just enough for the open book
    const fit = 2 * Math.tan((camera.fov * Math.PI) / 360);
    const need = (h: number, w: number) => Math.max(h / fit, w / (fit * camera.aspect));
    const d = (need(5.4, 4.6) * (1 - k) + need(7.4, 8.3) * k) * (1 + 0.3 * Math.sin(k * Math.PI) + 0.22 * Math.sin(t.flip * Math.PI))
      + 3 * wing; // extra room while a cover, a page or a turned wing comes closer
    camera.position.set(0, (d * 0.045 + k * 0.35) * (1 - 0.7 * wing), d);
    camera.lookAt(0, -0.08, 0);
    renderer.render(scene, camera);
  };

  // ---- sizing
  let ratio = drawsInSoftware(renderer.getContext()) ? 1 : SHOWROOM.pixelRatio, slowFrames = 0;
  const resize = () => {
    const w = Math.max(1, canvas.clientWidth), h = Math.max(1, canvas.clientHeight);
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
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
  const approach = (from: number, to: number, step: number) => (reducedMotion() || Math.abs(to - from) <= step ? to : from + Math.sign(to - from) * step);
  const frame = (now: number) => {
    // a device that cannot keep up gets the plain resolution
    if (t.last && ratio > 1) {
      slowFrames = now - t.last > 45 ? slowFrames + 1 : Math.max(0, slowFrames - 1);
      if (slowFrames > 12) { ratio = 1; resize(); }
    }
    const dt = Math.min(0.05, (now - (t.last || now)) / 1000); t.last = now;
    t.open = approach(t.open, t.openTo, dt / (t.openTo ? OPENING : CLOSING));
    t.flip = approach(t.flip, t.flipTo, dt / FLIPPING);
    const moving = t.open !== t.openTo || t.flip !== t.flipTo;
    if (!t.dragging) { t.dragYaw += t.vel; t.vel *= 0.94; t.dragPitch *= 0.94; }
    const ease = reducedMotion() ? 1 : 0.07;
    const dYaw = (t.openTo ? OPEN_YAW : REST_YAW) + t.dragYaw - t.yaw, dPitch = 0.1 + t.dragPitch - t.pitch;
    t.yaw += dYaw * ease;
    t.pitch += dPitch * ease;
    const c = mats.pull.color, shift = Math.abs(c.r - t.pull.r) + Math.abs(c.g - t.pull.g) + Math.abs(c.b - t.pull.b);
    c.lerp(t.pull, 0.14);
    const writing = name.step(reducedMotion() ? 1 : dt);
    draw();
    if (!moving && !writing && !t.dragging && Math.abs(dYaw) + Math.abs(dPitch) + Math.abs(t.vel) < 0.0008 && shift < 0.002) { stop(); return; }
    t.raf = requestAnimationFrame(frame);
  };
  function start() {
    if (t.running || !t.visible || document.hidden) return;
    t.running = true; t.last = 0; t.raf = requestAnimationFrame(frame);
  }
  function stop() {
    t.running = false; cancelAnimationFrame(t.raf);
  }

  const io = new IntersectionObserver((es) => {
    t.visible = es[es.length - 1]?.isIntersecting ?? false; // several changes can arrive at once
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
    setPull(pull: PullColor, immediate: boolean) {
      t.pull = lin(pull.hex);
      if (immediate) { mats.pull.color.copy(t.pull); draw(); }
      start();
    },
    /** Writes the name on the front cover; `show` turns that side to the visitor. */
    setName(value: string, show: boolean) {
      name.set(value);
      if (show) { t.vel = 0; t.dragYaw = Math.round(t.dragYaw / (2 * Math.PI)) * 2 * Math.PI + 0.28; }
      start();
    },
    setOpen(open: boolean) {
      t.openTo = open ? 1 : 0; t.vel = 0; t.dragPitch = 0;
      t.dragYaw = Math.round(t.dragYaw / (2 * Math.PI)) * 2 * Math.PI; // face the visitor again
      if (!open) t.flipTo = 1;
      start();
    },
    flipPages() { t.flipTo = t.flipTo ? 0 : 1; start(); },
    turn(dir: number) { t.dragYaw += (dir * Math.PI) / 3; start(); },
    destroy() { stop(); cleanup.forEach((f) => f()); renderer.dispose(); },
  };
}

// --------------------------------------------------------------------------
// Public entry
// --------------------------------------------------------------------------
export function initShowroom(section: HTMLElement | null, opening: Opening): void {
  if (!section) return;
  const stage = section.querySelector<HTMLElement>('.bx3-stage')!;
  const canvas = section.querySelector<HTMLCanvasElement>('.bx3-canvas')!;
  const fallback = section.querySelector<HTMLElement>('.bx3-fallback')!;
  let scene: Awaited<ReturnType<typeof createScene>> | null = null;
  let current: PullColor | null = null, written = '';

  const showFallback = () => {
    scene?.destroy(); scene = null;
    stage.classList.add('bx3--fallback'); section.classList.remove('is-open');
    fallback.hidden = false;
  };

  createConfigurator(section, (pull) => {
    current = pull;
    canvas.setAttribute('aria-label', tr(`3D BINDEX, ${pull.name} çekecek`, `3D BINDEX, ${pull.nameEn} zipper pull`));
    scene?.setPull(pull, false);
  }, (name) => {
    written = name;
    if (section.classList.contains('is-open')) section.querySelector<HTMLButtonElement>('[data-open]')!.click(); // the name is on the outside
    scene?.setName(name, true);
  }).render(false);

  section.querySelectorAll<HTMLButtonElement>('[data-turn]').forEach((b) => b.addEventListener('click', () => scene?.turn(Number(b.dataset.turn))));

  // Look inside / close, and turn the card pages while it is open
  const openBtn = section.querySelector<HTMLButtonElement>('[data-open]')!;
  const flipBtn = section.querySelector<HTMLButtonElement>('[data-flip]')!;
  openBtn.addEventListener('click', () => {
    if (!scene) return;
    const open = section.classList.toggle('is-open');
    openBtn.querySelector('span')!.textContent = open ? tr('Kapat', 'Close') : tr('İçini aç', 'Look inside');
    flipBtn.hidden = !open;
    scene.setOpen(open);
  });
  flipBtn.addEventListener('click', () => scene?.flipPages());

  // Load Three.js (~600 KB) only when the visitor approaches the section.
  const io = new IntersectionObserver(async (es) => {
    if (!es.some((e) => e.isIntersecting)) return;
    io.disconnect();
    try {
      await loadScript(SHOWROOM.threeSrc);
      await opening.hold(); // from here on the page is busy for a moment
      if (!hasWebGL()) { showFallback(); return; }
      scene = await createScene(canvas);
      if (current) scene.setPull(current, true);
      if (written) scene.setName(written, false);
      openBtn.disabled = false;
      // GPU reset: the canvas stays blank, so show the photo instead
      canvas.addEventListener('webglcontextlost', showFallback, { once: true });
    } catch (e) {
      console.warn('BINDEX 3D init failed, showing photo fallback', e);
      showFallback();
    } finally {
      opening.go();
    }
  }, { rootMargin: '50% 0px' });
  io.observe(section);
}
