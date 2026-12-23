import { z } from 'zod';

/** The name or number printed on the lower right of the cover: capitals only, one line. */
export const CUSTOM_NAME_MAX = 12;

const LETTERS = 'A-ZÇĞİÖŞÜÂÎÛ0-9';
const NOT_ALLOWED = new RegExp(`[^${LETTERS} .&'-]`, 'g');
const VALID = new RegExp(`^(?=.*[${LETTERS}])[${LETTERS} .&'-]+$`);

/** What the customer is typing: capitals (Turkish i → İ, English i → I), without characters that cannot be printed. */
export function typedCustomName(value: string, english = false): string {
  return value.replace(/’/g, "'").toLocaleUpperCase(english ? 'en' : 'tr').replace(NOT_ALLOWED, '').replace(/\s+/g, ' ').trimStart().slice(0, CUSTOM_NAME_MAX);
}

/** The finished name, or undefined when nothing printable was typed. */
export function customNameOf(value: string, english = false): string | undefined {
  const name = typedCustomName(value, english).trim();
  return VALID.test(name) ? name : undefined;
}

export const customNameSchema = z
  .string({ error: 'İsim geçersiz.' })
  .trim()
  .max(CUSTOM_NAME_MAX, `İsim en fazla ${CUSTOM_NAME_MAX} karakter olabilir.`)
  .regex(VALID, 'İsimde yalnızca büyük harf, rakam, boşluk ve . & \' - kullanılabilir.');

/** "Gece Siyahı · Mor çekecek · İsim: AYŞE" */
export const withCustomName = (variant: string, name: string | null | undefined): string => (name ? `${variant} · İsim: ${name}` : variant);
