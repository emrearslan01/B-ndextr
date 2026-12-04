/**
 * Field-level error display. A field path "contact.email" maps to the input
 * #contact-email and its error slot #err-contact-email (aria-describedby).
 */

export const idFor = (path: string): string => path.replace(/\./g, '-');

export function clearFormErrors(form: HTMLFormElement): void {
  form.querySelectorAll<HTMLElement>('.bx-error').forEach((p) => (p.textContent = ''));
  form.querySelectorAll('[aria-invalid="true"]').forEach((el) => el.removeAttribute('aria-invalid'));
  const alert = form.querySelector<HTMLElement>('[data-form-alert]');
  if (alert) {
    alert.hidden = true;
    alert.textContent = '';
  }
}

/** Returns false when the field has no visible error slot. An empty message clears it. */
export function setFieldError(form: HTMLFormElement, path: string, message: string): boolean {
  const slot = document.getElementById(`err-${idFor(path)}`);
  if (!slot || !form.contains(slot) || slot.closest('[hidden]')) return false;
  slot.textContent = message;
  const input = document.getElementById(idFor(path));
  if (message) input?.setAttribute('aria-invalid', 'true');
  else input?.removeAttribute('aria-invalid');
  return true;
}

/** Shows field errors; messages without a visible field go to the form alert. Focuses the first problem. */
export function showFormErrors(form: HTMLFormElement, fields: Record<string, string>, general?: string): void {
  const loose: string[] = general ? [general] : [];
  for (const [path, message] of Object.entries(fields)) {
    if (!setFieldError(form, path, message) && !loose.includes(message)) loose.push(message);
  }
  const alert = form.querySelector<HTMLElement>('[data-form-alert]');
  if (alert && loose.length) {
    alert.textContent = loose.join(' ');
    alert.hidden = false;
  }
  const first = form.querySelector<HTMLElement>('[aria-invalid="true"]');
  if (first && !general) first.focus();
  else if (alert && loose.length) alert.focus();
}

/** Clears a field's error as soon as the user edits it. */
export function clearErrorOnInput(form: HTMLFormElement): void {
  const handler = (e: Event): void => {
    const t = e.target as HTMLElement;
    if (t.getAttribute('aria-invalid') !== 'true') return;
    t.removeAttribute('aria-invalid');
    const slot = document.getElementById(`err-${t.id}`);
    if (slot) slot.textContent = '';
  };
  form.addEventListener('input', handler);
  form.addEventListener('change', handler);
}
