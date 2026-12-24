import { z } from 'zod';
import { isValidDistrict, isValidProvince } from './tr-locations';
import { isValidTckn, isValidVkn, normalizeTrPhone } from './validators';
import { ORDER_STATUSES } from './order-status';
import { customNameSchema } from './custom-name';

/**
 * Zod schemas shared by the browser (instant field errors) and the API
 * (authoritative validation). Messages are Turkish and shown to customers.
 */

export const MAX_QTY_PER_LINE = 10;
export const MAX_LINES = 6;

const text = (label: string, min: number, max: number) =>
  z
    .string({ error: `${label} zorunlu.` })
    .trim()
    .min(min, min <= 1 ? `${label} zorunlu.` : `${label} en az ${min} karakter olmalı.`)
    .max(max, `${label} en fazla ${max} karakter olabilir.`);

export const skuSchema = z.string().regex(/^BDX-[A-Z]{3}-[A-Z]{3}$/, 'Geçersiz ürün kodu.');

export const emailSchema = z
  .string({ error: 'E-posta zorunlu.' })
  .trim()
  .toLowerCase()
  .max(254, 'E-posta çok uzun.')
  .pipe(z.email('Geçerli bir e-posta adresi girin.'));

export const phoneSchema = z
  .string({ error: 'Telefon zorunlu.' })
  .trim()
  .min(1, 'Telefon zorunlu.')
  .transform((v, ctx) => {
    const normalized = normalizeTrPhone(v);
    if (!normalized) {
      ctx.addIssue({ code: 'custom', message: 'Geçerli bir cep telefonu girin (05XX XXX XX XX).' });
      return z.NEVER;
    }
    return normalized;
  });

export const postalCodeSchema = z
  .string()
  .trim()
  .regex(/^(\d{5})?$/, 'Posta kodu 5 haneli olmalı.')
  .optional()
  .transform((v) => (v ? v : undefined));

export const addressSchema = z
  .object({
    city: text('İl', 1, 40),
    district: text('İlçe', 1, 60),
    addressLine: text('Açık adres', 10, 300),
    postalCode: postalCodeSchema,
  })
  .superRefine((a, ctx) => {
    if (!isValidProvince(a.city)) {
      ctx.addIssue({ code: 'custom', path: ['city'], message: 'Listeden bir il seçin.' });
    } else if (!isValidDistrict(a.city, a.district)) {
      ctx.addIssue({ code: 'custom', path: ['district'], message: 'Listeden bir ilçe seçin.' });
    }
  });
export type Address = z.infer<typeof addressSchema>;

export const contactSchema = z.object({
  firstName: text('Ad', 1, 60),
  lastName: text('Soyad', 1, 60),
  email: emailSchema,
  phone: phoneSchema,
});

const individualBilling = z.object({
  type: z.literal('individual'),
  fullName: text('Ad soyad', 3, 120),
  tckn: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? v : undefined))
    .refine((v) => v === undefined || isValidTckn(v), 'Geçerli bir T.C. kimlik numarası girin.'),
});

const corporateBilling = z.object({
  type: z.literal('corporate'),
  companyName: text('Firma unvanı', 2, 200),
  taxOffice: text('Vergi dairesi', 2, 80),
  taxNumber: z
    .string({ error: 'Vergi numarası zorunlu.' })
    .trim()
    .regex(/^\d{10}$/, 'Vergi numarası 10 haneli olmalı.')
    .refine(isValidVkn, 'Geçerli bir vergi numarası girin.'),
});

export const billingSchema = z.discriminatedUnion('type', [individualBilling, corporateBilling], {
  error: 'Fatura tipini seçin.',
});
export type Billing = z.infer<typeof billingSchema>;

export const cartItemSchema = z.object({
  sku: skuSchema,
  qty: z
    .number({ error: 'Adet geçersiz.' })
    .int('Adet geçersiz.')
    .min(1, 'Adet en az 1 olmalı.')
    .max(MAX_QTY_PER_LINE, `Tek seferde en fazla ${MAX_QTY_PER_LINE} adet alınabilir.`),
  customName: customNameSchema.optional(),
});

export const cartItemsSchema = z
  .array(cartItemSchema)
  .min(1, 'Sepetiniz boş.')
  .max(MAX_LINES, 'Sepette çok fazla ürün var.')
  .refine((items) => new Set(items.map((i) => `${i.sku}|${i.customName ?? ''}`)).size === items.length, 'Sepette tekrarlanan ürün var.');

const mustAccept = (message: string) => z.literal(true, { error: message });

export const checkoutSchema = z
  .object({
    items: cartItemsSchema,
    contact: contactSchema,
    shippingAddress: addressSchema,
    billing: billingSchema,
    billingSameAsShipping: z.boolean(),
    billingAddress: z.unknown().optional(),
    consents: z.object({
      distanceSales: mustAccept('Ön Bilgilendirme Formu ve Mesafeli Satış Sözleşmesi onayı zorunlu.'),
      kvkk: mustAccept('KVKK Aydınlatma Metni onayı zorunlu.'),
      marketing: z.boolean().default(false),
    }),
    turnstileToken: z.string().min(1, 'Lütfen robot doğrulamasını tamamlayın.').max(4096),
  })
  .transform((v, ctx) => {
    if (v.billingSameAsShipping) return { ...v, billingAddress: v.shippingAddress };
    const parsed = addressSchema.safeParse(v.billingAddress ?? {});
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        ctx.addIssue({ code: 'custom', path: ['billingAddress', ...issue.path.map(String)], message: issue.message });
      }
      return z.NEVER;
    }
    return { ...v, billingAddress: parsed.data };
  });
export type CheckoutInput = z.input<typeof checkoutSchema>;
export type CheckoutData = z.output<typeof checkoutSchema>;

export const quoteRequestSchema = z.object({ items: cartItemsSchema });

export const publicOrderNoSchema = z
  .string({ error: 'Sipariş numarası zorunlu.' })
  .trim()
  .toUpperCase()
  .regex(/^BDX-\d{4}-\d{6}$/, 'Sipariş numarası BDX-2026-000123 biçiminde olmalı.');

export const trackOrderSchema = z.object({
  publicNo: publicOrderNoSchema,
  email: emailSchema,
});

export const orderResultSchema = z.object({
  publicNo: publicOrderNoSchema,
  token: z.string().regex(/^[A-Za-z0-9_-]{32,64}$/, 'Geçersiz bağlantı.'),
});

export const contactMessageSchema = z.object({
  name: text('Ad soyad', 2, 120),
  email: emailSchema,
  subject: text('Konu', 2, 150),
  message: text('Mesaj', 10, 4000),
  turnstileToken: z.string().min(1, 'Lütfen robot doğrulamasını tamamlayın.').max(4096),
});

/** Content keys of the questions visitors vote on; a vote names its question by position (1–3). */
export const VOTE_QUESTIONS = ['vote.q1', 'vote.q2', 'vote.q3'] as const;

export const voteSchema = z.object({
  question: z.number().int().min(1).max(VOTE_QUESTIONS.length),
  /** Random id made by the browser, so that everyone has one vote per question. */
  voter: z.uuid(),
  yes: z.boolean(),
});

export interface VotesResponse {
  questions: { id: string; yes: number; no: number }[];
}

// ---------------------------------------------------------------------------
// Settings & admin
// ---------------------------------------------------------------------------

const kurus = (label: string) =>
  z.number({ error: `${label} geçersiz.` }).int(`${label} kuruş cinsinden tam sayı olmalı.`).min(0, `${label} negatif olamaz.`);

export const carrierSchema = z.object({
  id: z.string().trim().regex(/^[a-z0-9-]{2,40}$/, 'Kimlik küçük harf, rakam ve tire içerebilir.'),
  name: text('Firma adı', 2, 60),
  trackingUrlTemplate: z
    .string()
    .trim()
    .url('Geçerli bir URL girin.')
    .refine((u) => u.startsWith('https://'), 'URL https:// ile başlamalı.')
    .refine((u) => u.includes('{trackingNumber}'), 'URL {trackingNumber} yer tutucusunu içermeli.'),
});
export type Carrier = z.infer<typeof carrierSchema>;

export const settingsSchema = z.object({
  vatRateBp: z.number().int().min(0, 'KDV oranı negatif olamaz.').max(10_000, 'KDV oranı %100’ü geçemez.'),
  shippingFeeKurus: kurus('Kargo ücreti'),
  freeShippingThresholdKurus: kurus('Ücretsiz kargo eşiği').positive('Eşik sıfırdan büyük olmalı.').nullable(),
  carriers: z
    .array(carrierSchema)
    .max(20)
    .refine((cs) => new Set(cs.map((c) => c.id)).size === cs.length, 'Kargo firması kimlikleri benzersiz olmalı.'),
});
export type Settings = z.infer<typeof settingsSchema>;

export const DEFAULT_SETTINGS: Settings = {
  vatRateBp: 2000,
  shippingFeeKurus: 0,
  freeShippingThresholdKurus: null,
  carriers: [],
};

export const STOCK_MODES = ['in_stock', 'preorder', 'unavailable'] as const;
export type StockMode = (typeof STOCK_MODES)[number];

export const variantUpdateSchema = z.object({
  priceKurus: kurus('Fiyat').positive('Fiyat sıfırdan büyük olmalı.'),
  stockQty: z.number().int('Stok tam sayı olmalı.').min(0, 'Stok negatif olamaz.').max(1_000_000),
  stockMode: z.enum(STOCK_MODES, { error: 'Stok modunu seçin.' }),
  preorderEtaText: z
    .string()
    .trim()
    .max(120, 'Tahmini kargo metni en fazla 120 karakter.')
    .nullable()
    .transform((v) => (v ? v : null)),
  active: z.boolean(),
});

export const orderListQuerySchema = z.object({
  status: z.enum(ORDER_STATUSES).optional(),
  q: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(5).max(100).default(25),
});

export const statusChangeSchema = z.object({
  to: z.enum(ORDER_STATUSES),
  note: z.string().trim().max(500).optional(),
});

export const shipmentSchema = z.object({
  carrierId: z.string().trim().min(1, 'Kargo firmasını seçin.'),
  trackingNumber: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9-]{4,40}$/, 'Takip numarası 4–40 karakter, harf/rakam/tire olmalı.'),
});

export const refundSchema = z.object({
  amountKurus: kurus('İade tutarı').positive('İade tutarı sıfırdan büyük olmalı.'),
  note: z.string().trim().max(500).optional(),
  /**
   * Delivered orders only (a return): put the returned items back in stock.
   * Cancelled orders were already restocked when they were cancelled.
   */
  restock: z.boolean().optional(),
});

// ---------------------------------------------------------------------------
// Error shape
// ---------------------------------------------------------------------------

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    /** Field path ("contact.email") → Turkish message. */
    fields?: Record<string, string>;
  };
}

/** Flattens Zod issues into { "contact.email": "…" } — first message per field wins. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.map(String).join('.') || '_';
    out[key] ??= issue.message;
  }
  return out;
}
