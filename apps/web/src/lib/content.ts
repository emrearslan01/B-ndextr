import { contentDefault, contentHtml, faqHtml, parseFaq } from '@bindex/shared';

/**
 * Build-time defaults for editable site texts. Elements rendered with these are
 * marked data-content="key" so the Worker can swap in the text saved in the
 * admin panel (see apps/api/src/site.ts). Unknown keys fail the build.
 */
export const html = (key: string): string => contentHtml(contentDefault(key));
export const text = (key: string): string => contentDefault(key);
export const faq = (key: string): string => faqHtml(parseFaq(contentDefault(key)));
