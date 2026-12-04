import { z } from 'zod';

/**
 * Editable site texts ("içerik"). Each field has a stable key, a Turkish label for
 * the admin panel and a default (the text the static build ships with).
 *
 * How it reaches the page: Astro renders the default and marks the element with
 * data-content="<key>" (inner text) or data-content-attr="<attr>=<template>"
 * (an attribute, with {key} placeholders). The Worker replaces them with the
 * saved values while serving the HTML (HTMLRewriter), so changes are live
 * without a rebuild and search engines see the real text.
 *
 * Formatting in text fields: a new line becomes a line break, **x** becomes bold.
 * Nothing else is interpreted; all text is HTML-escaped.
 */

export type ContentKind = 'text' | 'multiline' | 'url' | 'email' | 'faq';

export interface ContentField {
  key: string;
  label: string;
  group: string;
  kind: ContentKind;
  maxLength: number;
  default: string;
  help?: string;
}

export interface FaqItem {
  q: string;
  a: string;
}

const DEFAULT_FAQ: FaqItem[] = [
  { q: 'Ön sipariş ne demek, ürünüm ne zaman kargoya verilir?', a: 'Ön siparişli renklerde ürün siparişinden sonra hazırlanır. Tahmini kargo süresi ürünün yanında, ödeme sayfasında ve sipariş onayı e-postasında yazar. Kargoya verdiğimiz gün takip numarasını e-postayla göndeririz.' },
  { q: 'Hangi ödeme yöntemlerini kabul ediyorsunuz?', a: 'Kredi kartı ve banka kartıyla ödeme alıyoruz. Ödeme, lisanslı ödeme kuruluşunun güvenli sayfasında yapılır; kart bilgilerin bize ulaşmaz ve saklanmaz.' },
  { q: 'Fiyatlara KDV dahil mi? Fatura alabilir miyim?', a: 'Tüm fiyatlara KDV dahildir. Ödeme sırasında bireysel ya da kurumsal fatura bilgilerini girebilirsin; faturan sipariş kargoya verildiğinde e-posta adresine gönderilir.' },
  { q: 'Kargo ücreti ne kadar?', a: 'Güncel kargo ücreti sepet ve ödeme sayfasında, ödemeden önce gösterilir.' },
  { q: 'Siparişimi nasıl takip ederim?', a: 'Sipariş Takip sayfasına sipariş numaranı (BDX-2026-000123 gibi) ve siparişte kullandığın e-posta adresini girerek durumunu görebilirsin.' },
  { q: 'İade edebilir miyim?', a: 'Ürünü teslim aldıktan sonra 14 gün içinde gerekçe göstermeden cayma hakkını kullanabilirsin. Ayrıntılar İade ve Değişim sayfasında.' },
  { q: 'Siparişimi iptal edebilir miyim?', a: 'Siparişin kargoya verilmediyse sipariş numaranla bize yaz; iptal edip ödemenin tamamını iade ederiz.' },
  { q: 'Kurumsal / toplu alım yapıyor musunuz?', a: 'Evet. Adet ve teslim tarihi bilgisiyle İletişim formundan yazarsan teklif hazırlarız.' },
];

const f = (group: string, key: string, label: string, def: string, kind: ContentKind = 'text', maxLength = 160, help?: string): ContentField => ({
  key,
  label,
  group,
  kind,
  maxLength,
  default: def,
  ...(help ? { help } : {}),
});

export const CONTENT_FIELDS: readonly ContentField[] = [
  f('SEO (ana sayfa)', 'seo.home.title', 'Sayfa başlığı (sekme ve Google)', 'BINDEX — Her şey, tek fermuarda. Premium deri organizer', 'text', 70, 'Google’da en fazla ~60 karakter görünür.'),
  f('SEO (ana sayfa)', 'seo.home.description', 'Açıklama (Google sonuçları)', 'BINDEX: laptop, tablet, belgeler ve kablolar için Saffiano dokulu premium deri organizer. 16 inç uyum, 6 bölme, 780 g. Gece Siyahı, Bordo ve Orman Yeşili.', 'multiline', 200, 'Google’da ~155 karakter görünür.'),
  f('SEO (ana sayfa)', 'seo.home.shareTitle', 'Paylaşım başlığı (WhatsApp, sosyal medya)', 'BINDEX — Her şey, tek fermuarda.', 'text', 90),
  f('SEO (ana sayfa)', 'seo.home.shareDescription', 'Paylaşım açıklaması', 'Laptop, tablet, belgeler ve kablolar için tasarlanmış premium deri organizer. Saffiano dokulu deri, kusursuz düzen.', 'multiline', 200),

  f('Giriş (hero)', 'hero.eyebrow', 'Üst etiket', 'Yeni', 'text', 30),
  f('Giriş (hero)', 'hero.lead', 'Slogan', 'Her şey, tek fermuarda.', 'text', 80),
  f('Giriş (hero)', 'hero.body', 'Açıklama', 'Laptop, tablet, belgeler ve kablolar için tasarlanmış premium organizer. Saffiano dokulu deri, kusursuz düzen.', 'multiline', 240),
  f('Giriş (hero)', 'intro.text', 'Tanıtım paragrafı (kaydırınca dolan yazı)', 'Laptop bir yerde, şarj aleti başka yerde, belgeler çantanın dibinde. BINDEX hepsini tek, zarif bir kılıfta topluyor.', 'multiline', 260),

  f('3D inceleme', 'showroom.cap1.eyebrow', '1. başlık üst etiket', '360° tasarım', 'text', 40),
  f('3D inceleme', 'showroom.cap1.title', '1. başlık', 'Her açıdan\nkusursuz.', 'multiline', 60),
  f('3D inceleme', 'showroom.cap2.eyebrow', '2. başlık üst etiket', 'Çift yönlü fermuar', 'text', 40),
  f('3D inceleme', 'showroom.cap2.title', '2. başlık', 'Üç kenardan\naçılır.', 'multiline', 60),
  f('3D inceleme', 'showroom.cap3.eyebrow', '3. başlık üst etiket', '4,4 cm', 'text', 40),
  f('3D inceleme', 'showroom.cap3.title', '3. başlık', 'İnce profil.\nHer çantaya sığar.', 'multiline', 60),

  f('Düzen', 'order.eyebrow', 'Üst etiket', 'Düzen', 'text', 30),
  f('Düzen', 'order.title', 'Başlık', 'Her şeyin\nyeri belli.', 'multiline', 60),
  f('Düzen', 'order.body', 'Açıklama', 'Altı ayrı bölme, her eşya için özel bir yer. Fermuarı aç, aradığın şey **tam önünde**.', 'multiline', 240),
  f('Düzen', 'order.item1.name', '1. bölme adı', 'Laptop bölmesi', 'text', 40),
  f('Düzen', 'order.item1.meta', '1. bölme ölçü', `16"'ya kadar`, 'text', 20),
  f('Düzen', 'order.item2.name', '2. bölme adı', 'Tablet cebi', 'text', 40),
  f('Düzen', 'order.item2.meta', '2. bölme ölçü', '13"', 'text', 20),
  f('Düzen', 'order.item3.name', '3. bölme adı', 'Belge cebi', 'text', 40),
  f('Düzen', 'order.item3.meta', '3. bölme ölçü', 'A4', 'text', 20),
  f('Düzen', 'order.item4.name', '4. bölme adı', 'Kablo & kalem', 'text', 40),
  f('Düzen', 'order.item4.meta', '4. bölme ölçü', '3 yuva', 'text', 20),

  f('Malzeme', 'material.eyebrow', 'Üst etiket', 'Malzeme', 'text', 30),
  f('Malzeme', 'material.title', 'Başlık', 'Saffiano deri.\nZamansız.', 'multiline', 60),
  f('Malzeme', 'material.body', 'Açıklama', 'Çizilmeye dayanıklı çapraz dokulu deri, el dikişli kenarlar. Yıllar geçtikçe daha da güzelleşir.', 'multiline', 240),

  f('Koruma', 'protection.eyebrow', 'Üst etiket', 'Koruma', 'text', 30),
  f('Koruma', 'protection.title', 'Başlık', 'Laptopun\ngüvende.', 'multiline', 60),
  f('Koruma', 'protection.body', 'Açıklama', 'Yüksek yoğunluklu iç dolgu darbeleri emer, mikrofiber astar ekranı çizilmeye karşı korur. Çift yönlü fermuar her iki taraftan da kolayca açılır.', 'multiline', 280),

  f('Detaylar', 'details.eyebrow', 'Üst etiket', 'Detaylar', 'text', 30),
  f('Detaylar', 'details.title', 'Başlık', 'İnce profil.\nBüyük kapasite.', 'multiline', 60),
  f('Detaylar', 'details.stat1.label', '1. özellik etiketi', 'Laptop uyumu', 'text', 30),
  f('Detaylar', 'details.stat1.text', '1. özellik açıklaması', '13", 14" ve 16" laptoplara tam oturur.', 'multiline', 140),
  f('Detaylar', 'details.stat2.label', '2. özellik etiketi', 'Bölme', 'text', 30),
  f('Detaylar', 'details.stat2.text', '2. özellik açıklaması', 'Laptop, tablet, belge, kablo, kalem ve kartlar için ayrı yerler.', 'multiline', 140),
  f('Detaylar', 'details.stat3.label', '3. özellik etiketi', 'Ağırlık', 'text', 30),
  f('Detaylar', 'details.stat3.text', '3. özellik açıklaması', 'Tüm gün taşıyabileceğin kadar hafif, yıllarca dayanacak kadar sağlam.', 'multiline', 140),

  f('Renkler', 'colors.eyebrow', 'Üst etiket', 'Renkler', 'text', 30),
  f('Renkler', 'colors.title', 'Başlık', 'Üç renk. Tek karakter.', 'text', 60),
  f('Renkler', 'colors.body', 'Açıklama', 'Her biri aynı özenle, aynı deriden. Tek fark, senin tarzın.', 'multiline', 200),
  f('Renkler', 'colors.black.desc', 'Gece Siyahı açıklaması', 'Sarı fermuar detayıyla.', 'text', 60),
  f('Renkler', 'colors.red.desc', 'Bordo açıklaması', 'Cesur ve zamansız.', 'text', 60),
  f('Renkler', 'colors.green.desc', 'Orman Yeşili açıklaması', 'Sakin, derin, asil.', 'text', 60),

  f('Kapanış', 'closing.title', 'Başlık', 'Düzen, artık\ntaşınabilir.', 'multiline', 60),
  f('Kapanış', 'closing.priceTemplate', 'Fiyat cümlesi', '{price} başlayan fiyatlarla. Fuara özel ön sipariş fırsatıyla.', 'text', 160, '{price} yerine en düşük fiyat yazılır (ör. ₺3.499’dan).'),

  f('Alt bilgi ve iletişim', 'footer.tagline', 'Alt bilgi sloganı', 'Her şey, tek fermuarda.', 'text', 60),
  f('Alt bilgi ve iletişim', 'footer.desc', 'Alt bilgi açıklaması', 'Laptop, tablet ve belgeler için premium organizer.', 'text', 120),
  f('Alt bilgi ve iletişim', 'contact.email', 'İletişim e-postası', 'hello@bindex.com', 'email', 120),
  f('Alt bilgi ve iletişim', 'contact.instagram', 'Instagram bağlantısı', '#contact', 'url', 200, 'https:// ile başlayan tam adres. Boş bırakmak için #contact yazın.'),
  f('Alt bilgi ve iletişim', 'contact.linkedin', 'LinkedIn bağlantısı', '#contact', 'url', 200),
  f('Alt bilgi ve iletişim', 'fair.location', 'Fuar yeri', 'Hol 3 · Stand B12', 'text', 60),
  f('Alt bilgi ve iletişim', 'fair.dates', 'Fuar tarihleri', '14–17 Kasım 2026', 'text', 60),
  f('Alt bilgi ve iletişim', 'contact.lead', 'İletişim sayfası açıklaması', 'Siparişin, kurumsal alım ya da ürün hakkında sorun için formu doldur; genellikle bir iş günü içinde dönüyoruz.', 'multiline', 300),

  f('SSS', 'faq.items', 'Sıkça sorulan sorular', JSON.stringify(DEFAULT_FAQ), 'faq', 20_000),
];

export const CONTENT_KEYS: ReadonlySet<string> = new Set(CONTENT_FIELDS.map((c) => c.key));
const BY_KEY = new Map(CONTENT_FIELDS.map((c) => [c.key, c]));

export const contentField = (key: string): ContentField | undefined => BY_KEY.get(key);

/** Default value of a field. Throws for unknown keys so a typo in a page fails the build. */
export function contentDefault(key: string): string {
  const field = BY_KEY.get(key);
  if (!field) throw new Error(`unknown content key "${key}"`);
  return field.default;
}

export const CONTENT_DEFAULTS: Readonly<Record<string, string>> = Object.fromEntries(CONTENT_FIELDS.map((c) => [c.key, c.default]));

const escapeHtml = (s: string): string =>
  s.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch] ?? ch);

/** Text field → safe inline HTML: escaped, **bold** and line breaks. */
export function contentHtml(value: string): string {
  return escapeHtml(value)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\r?\n/g, '<br>');
}

/** Fills an attribute template such as "mailto:{contact.email}" from `values`. */
export function fillTemplate(template: string, values: Readonly<Record<string, string>>): string {
  return template.replace(/\{([a-z0-9.]+)\}/gi, (m, key: string) => values[key] ?? CONTENT_DEFAULTS[key] ?? m);
}

export function parseFaq(value: string): FaqItem[] {
  try {
    const parsed = faqSchema.safeParse(JSON.parse(value));
    return parsed.success ? parsed.data : [];
  } catch {
    return [];
  }
}

/** FAQ list → the markup used on /sss. */
export function faqHtml(items: readonly FaqItem[]): string {
  return items.map((i) => `<details><summary>${escapeHtml(i.q)}</summary><p class="bx-faq__a">${contentHtml(i.a)}</p></details>`).join('');
}

// ---------------------------------------------------------------------------
// Validation (admin saves)
// ---------------------------------------------------------------------------

export const faqSchema = z
  .array(
    z.object({
      q: z.string().trim().min(3, 'Soru en az 3 karakter olmalı.').max(200, 'Soru en fazla 200 karakter.'),
      a: z.string().trim().min(3, 'Cevap en az 3 karakter olmalı.').max(2000, 'Cevap en fazla 2000 karakter.'),
    }),
  )
  .max(40, 'En fazla 40 soru eklenebilir.');

/** Checks one value against its field. Returns a Turkish error message or null. */
export function validateContent(field: ContentField, value: string): string | null {
  if (value.length > field.maxLength) return `En fazla ${field.maxLength} karakter olabilir.`;
  switch (field.kind) {
    case 'text':
      if (/\r?\n/.test(value)) return 'Bu alan tek satır olmalı.';
      return value.trim() ? null : 'Bu alan boş bırakılamaz.';
    case 'multiline':
      return value.trim() ? null : 'Bu alan boş bırakılamaz.';
    case 'email':
      return z.email().safeParse(value.trim()).success ? null : 'Geçerli bir e-posta adresi girin.';
    case 'url':
      return value === '#contact' || /^https:\/\/[^\s"'<>]+$/.test(value) ? null : 'https:// ile başlayan bir adres girin (ya da #contact).';
    case 'faq': {
      try {
        const parsed = faqSchema.safeParse(JSON.parse(value));
        return parsed.success ? null : (parsed.error.issues[0]?.message ?? 'Geçersiz liste.');
      } catch {
        return 'Geçersiz liste.';
      }
    }
  }
}

/** PUT /api/admin/content body: only the keys being changed. */
export const contentUpdateSchema = z
  .record(z.string(), z.string({ error: 'Metin olmalı.' }))
  .superRefine((values, ctx) => {
    for (const [key, value] of Object.entries(values)) {
      const field = BY_KEY.get(key);
      if (!field) {
        ctx.addIssue({ code: 'custom', path: [key], message: 'Bilinmeyen içerik alanı.' });
        continue;
      }
      const error = validateContent(field, value);
      if (error) ctx.addIssue({ code: 'custom', path: [key], message: error });
    }
  });

/** What the admin panel gets: the field definitions with the current values. */
export interface AdminContentField extends ContentField {
  value: string;
  updatedAt: number | null;
  updatedBy: string | null;
}
