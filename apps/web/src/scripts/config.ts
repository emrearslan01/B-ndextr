// ==========================================================================
// BINDEX — product options shown in the 3D configurator
// Prices and stock are NOT configured here: they come from /api/products.
// ==========================================================================

/** The binder comes in one colour. */
export interface CoverColor {
  /** Must match the `color` column of the variants table (apps/api/seed/seed.sql). */
  id: string;
  name: string;
  nameEn: string;
}

export interface PullColor {
  /** Must match variants.pull. */
  id: string;
  name: string;
  nameEn: string;
  hex: number;
  swatch: string;
}

export const COVER: CoverColor = { id: 'black', name: 'Gece Siyahı', nameEn: 'Midnight Black' };

export const PULLS: readonly PullColor[] = [
  { id: 'gold', name: 'Sarı', nameEn: 'Yellow', hex: 0xf7d11e, swatch: '#FFE100' },
  { id: 'purple', name: 'Mor', nameEn: 'Purple', hex: 0xb012d6, swatch: '#D50DFF' },
  { id: 'green', name: 'Yeşil', nameEn: 'Green', hex: 0x08b81a, swatch: '#00E000' },
  { id: 'blue', name: 'Mavi', nameEn: 'Blue', hex: 0x004bc4, swatch: '#004BC4' },
  { id: 'red', name: 'Kırmızı', nameEn: 'Red', hex: 0xe01620, swatch: '#ED1C24' },
];

/** Initial configurator selection. */
export const DEFAULT_SELECTION = { color: COVER.id, pull: 'gold' };

/** 3D scene tuning. */
export const SHOWROOM = {
  threeSrc: '/vendor/three.min.js',
  /** Drawn at twice the CSS size (1x on devices that cannot keep up): the fine leather weave shimmers at 1x, and more than 2x is wasted work. */
  pixelRatio: 2,
};
