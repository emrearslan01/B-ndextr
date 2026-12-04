// BINDEX — landing page entry point
import { SITE_URL, SITE_LABEL, ACCENT, CONTENT } from './config';
import { initScrollFx } from './scroll-fx';
import { initShowroom } from './showroom';
import { initProductOffer } from './shop/offer';
import qrcode from '../vendor/qrcode.mjs';

// ---- config → page
function applyConfig(): void {
  document.documentElement.style.setProperty('--accent', ACCENT);

  const set = <E extends HTMLElement = HTMLAnchorElement>(key: string, fn: (el: E) => void) =>
    document.querySelectorAll<E>(`[data-config="${key}"]`).forEach(fn);
  set('email', (el) => {
    el.textContent = CONTENT.email;
    el.href = 'mailto:' + CONTENT.email;
  });
  set('instagram', (el) => {
    el.href = CONTENT.instagram;
  });
  set('linkedin', (el) => {
    el.href = CONTENT.linkedin;
  });
  set<HTMLElement>('fairLocation', (el) => {
    el.textContent = CONTENT.fairLocation;
  });
  set<HTMLElement>('fairDates', (el) => {
    el.textContent = CONTENT.fairDates;
  });
  set('siteLink', (el) => {
    el.href = SITE_URL;
    el.textContent = SITE_LABEL + ' ›';
  });
}

// ---- QR code (SVG, generated locally from SITE_URL)
function renderQR(): void {
  const host = document.querySelector('[data-qr]');
  if (!host) return;
  try {
    const qr = qrcode(0, 'M');
    qr.addData(SITE_URL);
    qr.make();
    const n = qr.getModuleCount();
    const m = 1; // modules of quiet zone (the white card adds the rest)
    const size = n + m * 2;
    let d = '';
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (qr.isDark(r, c)) d += `M${c + m} ${r + m}h1v1h-1z`;
      }
    }
    host.innerHTML =
      `<svg role="img" aria-label="${SITE_LABEL} adresine giden QR kodu" width="132" height="132" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges">` +
      `<rect width="${size}" height="${size}" fill="#FFFFFF"/><path fill="#1D1D1F" d="${d}"/></svg>`;
  } catch (e) {
    console.warn('QR generation failed', e);
  }
}

applyConfig();
renderQR();
initScrollFx();
initShowroom(document.querySelector<HTMLElement>('#experience'));
initProductOffer(document.querySelector<HTMLElement>('#experience'));
