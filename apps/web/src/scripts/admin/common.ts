import { ApiError, apiFetch } from '../shop/api';

/** Small helpers shared by the admin pages (vanilla TS, DOM APIs only — no innerHTML with data). */

type Child = Node | string | number | null | undefined | false;

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string | boolean | undefined> = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === false) continue;
    el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children) if (c !== null && c !== undefined && c !== false) el.append(typeof c === 'number' ? String(c) : c);
  return el;
}

export const dateTime = (ms: number | null | undefined): string =>
  ms ? new Intl.DateTimeFormat('tr-TR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Istanbul' }).format(ms) : '—';

export const badge = (status: string, label: string) => h('span', { class: 'ad-badge', 'data-status': status }, label);

const alertEl = () => document.querySelector<HTMLElement>('[data-admin-alert]');
const okEl = () => document.querySelector<HTMLElement>('[data-admin-ok]');

export function showError(e: unknown): void {
  const el = alertEl();
  if (!el) return;
  const err = e instanceof ApiError ? e : null;
  const fields = err ? Object.values(err.fields) : [];
  el.textContent = [err?.message ?? 'Beklenmeyen bir hata oluştu.', ...fields.filter((f) => f !== err?.message)].join(' ');
  el.hidden = false;
  okEl()!.hidden = true;
  el.focus();
  if (err?.status === 401) el.textContent = 'Oturumun sona ermiş olabilir. Sayfayı yenileyip tekrar giriş yap.';
}

export function showOk(message: string): void {
  const el = okEl();
  if (!el) return;
  el.textContent = message;
  el.hidden = false;
  alertEl()!.hidden = true;
}

export function clearMessages(): void {
  alertEl()!.hidden = true;
  okEl()!.hidden = true;
}

export const adminGet = <T>(path: string) => apiFetch<T>(`/api/admin${path}`);
export const adminSend = <T>(method: 'POST' | 'PUT' | 'PATCH', path: string, data: unknown) =>
  apiFetch<T>(`/api/admin${path}`, { method, body: JSON.stringify(data) });

/** Runs an action with the button busy; reports errors in the page alert. */
export async function withBusy<T>(btn: HTMLButtonElement | null, fn: () => Promise<T>): Promise<T | undefined> {
  if (btn) {
    btn.disabled = true;
    btn.classList.add('is-busy');
  }
  try {
    clearMessages();
    return await fn();
  } catch (e) {
    showError(e);
    return undefined;
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.classList.remove('is-busy');
    }
  }
}

export function initAdmin(): void {
  adminGet<{ email: string }>('/me')
    .then((me) => {
      const el = document.querySelector('[data-admin-me]');
      if (el) el.textContent = me.email;
    })
    .catch(showError);
}
