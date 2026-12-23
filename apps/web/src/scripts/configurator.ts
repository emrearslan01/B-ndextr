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
    const tag = document.createElement('img');
    Object.assign(tag, { src: `/assets/img/pull/${item.id}-tag.webp`, alt: '', width: 180, height: 100, decoding: 'async', draggable: false });
    b.appendChild(tag);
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

  // The photo above the choices: the new colour fades in over the old one.
  const photo = section.querySelector<HTMLElement>('[data-pull-photo]')!;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  async function showPhoto(p: PullColor) {
    if (photo.dataset.id === p.id) return;
    photo.dataset.id = p.id;
    const next = new Image(1100, 733);
    next.alt = '';
    next.src = `/assets/img/pull/${p.id}.webp`;
    await next.decode().catch(() => undefined);
    if (photo.dataset.id !== p.id) return; // another colour was picked meanwhile
    photo.append(next);
    const old = Array.from(photo.children).filter((el) => el !== next);
    await next.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: calm.matches ? 0 : 550, easing: 'ease' }).finished.catch(() => undefined);
    old.forEach((el) => el.remove());
  }

  function render(announce: boolean) {
    const p = PULLS.find((x) => x.id === selected) ?? PULLS[0]!;
    wrap.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === p.id)));
    pullName.textContent = nameOf(p);
    if (announce) pullName.animate?.([{ opacity: 0, transform: 'translateY(5px)' }, { opacity: 1, transform: 'none' }], { duration: calm.matches ? 0 : 350, easing: 'ease-out' });
    if (announce && live) live.textContent = tr(`Seçim: ${p.name} çekecek`, `Selected: ${p.nameEn} zipper pull`);
    void showPhoto(p);
    onChange(p);
    section.dispatchEvent(new CustomEvent<Selection>('bx:selection', { detail: { color: COVER, pull: p }, bubbles: true }));
  }

  return { render };
}
