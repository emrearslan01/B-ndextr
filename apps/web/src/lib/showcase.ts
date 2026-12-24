/**
 * Showcase build (`pnpm build:showcase`): the site without the shop behind it, as the
 * payment provider wants to see it: product, price, legal texts and seller details,
 * but no cart, orders or votes, which need the API.
 * integrations/showcase.ts leaves out the pages for ordering.
 */
export const SHOWCASE = import.meta.env.MODE === 'showcase';

/** Price on the showcase build; the shop itself reads it from the database (apps/api/seed/seed.sql). */
export const SHOWCASE_PRICE_KURUS = 349_900;
