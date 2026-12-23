/** Page language, set by the server-rendered <html lang>. */
export const isEn = document.documentElement.lang === 'en';
export const t = (tr: string, en: string): string => (isEn ? en : tr);
