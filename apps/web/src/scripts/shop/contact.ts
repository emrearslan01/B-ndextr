import { contactMessageSchema, fieldErrors } from '@bindex/shared';
import { ApiError, postJson } from './api';
import { clearErrorOnInput, clearFormErrors, setFieldError, showFormErrors } from './form-errors';
import { mountTurnstile, type TurnstileWidget } from './turnstile';

export function initContact(): void {
  const form = document.querySelector<HTMLFormElement>('#contact-form');
  if (!form) return;
  const submit = form.querySelector<HTMLButtonElement>('[data-submit]')!;
  let turnstile: TurnstileWidget | null = null;
  clearErrorOnInput(form);
  mountTurnstile(form.querySelector<HTMLElement>('[data-turnstile]')!, 'contact', (t) => t && setFieldError(form, 'turnstileToken', ''))
    .then((w) => (turnstile = w))
    .catch(() => setFieldError(form, 'turnstileToken', 'Robot doğrulaması yüklenemedi. Sayfayı yenileyip tekrar dene.'));

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearFormErrors(form);
    const get = (n: string) => (form.elements.namedItem(n) as HTMLInputElement | HTMLTextAreaElement).value;
    const input = { name: get('name'), email: get('email'), subject: get('subject'), message: get('message'), turnstileToken: turnstile?.token() ?? '' };
    const parsed = contactMessageSchema.safeParse(input);
    if (!parsed.success) return showFormErrors(form, fieldErrors(parsed.error));
    submit.disabled = true;
    submit.classList.add('is-busy');
    try {
      await postJson('/api/contact', input);
      form.hidden = true;
      const ok = document.querySelector<HTMLElement>('[data-contact-ok]')!;
      ok.hidden = false;
      ok.focus();
    } catch (err) {
      turnstile?.reset();
      const apiErr = err instanceof ApiError ? err : new ApiError(0, 'unknown', 'Beklenmeyen bir hata oluştu.');
      showFormErrors(form, apiErr.fields, Object.keys(apiErr.fields).length ? undefined : apiErr.message);
    } finally {
      submit.disabled = false;
      submit.classList.remove('is-busy');
    }
  });
}
