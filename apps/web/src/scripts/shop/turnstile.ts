import { apiFetch } from './api';

/**
 * Cloudflare Turnstile, explicit rendering. The script is loaded on demand from
 * challenges.cloudflare.com (allowed by the CSP) and the site key comes from
 * /api/config so the static build does not depend on the environment.
 */

interface TurnstileApi {
  render(el: HTMLElement, opts: Record<string, unknown>): string;
  reset(id: string): void;
  remove(id: string): void;
}
declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
let loading: Promise<TurnstileApi> | null = null;

function loadScript(): Promise<TurnstileApi> {
  loading ??= new Promise<TurnstileApi>((resolve, reject) => {
    if (window.turnstile) return resolve(window.turnstile);
    const s = document.createElement('script');
    s.src = SCRIPT;
    s.async = true;
    s.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error('turnstile missing')));
    s.onerror = () => {
      loading = null;
      reject(new Error('turnstile load failed'));
    };
    document.head.append(s);
  });
  return loading;
}

export interface TurnstileWidget {
  /** Current token, or '' when not (yet) solved / expired. */
  token(): string;
  reset(): void;
}

export async function mountTurnstile(container: HTMLElement, action: string, onChange: (token: string) => void = () => {}): Promise<TurnstileWidget> {
  const [{ turnstileSiteKey }, api] = await Promise.all([apiFetch<{ turnstileSiteKey: string }>('/api/config'), loadScript()]);
  if (!turnstileSiteKey) throw new Error('turnstile site key missing');
  let current = '';
  const set = (t: string): void => {
    current = t;
    onChange(t);
  };
  const id = api.render(container, {
    sitekey: turnstileSiteKey,
    action,
    language: 'tr',
    theme: 'light',
    callback: (t: string) => set(t),
    'expired-callback': () => set(''),
    'error-callback': () => set(''),
  });
  return {
    token: () => current,
    reset: () => {
      set('');
      api.reset(id);
    },
  };
}
