import type { Env } from '../env';
import { maskEmail } from '@bindex/shared';
import type { RenderedEmail } from './types';

export interface SendResult {
  providerMessageId: string | null;
}

export interface MailMessage extends RenderedEmail {
  to: string;
  /** Stable key so a retried send is never delivered twice (Resend idempotency). */
  idempotencyKey: string;
}

/**
 * MAIL_TRANSPORT=console: nothing leaves the machine. The message is printed to
 * the terminal (development only — production refuses this transport) and the
 * email_log row is marked sent.
 */
async function sendConsole(env: Env, msg: MailMessage): Promise<SendResult> {
  const divider = '─'.repeat(64);
  console.log(`\n${divider}\n[mail:console] to=${maskEmail(msg.to)} subject="${msg.subject}"\n${divider}\n${env.ENVIRONMENT === 'development' ? msg.text : '(body hidden outside development)'}\n${divider}\n`);
  return { providerMessageId: null };
}

/** MAIL_TRANSPORT=resend: https://resend.com/docs/api-reference/emails/send-email */
async function sendResend(env: Env, msg: MailMessage): Promise<SendResult> {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY ?? ''}`,
      'Content-Type': 'application/json',
      'Idempotency-Key': msg.idempotencyKey,
    },
    body: JSON.stringify({ from: env.MAIL_FROM, to: [msg.to], subject: msg.subject, html: msg.html, text: msg.text }),
  });
  if (!res.ok) {
    // Resend error bodies contain no personal data; keep a short excerpt for email_log.
    const detail = (await res.text().catch(() => '')).slice(0, 300);
    throw new Error(`Resend ${res.status}: ${detail}`);
  }
  const body = await res.json<{ id?: string }>().catch(() => ({ id: undefined }));
  return { providerMessageId: body.id ?? null };
}

export function sendMail(env: Env, msg: MailMessage): Promise<SendResult> {
  return env.MAIL_TRANSPORT === 'resend' ? sendResend(env, msg) : sendConsole(env, msg);
}
