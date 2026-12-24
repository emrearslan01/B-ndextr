import { emailSchema } from '@bindex/shared';
import { ApiError, postJson } from './api';
import { mountTurnstile, type TurnstileWidget } from './turnstile';

/** "Coming soon": the button turns into an e-mail field; the robot check is only loaded then. */
export function initNotify(): void {
  const open = document.querySelector<HTMLButtonElement>('[data-notify-open]');
  const form = document.querySelector<HTMLFormElement>('#notify-form');
  if (!open || !form) return;
  const en = document.documentElement.lang === 'en';
  const input = form.querySelector<HTMLInputElement>('input')!;
  const submit = form.querySelector<HTMLButtonElement>('[type="submit"]')!;
  const msg = form.querySelector<HTMLElement>('.sn-msg')!;
  const say = (tr: string, enText: string): void => void (msg.textContent = en ? enText : tr);
  const noCheck = (): void => say('Robot doğrulaması yüklenemedi. Sayfayı yenileyip tekrar dene.', 'The robot check could not be loaded. Reload the page and try again.');
  let turnstile: TurnstileWidget | null = null;
  let failed = false;

  open.addEventListener('click', () => {
    open.hidden = true;
    form.hidden = false;
    input.focus();
    mountTurnstile(form.querySelector<HTMLElement>('[data-turnstile]')!, 'notify', (t) => {
      if (t && !input.hasAttribute('aria-invalid')) msg.textContent = '';
    })
      .then((w) => (turnstile = w))
      .catch(() => {
        failed = true;
        noCheck();
      });
  });

  input.addEventListener('input', () => {
    input.removeAttribute('aria-invalid');
    if (!failed) msg.textContent = '';
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (submit.disabled) return;
    if (!emailSchema.safeParse(input.value).success) {
      input.setAttribute('aria-invalid', 'true');
      input.focus();
      return say('Geçerli bir e-posta adresi gir.', 'Please enter a valid e-mail address.');
    }
    if (failed) return noCheck();
    const turnstileToken = turnstile?.token() ?? '';
    if (!turnstileToken) return say('Robot doğrulaması sürüyor, birkaç saniye sonra tekrar dene.', 'The robot check is still running. Try again in a few seconds.');
    submit.disabled = true;
    msg.textContent = '';
    try {
      await postJson('/api/notify', { email: input.value, lang: en ? 'en' : 'tr', turnstileToken });
      form.hidden = true;
      const ok = document.querySelector<HTMLElement>('[data-notify-ok]')!;
      ok.hidden = false;
      ok.focus();
    } catch (err) {
      turnstile?.reset();
      say(err instanceof ApiError ? err.message : 'Bir hata oluştu, tekrar dene.', 'Something went wrong. Please try again.');
    } finally {
      submit.disabled = false;
    }
  });
}

/** The timeline draws itself when it comes into view. */
export function drawSoonLine(line: HTMLElement | null): void {
  if (!line || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  line.classList.add('is-waiting');
  new IntersectionObserver((entries, io) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    io.disconnect();
    line.classList.replace('is-waiting', 'is-drawing');
  }, { threshold: 0.6 }).observe(line);
}
