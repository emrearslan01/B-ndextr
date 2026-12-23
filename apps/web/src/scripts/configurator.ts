import { CUSTOM_NAME_MAX, typedCustomName } from '@bindex/shared';
import { COVER, PULLS, DEFAULT_SELECTION, type CoverColor, type PullColor } from './config';
import { isEn, t as tr } from './i18n';
import { createZipper } from './zipper';

/** Detail of the `bx:selection` event the configurator dispatches on every change. */
export interface Selection {
  color: CoverColor;
  pull: PullColor;
}

const nameOf = (item: PullColor): string => (isEn ? item.nameEn : item.name);

// --------------------------------------------------------------------------
// Zipper pull picker (UI) — works with or without WebGL
// --------------------------------------------------------------------------
export function createConfigurator(section: HTMLElement, onChange: (pull: PullColor) => void, onName: (name: string) => void = () => {}) {
  let selected = DEFAULT_SELECTION.pull;
  const wrap = section.querySelector<HTMLElement>('[data-swatches="pulls"]')!;
  const live = section.querySelector('[data-bind="liveStatus"]');

  const makeButton = (item: PullColor) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'hm-pull';
    b.dataset.id = item.id;
    b.setAttribute('aria-label', `${nameOf(item)} ${tr('çekecek', 'zipper pull')}`);
    b.style.setProperty('--chip', item.swatch);
    b.append(document.createElement('i'), nameOf(item));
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

  const zipper = createZipper(section.querySelector<HTMLElement>('[data-zip]')!, PULLS.map((p) => p.swatch), (i) => {
    selected = PULLS[i]!.id;
    render(true);
  });

  // Name for the cover: every key press goes straight to the 3D model
  const field = section.querySelector<HTMLInputElement>('[data-name]')!;
  const count = section.querySelector<HTMLElement>('[data-name-count]')!;
  const readName = (tidy: boolean) => {
    const name = typedCustomName(field.value, isEn);
    // Rewriting the field while a phone keyboard is still composing a word would break its input.
    if (tidy && field.value !== name) {
      const caret = field.selectionStart ?? name.length;
      field.value = name;
      field.setSelectionRange(caret, caret);
    }
    count.textContent = `${name.length} / ${CUSTOM_NAME_MAX}`;
    onName(name);
  };
  field.addEventListener('input', (e) => readName(!(e as InputEvent).isComposing));
  field.addEventListener('change', () => readName(true));
  field.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) field.blur(); });
  if (field.value) readName(true); // kept by the browser after going back

  function render(announce: boolean) {
    const p = PULLS.find((x) => x.id === selected) ?? PULLS[0]!;
    wrap.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === p.id)));
    if (announce && live) live.textContent = tr(`Seçim: ${p.name} çekecek`, `Selected: ${p.nameEn} zipper pull`);
    zipper.moveTo(PULLS.indexOf(p), !announce);
    onChange(p);
    section.dispatchEvent(new CustomEvent<Selection>('bx:selection', { detail: { color: COVER, pull: p }, bubbles: true }));
  }

  return { render };
}
