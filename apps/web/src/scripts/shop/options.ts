import { COVER, PULLS } from '../config';
import type { Selection } from '../configurator';
import { isEn } from '../i18n';
import { initNameField } from '../name-field';

/** Shop page: zipper colour and name as plain fields. Trying them out in 3D belongs to the landing page. */
export function initOptions(section: HTMLElement): void {
  const label = section.querySelector<HTMLElement>('[data-pull-name]')!;
  const choose = (): void => {
    const id = section.querySelector<HTMLInputElement>('[name=pull]:checked')?.value;
    const pull = PULLS.find((p) => p.id === id) ?? PULLS[0]!;
    label.textContent = isEn ? pull.nameEn : pull.name;
    section.dispatchEvent(new CustomEvent<Selection>('bx:selection', { detail: { color: COVER, pull } }));
  };
  section.querySelectorAll('[name=pull]').forEach((r) => r.addEventListener('change', choose));
  initNameField(section);
  choose(); // the browser may have kept another colour after going back
}
