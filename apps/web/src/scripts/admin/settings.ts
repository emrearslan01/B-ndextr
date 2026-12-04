import { parseTlToKurus, type Carrier, type Settings } from '@bindex/shared';
import { adminGet, adminSend, h, initAdmin, showError, showOk, withBusy } from './common';

const tl = (kurus: number) => (kurus / 100).toFixed(2).replace('.', ',');

function carrierRow(c: Partial<Carrier> = {}): HTMLElement {
  const input = (name: keyof Carrier, labelText: string, value = '') =>
    h('div', { class: 'bx-field' }, h('label', { class: 'bx-label' }, labelText, h('input', { class: 'bx-input', name, value, required: true, style: 'margin-top:6px' })));
  const remove = h('button', { type: 'button', class: 'bx-btn bx-btn--ghost', style: 'margin-top:22px' }, 'Kaldır');
  const row = h('div', { class: 'ad-carrier' }, input('id', 'Kimlik', c.id), input('name', 'Firma adı', c.name), input('trackingUrlTemplate', 'Takip bağlantısı', c.trackingUrlTemplate), remove);
  remove.addEventListener('click', () => row.remove());
  return row;
}

export function initSettings(): void {
  initAdmin();
  const form = document.querySelector<HTMLFormElement>('[data-settings]')!;
  const list = form.querySelector<HTMLElement>('[data-carriers]')!;
  const val = (name: string) => (form.elements.namedItem(name) as HTMLInputElement).value.trim();

  form.querySelector('[data-add-carrier]')!.addEventListener('click', () => list.append(carrierRow()));

  adminGet<Settings>('/settings')
    .then((s) => {
      (form.elements.namedItem('vatRate') as HTMLInputElement).value = String(s.vatRateBp / 100).replace('.', ',');
      (form.elements.namedItem('shippingFee') as HTMLInputElement).value = tl(s.shippingFeeKurus);
      (form.elements.namedItem('threshold') as HTMLInputElement).value = s.freeShippingThresholdKurus === null ? '' : tl(s.freeShippingThresholdKurus);
      list.replaceChildren(...s.carriers.map(carrierRow));
      form.hidden = false;
    })
    .catch(showError);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const vat = Number(val('vatRate').replace(',', '.'));
    const fee = parseTlToKurus(val('shippingFee'));
    const threshold = val('threshold') ? parseTlToKurus(val('threshold')) : null;
    if (!Number.isFinite(vat) || fee === null || (val('threshold') && threshold === null)) {
      showError(new Error('KDV oranı veya tutarlar geçersiz.'));
      return;
    }
    const carriers = Array.from(list.querySelectorAll<HTMLElement>('.ad-carrier')).map((row) => {
      const get = (n: string) => row.querySelector<HTMLInputElement>(`[name="${n}"]`)!.value.trim();
      return { id: get('id'), name: get('name'), trackingUrlTemplate: get('trackingUrlTemplate') };
    });
    const body: Settings = { vatRateBp: Math.round(vat * 100), shippingFeeKurus: fee, freeShippingThresholdKurus: threshold, carriers };
    const saved = await withBusy(form.querySelector<HTMLButtonElement>('[data-save]'), () => adminSend<Settings>('PUT', '/settings', body));
    if (saved) showOk('Ayarlar kaydedildi.');
  });
}
