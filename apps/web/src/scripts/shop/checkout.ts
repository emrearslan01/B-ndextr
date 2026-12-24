import {
  checkoutSchema,
  districtsOf,
  fieldErrors,
  formatKurus,
  formatTrPhone,
  normalizeTrPhone,
  type CheckoutInput,
  type QuoteResponse, withCustomName } from '@bindex/shared';
import { distanceSalesContract, kvkkNotice, marketingConsentText, preInformationForm, type LegalOrderData } from '../../legal/documents';
import { SHOWCASE } from '../../lib/showcase';
import { ApiError, getProducts, postJson } from './api';
import { onCartChange, readCart, type CartLine } from './cart';
import { mountTurnstile, type TurnstileWidget } from './turnstile';
import { savePendingOrder } from './pending-order';
import { showcaseQuote } from './showcase-catalog';
import { clearErrorOnInput, clearFormErrors as clearErrors, setFieldError, showFormErrors as showErrors } from './form-errors';

const $ = <E extends Element = HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector<E>(sel);
const $$ = <E extends Element = HTMLElement>(sel: string, root: ParentNode = document) => Array.from(root.querySelectorAll<E>(sel));

const IDEM_KEY = 'bindex.checkout.idem.v1';

interface OrderCreated {
  publicNo: string;
  accessToken: string;
  payment: { redirectUrl?: string; formHtml?: string };
}

/** One Idempotency-Key per distinct order body; a retry of the same body reuses it. */
function idempotencyKey(bodyFingerprint: string): string {
  try {
    const saved = JSON.parse(sessionStorage.getItem(IDEM_KEY) ?? 'null') as { key: string; fp: string } | null;
    if (saved && saved.fp === bodyFingerprint) return saved.key;
  } catch {
    /* ignore */
  }
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  const key = btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  try {
    sessionStorage.setItem(IDEM_KEY, JSON.stringify({ key, fp: bodyFingerprint }));
  } catch {
    /* ignore */
  }
  return key;
}

// ---------------------------------------------------------------------------
// Form ↔ data
// ---------------------------------------------------------------------------

function value(form: HTMLFormElement, name: string): string {
  const el = form.elements.namedItem(name);
  if (el instanceof RadioNodeList) return el.value;
  return el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement ? el.value : '';
}
function checked(form: HTMLFormElement, name: string): boolean {
  const el = form.elements.namedItem(name);
  return el instanceof HTMLInputElement && el.checked;
}

function address(form: HTMLFormElement, prefix: string) {
  return {
    city: value(form, `${prefix}.city`),
    district: value(form, `${prefix}.district`),
    addressLine: value(form, `${prefix}.addressLine`),
    postalCode: value(form, `${prefix}.postalCode`),
  };
}

function collect(form: HTMLFormElement, items: CartLine[], turnstileToken: string): CheckoutInput {
  const type = value(form, 'billing.type') === 'corporate' ? 'corporate' : 'individual';
  const same = checked(form, 'billingSameAsShipping');
  return {
    items: items.map((l) => ({ ...l })),
    contact: {
      firstName: value(form, 'contact.firstName'),
      lastName: value(form, 'contact.lastName'),
      email: value(form, 'contact.email'),
      phone: value(form, 'contact.phone'),
    },
    shippingAddress: address(form, 'shippingAddress'),
    billing:
      type === 'corporate'
        ? { type, companyName: value(form, 'billing.companyName'), taxOffice: value(form, 'billing.taxOffice'), taxNumber: value(form, 'billing.taxNumber') }
        : { type, fullName: value(form, 'billing.fullName'), tckn: value(form, 'billing.tckn') },
    billingSameAsShipping: same,
    ...(same ? {} : { billingAddress: address(form, 'billingAddress') }),
    consents: {
      distanceSales: checked(form, 'consents.distanceSales') as true,
      kvkk: checked(form, 'consents.kvkk') as true,
      marketing: checked(form, 'consents.marketing'),
    },
    turnstileToken,
  };
}

// ---------------------------------------------------------------------------
// Summary
// ---------------------------------------------------------------------------

function renderSummary(quote: QuoteResponse, imageUrl: string): void {
  const box = $('[data-summary]')!;
  const list = document.createElement('ul');
  list.className = 'bx-lines';
  for (const line of quote.lines) {
    const li = document.createElement('li');
    li.className = 'bx-line';
    const img = document.createElement('img');
    Object.assign(img, { className: 'bx-line__img', src: imageUrl, alt: '', width: 64, height: 64, loading: 'lazy', decoding: 'async' });
    const info = document.createElement('div');
    info.className = 'bx-line__info';
    const name = document.createElement('p');
    name.className = 'bx-line__name';
    name.textContent = line.name;
    const variant = document.createElement('p');
    variant.className = 'bx-line__variant';
    variant.textContent = `${withCustomName(line.variantName, line.customName)} · ${line.qty} adet`;
    info.append(name, variant);
    if (line.stockMode === 'preorder') {
      const eta = document.createElement('p');
      eta.className = 'bx-line__eta';
      eta.textContent = line.preorderEtaText ? `Ön sipariş · Tahmini kargo: ${line.preorderEtaText}` : 'Ön sipariş';
      info.append(eta);
    }
    const price = document.createElement('p');
    price.className = 'bx-line__price';
    price.textContent = formatKurus(line.lineTotalKurus);
    li.append(img, info, price);
    list.append(li);
  }
  box.replaceChildren(list);
  $('[data-sum-subtotal]')!.textContent = formatKurus(quote.subtotalKurus);
  $('[data-sum-shipping]')!.textContent = quote.shippingKurus === 0 ? 'Ücretsiz' : formatKurus(quote.shippingKurus);
  $('[data-sum-total]')!.textContent = formatKurus(quote.totalKurus);
  $('[data-sum-vat]')!.textContent = formatKurus(quote.vatKurus);
  $('[data-summary-totals]')!.hidden = false;
}

function summaryError(message: string): void {
  const p = document.createElement('p');
  p.className = 'bx-line__error';
  p.setAttribute('role', 'alert');
  p.textContent = message;
  const link = document.createElement('button');
  link.type = 'button';
  link.className = 'bx-linkbtn';
  link.textContent = 'Sepeti düzenle';
  link.dataset['cartOpen'] = '';
  link.addEventListener('click', () => document.querySelector<HTMLButtonElement>('.bx-cart-btn[data-cart-open]')?.click());
  $('[data-summary]')!.replaceChildren(p, link);
  $('[data-summary-totals]')!.hidden = true;
}

// ---------------------------------------------------------------------------
// Address selects
// ---------------------------------------------------------------------------

function wireDistricts(root: ParentNode): void {
  for (const province of $$<HTMLSelectElement>('[data-province]', root)) {
    const district = province.closest('.bx-grid')!.querySelector<HTMLSelectElement>('[data-district]')!;
    province.addEventListener('change', () => {
      const names = districtsOf(province.value);
      const placeholder = new Option(province.value ? 'İlçe seçin' : 'Önce il seçin', '');
      district.replaceChildren(placeholder, ...names.map((n) => new Option(n, n)));
      district.disabled = names.length === 0;
    });
  }
}

/** Hidden sections are disabled so the browser does not autofill or submit them. */
function setSection(el: HTMLElement, visible: boolean): void {
  el.hidden = !visible;
  $$<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>('input, select, textarea', el).forEach((f) => {
    if (f.matches('[data-district]')) f.disabled = !visible || !f.closest('.bx-grid')?.querySelector<HTMLSelectElement>('[data-province]')?.value;
    else f.disabled = !visible;
  });
}

// ---------------------------------------------------------------------------
// Legal modal
// ---------------------------------------------------------------------------

function legalData(form: HTMLFormElement, quote: QuoteResponse | null): LegalOrderData | null {
  if (!quote) return null;
  const v = collect(form, [], '');
  const ship = v.shippingAddress;
  const bill = v.billingSameAsShipping ? ship : (v.billingAddress as typeof ship);
  const fmtAddr = (a: typeof ship) => (a.addressLine ? `${a.addressLine}, ${a.district} / ${a.city}${a.postalCode ? ` ${a.postalCode}` : ''}` : '');
  const phone = normalizeTrPhone(v.contact.phone);
  const b = v.billing;
  const billingSummary =
    b.type === 'corporate'
      ? `${b.companyName} — ${b.taxOffice} V.D. ${b.taxNumber} — ${fmtAddr(bill)}`
      : `${b.fullName}${b.tckn ? ` — T.C. ${b.tckn}` : ''} — ${fmtAddr(bill)}`;
  return {
    buyerName: `${v.contact.firstName} ${v.contact.lastName}`.trim() || '—',
    buyerEmail: v.contact.email || '—',
    buyerPhone: phone ? formatTrPhone(phone) : v.contact.phone || '—',
    deliveryAddress: fmtAddr(ship) || '—',
    billingSummary,
    lines: quote.lines.map((l) => ({ ...l })),
    subtotalKurus: quote.subtotalKurus,
    shippingKurus: quote.shippingKurus,
    vatKurus: quote.vatKurus,
    totalKurus: quote.totalKurus,
    date: new Intl.DateTimeFormat('tr-TR', { dateStyle: 'long', timeZone: 'Europe/Istanbul' }).format(new Date()),
  };
}

function wireLegal(form: HTMLFormElement, getQuote: () => QuoteResponse | null): void {
  const dialog = $<HTMLDialogElement>('#bx-legal');
  if (!dialog) return;
  const title = $('#bx-legal-title', dialog)!;
  const body = $('[data-legal-body]', dialog)!;
  let opener: HTMLElement | null = null;
  const docs: Record<string, [string, () => string]> = {
    pre: ['Ön Bilgilendirme Formu', () => preInformationForm(legalData(form, getQuote()))],
    contract: ['Mesafeli Satış Sözleşmesi', () => distanceSalesContract(legalData(form, getQuote()))],
    kvkk: ['KVKK Aydınlatma Metni', kvkkNotice],
    marketing: ['Ticari elektronik ileti açık rıza metni', marketingConsentText],
  };
  for (const btn of $$<HTMLButtonElement>('[data-legal]', form)) {
    btn.addEventListener('click', (e) => {
      e.preventDefault(); // inside a <label>: do not toggle the checkbox
      const doc = docs[btn.dataset['legal'] ?? ''];
      if (!doc) return;
      opener = btn;
      title.textContent = doc[0];
      // Generated by our own template functions; every dynamic value is escaped there.
      body.innerHTML = doc[1]();
      dialog.showModal();
      body.scrollTop = 0;
    });
  }
  $('[data-legal-close]', dialog)?.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) dialog.close();
  });
  dialog.addEventListener('close', () => opener?.focus());
}

// ---------------------------------------------------------------------------
// Init
// ---------------------------------------------------------------------------

export function initCheckout(): void {
  const form = $<HTMLFormElement>('#checkout-form');
  if (!form) return;
  const submit = $<HTMLButtonElement>('[data-submit]', form)!;
  const items = readCart();

  if (items.length === 0) {
    $('[data-checkout]')!.hidden = true;
    $('[data-checkout-empty]')!.hidden = false;
    return;
  }

  let quote: QuoteResponse | null = null;
  let turnstile: TurnstileWidget | null = null;
  let busy = false;
  const refreshSubmit = (): void => {
    submit.disabled = busy || !quote;
  };

  const loadQuote = async (): Promise<void> => {
    try {
      const [q, products] = await Promise.all([SHOWCASE ? showcaseQuote(readCart()) : postJson<QuoteResponse>('/api/checkout/quote', { items: readCart() }), getProducts()]);
      quote = q;
      renderSummary(q, products.product.imageUrl);
    } catch (e) {
      quote = null;
      const err = e instanceof ApiError ? e : null;
      summaryError(err ? [err.message, ...Object.values(err.fields).filter((m) => m !== err.message)].join(' ') : 'Sepet yüklenemedi.');
    }
    refreshSubmit();
  };

  wireDistricts(form);
  const billingSections = $$<HTMLElement>('[data-billing]', form);
  const syncBilling = (): void => {
    const type = value(form, 'billing.type');
    billingSections.forEach((s) => setSection(s, s.dataset['billing'] === type));
  };
  $$<HTMLInputElement>('input[name="billing.type"]', form).forEach((r) => r.addEventListener('change', syncBilling));
  syncBilling();
  const billingAddress = $<HTMLElement>('[data-billing-address]', form)!;
  const same = form.elements.namedItem('billingSameAsShipping') as HTMLInputElement;
  const syncSame = (): void => setSection(billingAddress, !same.checked);
  same.addEventListener('change', syncSame);
  syncSame();

  // Prefill billing name from contact while the user has not typed one.
  const fullName = form.elements.namedItem('billing.fullName') as HTMLInputElement;
  let fullNameTouched = false;
  fullName.addEventListener('input', () => (fullNameTouched = true));
  for (const n of ['contact.firstName', 'contact.lastName']) {
    (form.elements.namedItem(n) as HTMLInputElement).addEventListener('input', () => {
      if (fullNameTouched) return;
      fullName.value = `${value(form, 'contact.firstName')} ${value(form, 'contact.lastName')}`.trim();
      if (fullName.getAttribute('aria-invalid') === 'true') setFieldError(form, 'billing.fullName', '');
    });
  }

  clearErrorOnInput(form);

  wireLegal(form, () => quote);
  void loadQuote();
  onCartChange((lines) => {
    if (lines.length === 0) window.location.reload();
    else void loadQuote();
  });

  if (SHOWCASE) {
    // No orders yet: what is typed stays on the page, and the payment screen says so.
    const step = $<HTMLElement>('[data-pay-step]')!;
    const show = (paying: boolean): void => {
      step.hidden = !paying;
      $('[data-checkout]')!.hidden = paying;
      window.scrollTo({ top: 0, behavior: 'instant' });
    };
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!quote) return;
      clearErrors(form);
      const parsed = checkoutSchema.safeParse(collect(form, readCart(), 'none'));
      if (!parsed.success) return showErrors(form, fieldErrors(parsed.error));
      $('[data-pay-total]')!.textContent = formatKurus(quote.totalKurus);
      show(true);
      $('#pay-title')!.focus({ preventScroll: true });
    });
    $('[data-pay-back]')!.addEventListener('click', () => show(false));
    return;
  }

  const tsBox = $<HTMLElement>('[data-turnstile]', form)!;
  mountTurnstile(tsBox, 'checkout', (token) => {
    if (token) setFieldError(form, 'turnstileToken', '');
  })
    .then((w) => (turnstile = w))
    .catch(() => setFieldError(form, 'turnstileToken', 'Robot doğrulaması yüklenemedi. Sayfayı yenileyip tekrar dene.'));

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (busy || !quote) return;
    clearErrors(form);

    const cart = readCart();
    const input = collect(form, cart, turnstile?.token() ?? '');
    const parsed = checkoutSchema.safeParse(input);
    if (!parsed.success) {
      showErrors(form, fieldErrors(parsed.error));
      return;
    }

    const { turnstileToken: _t, ...fingerprinted } = input;
    const key = idempotencyKey(JSON.stringify(fingerprinted));
    busy = true;
    submit.classList.add('is-busy');
    submit.setAttribute('aria-busy', 'true');
    refreshSubmit();
    try {
      const res = await postJson<OrderCreated>('/api/orders', input, { 'Idempotency-Key': key });
      if (!res.payment.redirectUrl) throw new ApiError(502, 'payment_unavailable', 'Ödeme sayfası açılamadı. Lütfen tekrar dene.');
      savePendingOrder({ publicNo: res.publicNo, accessToken: res.accessToken });
      // A later visit is a new order attempt, not a replay of this one.
      sessionStorage.removeItem(IDEM_KEY);
      window.location.assign(res.payment.redirectUrl);
      return; // keep the button busy while the browser navigates
    } catch (err) {
      const apiErr = err instanceof ApiError ? err : new ApiError(0, 'unknown', 'Beklenmeyen bir hata oluştu. Lütfen tekrar dene.');
      // A Turnstile token is single-use: get a fresh one for the next attempt.
      turnstile?.reset();
      if (apiErr.code === 'out_of_stock' || apiErr.code === 'cart_changed') void loadQuote();
      if (apiErr.code === 'idempotency_key_reused') sessionStorage.removeItem(IDEM_KEY);
      showErrors(form, apiErr.fields, Object.keys(apiErr.fields).length ? undefined : apiErr.message);
    }
    busy = false;
    submit.classList.remove('is-busy');
    submit.removeAttribute('aria-busy');
    refreshSubmit();
  });
}
