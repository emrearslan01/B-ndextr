import { fieldErrors, trackOrderSchema, type CustomerOrderSummary } from '@bindex/shared';
import { ApiError, postJson } from './api';
import { renderOrder } from './order-view';
import { clearFormErrors, showFormErrors } from './form-errors';

export function initTracking(): void {
  const form = document.querySelector<HTMLFormElement>('#track-form');
  if (!form) return;
  const out = document.querySelector<HTMLElement>('[data-track-result]')!;
  const submit = form.querySelector<HTMLButtonElement>('[data-submit]')!;
  const no = new URLSearchParams(location.search).get('no');
  if (no) (form.elements.namedItem('publicNo') as HTMLInputElement).value = no;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearFormErrors(form);
    out.replaceChildren();
    const input = {
      publicNo: (form.elements.namedItem('publicNo') as HTMLInputElement).value,
      email: (form.elements.namedItem('email') as HTMLInputElement).value,
    };
    const parsed = trackOrderSchema.safeParse(input);
    if (!parsed.success) return showFormErrors(form, fieldErrors(parsed.error));
    submit.disabled = true;
    submit.classList.add('is-busy');
    try {
      out.replaceChildren(renderOrder(await postJson<CustomerOrderSummary>('/api/orders/track', parsed.data)));
    } catch (err) {
      const apiErr = err instanceof ApiError ? err : new ApiError(0, 'unknown', 'Beklenmeyen bir hata oluştu.');
      showFormErrors(form, apiErr.fields, Object.keys(apiErr.fields).length ? undefined : apiErr.message);
    } finally {
      submit.disabled = false;
      submit.classList.remove('is-busy');
    }
  });
}
