// ==========================================================================
// BINDEX — product options shown in the 3D configurator
// Prices and stock are NOT configured here: they come from /api/products.
// ==========================================================================

export interface LeatherColor {
  /** Must match the `color` column of the variants table (apps/api/seed/seed.sql). */
  id: string;
  name: string;
  nameEn: string;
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
  /** Must match variants.pull. */
  id: string;
  name: string;
  nameEn: string;
  hex: number;
  swatch: string;
}

export const COLORS: readonly LeatherColor[] = [
  { id: 'black', name: 'Gece Siyahı', nameEn: 'Midnight Black', leather: 0x1e1e20, band: 0x111112, swatch: '#1C1C1E', photoX: 0 },
  { id: 'red', name: 'Bordo', nameEn: 'Burgundy', leather: 0x7a1216, band: 0x3e0a0c, swatch: '#8E1B1F', photoX: 50 },
  { id: 'green', name: 'Orman Yeşili', nameEn: 'Forest Green', leather: 0x16392a, band: 0x0c2017, swatch: '#1F4A33', photoX: 100 },
];

export const PULLS: readonly PullColor[] = [
  { id: 'gold', name: 'Sarı', nameEn: 'Yellow', hex: 0xf7d11e, swatch: '#FFE100' },
  { id: 'purple', name: 'Mor', nameEn: 'Purple', hex: 0xb012d6, swatch: '#D50DFF' },
  { id: 'green', name: 'Yeşil', nameEn: 'Green', hex: 0x08b81a, swatch: '#00E000' },
  { id: 'blue', name: 'Mavi', nameEn: 'Blue', hex: 0x004bc4, swatch: '#004BC4' },
  { id: 'red', name: 'Kırmızı', nameEn: 'Red', hex: 0xe01620, swatch: '#ED1C24' },
];

/** Initial configurator selection. */
export const DEFAULT_SELECTION = { color: 'black', pull: 'gold' };

/** 3D scene tuning. */
export const SHOWROOM = {
  threeSrc: '/vendor/three.min.js',
  maxPixelRatio: 2,
};
