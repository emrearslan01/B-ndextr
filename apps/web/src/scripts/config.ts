// ==========================================================================
// BINDEX — site configuration
// Everything you'd normally want to change on the landing page lives here.
// Prices and stock are NOT configured here: they come from /api/products.
// ==========================================================================

/** Live URL of the site. Used for the footer QR code and the footer link. */
export const SITE_URL = 'https://bindextr.com/';

/** Text shown next to the footer QR link (defaults to the host of SITE_URL). */
export const SITE_LABEL = new URL(SITE_URL).host;

/** Brand accent. Mirrored in css/style.css (--accent); set here to override at runtime. */
export const ACCENT = '#8A6B3E';

/** Texts/links that the page fills in from config ([data-config="..."]). */
export const CONTENT = {
  /**
   * Closing section price line. {price} is replaced with the lowest variant price
   * from the API (e.g. "₺3.499'dan"); if the API is unreachable the static text
   * in the HTML stays.
   */
  priceTemplate: '{price} başlayan fiyatlarla. Fuara özel ön sipariş fırsatıyla.',
  email: 'hello@bindex.com',
  instagram: '#contact', // e.g. 'https://instagram.com/bindex'
  linkedin: '#contact', // e.g. 'https://www.linkedin.com/company/bindex'
  fairLocation: 'Hol 3 · Stand B12',
  fairDates: '14–17 Kasım 2026',
};

export interface LeatherColor {
  id: string;
  name: string;
  /** sRGB hex used for the 3D leather material */
  leather: number;
  /** sRGB hex used for the zipper tape */
  band: number;
  /** CSS colour for the swatch button */
  swatch: string;
  /** horizontal position (0–100 %) of this colour in the product photo (no-WebGL fallback) */
  photoX: number;
}

export interface PullColor {
  id: string;
  name: string;
  hex: number;
  swatch: string;
}

/**
 * Leather colours for the 3D configurator. `id` must match the `color` column of
 * the variants table (see apps/api/seed/seed.sql).
 */
export const COLORS: readonly LeatherColor[] = [
  { id: 'black', name: 'Gece Siyahı', leather: 0x1e1e20, band: 0x111112, swatch: '#1C1C1E', photoX: 0 },
  { id: 'red', name: 'Bordo', leather: 0x7a1216, band: 0x3e0a0c, swatch: '#8E1B1F', photoX: 50 },
  { id: 'green', name: 'Orman Yeşili', leather: 0x16392a, band: 0x0c2017, swatch: '#1F4A33', photoX: 100 },
];

/** Zipper pull colours for the 3D configurator. `id` matches variants.pull. */
export const PULLS: readonly PullColor[] = [
  { id: 'gold', name: 'Sarı', hex: 0xe9b21b, swatch: '#E9B21B' },
  { id: 'black', name: 'Siyah', hex: 0x1c1c1e, swatch: '#1C1C1E' },
];

/** Initial configurator selection. */
export const DEFAULT_SELECTION = { color: 'black', pull: 'gold' };

/** 3D scene tuning. */
export const SHOWROOM = {
  threeSrc: '/vendor/three.min.js',
  // Optional: path to a real .glb model (see README → "Gerçek 3D model").
  // When null, the procedural leather case is used.
  modelUrl: null as string | null,
  maxPixelRatio: 2,
  shadowMapDesktop: 2048,
  shadowMapMobile: 1024,
};
