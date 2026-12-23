import { COVER, PULLS, DEFAULT_SELECTION, type CoverColor, type PullColor } from './config';
import { isEn, t as tr } from './i18n';

/** Detail of the `bx:selection` event the configurator dispatches on every change. */
export interface Selection {
  color: CoverColor;
  pull: PullColor;
}

const nameOf = (item: PullColor): string => (isEn ? item.nameEn : item.name);

// --------------------------------------------------------------------------
// Zipper pull picker (UI) — works with or without WebGL
// --------------------------------------------------------------------------
export function createConfigurator(section: HTMLElement, onChange: (pull: PullColor) => void) {
  let selected = DEFAULT_SELECTION.pull;
  const wrap = section.querySelector<HTMLElement>('[data-swatches="pulls"]')!;
  const pullName = section.querySelector<HTMLElement>('[data-bind="pullName"]')!;
  const live = section.querySelector('[data-bind="liveStatus"]');

  const makeButton = (item: PullColor) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'hm-pull';
    b.dataset.id = item.id;
    b.setAttribute('aria-label', `${nameOf(item)} ${tr('çekecek', 'zipper pull')}`);
    const chip = document.createElement('span');
    chip.className = 'hm-pull__tag';
    chip.style.setProperty('--chip', item.swatch);
    b.appendChild(chip);
    b.addEventListener('click', () => {
      selected = item.id;
      render(true);
    });
    return b;
  };

  // Arrow keys move focus within the group
  wrap.addEventListener('keydown', (e) => {
    const keys: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
    const step = keys[e.key];
    if (step === undefined) return;
    const btns = Array.from(wrap.querySelectorAll('button'));
    const i = btns.indexOf(document.activeElement as HTMLButtonElement);
    if (i < 0) return;
    e.preventDefault();
    btns[(i + step + btns.length) % btns.length]?.focus();
  });
  wrap.replaceChildren(...PULLS.map(makeButton));

  function render(announce: boolean) {
    const p = PULLS.find((x) => x.id === selected) ?? PULLS[0]!;
    wrap.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === p.id)));
    pullName.textContent = nameOf(p);
    if (announce) pullName.animate?.([{ opacity: 0, transform: 'translateY(5px)' }, { opacity: 1, transform: 'none' }], { duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 350, easing: 'ease-out' });
    if (announce && live) live.textContent = tr(`Seçim: ${p.name} çekecek`, `Selected: ${p.nameEn} zipper pull`);
    onChange(p);
    section.dispatchEvent(new CustomEvent<Selection>('bx:selection', { detail: { color: COVER, pull: p }, bubbles: true }));
  }

  return { render };
}
