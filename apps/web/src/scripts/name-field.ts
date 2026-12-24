import { CUSTOM_NAME_MAX, typedCustomName } from '@bindex/shared';
import { isEn } from './i18n';

/** The field for the name on the cover: capitals, printable characters only, with a counter. */
export function initNameField(section: HTMLElement, onName: (name: string) => void = () => {}): void {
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
}
