/**
 * Showcase build (`pnpm build:showcase`): the site without the shop behind it, as the
 * payment provider wants to see it: product, price, legal texts and seller details,
 * cart and checkout form, but no orders and payments, which need the shop API.
 * Votes work (apps/api/src/votes-only.ts). integrations/showcase.ts leaves out the pages after an order.
 */
export const SHOWCASE = import.meta.env.MODE === 'showcase';

/** Price on the showcase build; the shop itself reads it from the database (apps/api/seed/seed.sql). */
export const SHOWCASE_PRICE_KURUS = 349_900;
