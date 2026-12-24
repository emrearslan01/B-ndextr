// ==========================================================================
// BINDEX — the zipper that picks the pull colour
// A black zipper drawn on a canvas; the slider runs above the chosen
// colour, the tape opens behind it and the pull changes colour on the way.
// The art is drawn upright and turned on its side: "length" runs left to right.
// Sizes are in units; CSS sets how large a unit is (--z on .zip).
// ==========================================================================

import { MARK, markOnPull } from '../lib/brand';

const ZIP = { width: 140, length: 350, first: 58, step: 58 };
const C = ZIP.width / 2;
const TAPE = 38; // width of one side of the tape
const PITCH = 5.6; // distance between two teeth on one side
const PAD = 6; // room for the teeth that reach over the centre line
const TOP = 6, BOTTOM = ZIP.length - 6;

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const rgbOf = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** One side of the zipper, closed: woven tape with a pinked end, cord and teeth. x = PAD is the centre line. */
function drawSide(scale: number, side: 1 | -1): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.ceil((TAPE + PAD) * scale); c.height = Math.ceil(ZIP.length * scale);
  const g = c.getContext('2d')!;
  g.scale(scale, scale);
  if (side < 0) { g.translate(TAPE + PAD, 0); g.scale(-1, 1); }
  g.translate(PAD, 0);

  g.save();
  g.beginPath(); g.moveTo(1, TOP);
  const n = 4, w = (TAPE - 1) / n;
  for (let i = 0; i < n; i++) { g.lineTo(1 + (i + 0.5) * w, TOP + 7); g.lineTo(1 + (i + 1) * w, TOP); }
  g.lineTo(TAPE, BOTTOM);
  for (let i = n; i > 0; i--) { g.lineTo(1 + (i - 0.5) * w, BOTTOM - 7); g.lineTo(1 + (i - 1) * w, BOTTOM); }
  g.closePath(); g.clip();
  const base = g.createLinearGradient(0, 0, TAPE, 0);
  base.addColorStop(0, '#0d0e0f'); base.addColorStop(0.3, '#1a1b1d'); base.addColorStop(0.75, '#17181a'); base.addColorStop(1, '#101112');
  g.fillStyle = base; g.fillRect(0, 0, TAPE, ZIP.length);
  // herringbone weave: ribs whose threads lean the other way each time
  const rib = 4.2;
  g.lineCap = 'round'; g.lineWidth = 0.62;
  for (let k = 0, x = 10; x < TAPE; k++, x += rib) {
    const lean = k % 2 ? 1.5 : -1.5;
    for (let y = -2; y < ZIP.length + 2; y += 1.7) {
      g.strokeStyle = `rgba(255,255,255,${(0.075 + 0.05 * Math.abs(Math.sin(y * 12.9 + k * 78.2))).toFixed(3)})`;
      g.beginPath(); g.moveTo(x + 0.5, y); g.lineTo(x + rib - 0.5, y + lean); g.stroke();
    }
    g.fillStyle = 'rgba(0,0,0,.34)'; g.fillRect(x - 0.3, 0, 0.6, ZIP.length);
  }
  // selvedge on the outer side, rounded cord under the teeth
  g.fillStyle = 'rgba(255,255,255,.05)'; g.fillRect(TAPE - 1.4, 0, 0.7, ZIP.length);
  const cord = g.createLinearGradient(1, 0, 9.5, 0);
  cord.addColorStop(0, '#08090a'); cord.addColorStop(0.5, '#26282b'); cord.addColorStop(1, '#0a0b0c');
  g.fillStyle = cord; g.fillRect(1, 0, 8.5, ZIP.length);
  g.restore();

  // matt black teeth, the two sides half a step apart
  const from = TOP + 14, to = BOTTOM - 20;
  for (let y = from + (side > 0 ? 0 : PITCH / 2); y < to; y += PITCH) {
    g.fillStyle = 'rgba(0,0,0,.6)'; g.beginPath(); g.roundRect(-1.8, y + 0.7, 13, 3, 1); g.fill();
    const t = g.createLinearGradient(0, y, 0, y + 2.9);
    t.addColorStop(0, '#6a6d72'); t.addColorStop(0.28, '#3d4044'); t.addColorStop(1, '#17181a');
    g.fillStyle = t;
    g.beginPath(); g.roundRect(-0.5, y, 11.3, 2.9, 0.9); g.fill();
    g.beginPath(); g.roundRect(-2.7, y - 0.35, 5, 3.5, 1.4); g.fill();
  }
  // top stop
  const stop = g.createLinearGradient(0, from - 8, 0, from - 2);
  stop.addColorStop(0, '#5b5e63'); stop.addColorStop(1, '#1b1c1e');
  g.fillStyle = stop; g.beginPath(); g.roundRect(0, from - 8, 11.5, 5.6, 1.4); g.fill();
  return c;
}

/** Slider, hanger and pull; the pull swings around the hanger. */
const SLIDER = `<svg viewBox="0 0 64 130" aria-hidden="true">
  <defs>
    <linearGradient id="zb" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#55585d"/><stop offset=".35" stop-color="#2b2d30"/><stop offset="1" stop-color="#111213"/></linearGradient>
    <linearGradient id="zh" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#1a1b1d"/><stop offset=".35" stop-color="#606369"/><stop offset=".7" stop-color="#2a2c2f"/><stop offset="1" stop-color="#0e0f10"/></linearGradient>
    <linearGradient id="zs" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".34"/><stop offset=".4" stop-color="#fff" stop-opacity=".04"/><stop offset="1" stop-color="#000" stop-opacity=".22"/></linearGradient>
    <filter id="zd" x="-60%" y="-30%" width="220%" height="180%"><feDropShadow dx="0" dy="3.5" stdDeviation="3" flood-color="#000" flood-opacity=".5"/></filter>
  </defs>
  <g filter="url(#zd)" transform="rotate(-90 32 21)">
    <path d="M32 1 C36 1 38 3 41 4 L47 5.5 C50 6.4 50.6 9 49.8 12 L46 25 L45.4 37 C45.3 39.5 44 41 41.5 41 H22.5 C20 41 18.7 39.5 18.6 37 L18 25 L14.2 12 C13.4 9 14 6.4 17 5.5 L23 4 C26 3 28 1 32 1Z" fill="url(#zb)"/>
    <path d="M15 11.4 C14.4 9 15 7.1 17.4 6.4 L23.3 5 C26.4 4 28.4 2 32 2 C35.6 2 37.6 4 40.7 5 L46.6 6.4 C49 7.1 49.6 9 49 11.4" fill="none" stroke="#8b8e93" stroke-opacity=".35" stroke-width=".8"/>
  </g>
  <g data-swing filter="url(#zd)">
    <path d="M25.4 26 V47 M38.6 26 V47 M25.4 26 C25.4 16 38.6 16 38.6 26" fill="none" stroke="#0d0e0f" stroke-width="4.2" stroke-linecap="round"/>
    <path d="M25 26 V47 M38.2 26 V47 M25 26 C25 16 38.2 16 38.2 26" fill="none" stroke="#4a4d52" stroke-width="1.3" stroke-linecap="round"/>
    <rect data-tag x="17.5" y="44" width="29" height="63" rx="14.5" fill="#FFDB00"/>
    <rect x="17.5" y="44" width="29" height="63" rx="14.5" fill="url(#zs)"/>
    <rect x="20.6" y="47.2" width="22.8" height="56.6" rx="11.4" fill="none" stroke="#fff" stroke-opacity=".24" stroke-width="1"/>
    <path transform="${markOnPull(32, 75.5, 35)}" fill="#141415" fill-rule="evenodd" d="${MARK.d}"/>
  </g>
  <path transform="rotate(-90 32 21)" d="M27.4 13 C27.4 9.6 36.6 9.6 36.6 13 V32.5 C36.6 36 27.4 36 27.4 32.5Z" fill="url(#zh)" stroke="#0b0c0d" stroke-width=".7"/>
</svg>`;

/**
 * Draws the zipper into `host`. `colours` are the stops from top to bottom;
 * `onPick` runs when the slider is dragged to another stop.
 */
export function createZipper(host: HTMLElement, colours: readonly string[], onPick: (index: number) => void) {
  const canvas = document.createElement('canvas');
  const slider = document.createElement('div');
  slider.className = 'zip__slider';
  slider.innerHTML = SLIDER;
  host.replaceChildren(canvas, slider);
  const g = canvas.getContext('2d')!;
  const swing = slider.querySelector<SVGGElement>('[data-swing]')!, tag = slider.querySelector<SVGRectElement>('[data-tag]')!;
  const stops = colours.map(rgbOf), last = colours.length - 1;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let unit = 1, scale = 0, sides: [HTMLCanvasElement, HTMLCanvasElement];
  let at = 0, speed = 0, target = 0, angle = 0, spin = 0, frame = 0, before = 0, held = false;

  function fit() {
    unit = host.clientWidth / ZIP.length || 1;
    const next = unit * Math.max(2, Math.min(3, devicePixelRatio || 1));
    if (Math.abs(next - scale) > 0.01) {
      scale = next;
      canvas.width = Math.round(ZIP.length * scale); canvas.height = Math.round(ZIP.width * scale);
      sides = [drawSide(scale, -1), drawSide(scale, 1)];
    }
    paint();
  }

  function paint() {
    const y0 = ZIP.first + at * ZIP.step; // centre of the slider body, along the zipper
    g.setTransform(0, 1, 1, 0, 0, 0); g.clearRect(0, 0, canvas.height, canvas.width);
    const rowH = 2, [left, right] = sides;
    for (let py = 0; py < canvas.width; py += rowH) {
      const above = y0 - 7 - py / scale, open = above > 0 ? 28 * (1 - Math.exp(-above / 95)) * (above / (above + 11)) : 0;
      g.drawImage(left, 0, py, left.width, rowH, Math.round((C - TAPE - open) * scale), py, left.width, rowH);
      g.drawImage(right, 0, py, right.width, rowH, Math.round((C - PAD + open) * scale), py, right.width, rowH);
    }
    // bottom stop
    g.setTransform(0, scale, scale, 0, 0, 0);
    const y = BOTTOM - 21, m = g.createLinearGradient(0, y, 0, y + 9);
    m.addColorStop(0, '#5b5e63'); m.addColorStop(0.4, '#2c2e31'); m.addColorStop(1, '#121314');
    g.fillStyle = m; g.beginPath(); g.roundRect(C - 9, y, 18, 9, 2); g.fill();

    slider.style.transform = `translateX(${(y0 - 32) * unit}px)`;
    swing.setAttribute('transform', `rotate(${angle.toFixed(2)} 32 20)`);
    const i = clamp(Math.floor(at), 0, Math.max(0, last - 1)), k = clamp(at - i, 0, 1), a = stops[i]!, b = stops[i + 1] ?? a;
    tag.setAttribute('fill', `rgb(${a.map((v, j) => Math.round(v + (b[j]! - v) * k)).join(',')})`);
  }

  function tick(now: number) {
    const dt = Math.min(0.032, (now - before) / 1000 || 0.016); before = now;
    const from = at;
    if (!held) { speed += ((target - at) * 95 - speed * 17) * dt; at = clamp(at + speed * dt, 0, last); }
    spin += (-angle * 130 - spin * 6.5) * dt; angle += spin * dt;
    const resting = !held && Math.abs(target - at) < 0.002 && Math.abs(speed) < 0.02 && Math.abs(angle) < 0.05 && Math.abs(spin) < 0.5;
    if (resting) { at = target; speed = angle = spin = 0; }
    if (resting || from !== at || angle) paint();
    frame = resting ? 0 : requestAnimationFrame(tick);
  }
  const wake = () => { if (!frame) { before = performance.now(); frame = requestAnimationFrame(tick); } };

  function moveTo(index: number, immediate = false) {
    if (!held && index !== target) spin += index > target ? 130 : -130; // the pull swings when the slider sets off
    target = index;
    if (immediate || calm.matches) { at = index; speed = angle = spin = 0; paint(); } else wake();
  }

  // Drag the slider itself; it snaps to the nearest colour.
  let grab = 0;
  slider.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    e.preventDefault(); slider.setPointerCapture(e.pointerId);
    held = true; speed = 0; grab = e.clientX - at * ZIP.step * unit; slider.classList.add('is-held');
  });
  slider.addEventListener('pointermove', (e) => {
    if (!held) return;
    const next = clamp((e.clientX - grab) / (ZIP.step * unit), 0, last);
    spin += clamp((next - at) * 90, -45, 45);
    at = next; paint(); if (!calm.matches) wake();
    const near = Math.round(at);
    if (near !== target) { target = near; onPick(near); }
  });
  const release = () => { if (!held) return; held = false; slider.classList.remove('is-held'); if (calm.matches) { at = target; paint(); } else wake(); };
  slider.addEventListener('pointerup', release);
  slider.addEventListener('pointercancel', release);

  new ResizeObserver(fit).observe(host);
  fit();
  return { moveTo };
}
