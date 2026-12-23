import { COLORS, PULLS, DEFAULT_SELECTION, type LeatherColor, type PullColor } from './config';
import { isEn, t as tr } from './i18n';

/** Detail of the `bx:selection` event the configurator dispatches on every change. */
export interface Selection {
  color: LeatherColor;
  pull: PullColor;
}

const nameOf = (item: LeatherColor | PullColor): string => (isEn ? item.nameEn : item.name);

// --------------------------------------------------------------------------
// Configurator (UI) — works with or without WebGL
// --------------------------------------------------------------------------
export function createConfigurator(section: HTMLElement, onChange: (color: LeatherColor, pull: PullColor) => void) {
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
