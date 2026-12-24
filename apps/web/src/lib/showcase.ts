/**
 * Showcase build (`pnpm build:showcase`): the site without the shop behind it.
 * No cart, price, order button or contact form, and no FAQ or legal links.
 * integrations/showcase.ts leaves out the pages that need them.
 */
export const SHOWCASE = import.meta.env.MODE === 'showcase';
