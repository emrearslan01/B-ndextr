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
  { q: 'Ön sipariş ne demek, ürünüm ne zaman kargoya verilir?', a: 'Ön siparişte ürün siparişinden sonra hazırlanır. Tahmini kargo süresi ürünün yanında, ödeme sayfasında ve sipariş onayı e-postasında yazar. Kargoya verdiğimiz gün takip numarasını e-postayla göndeririz.' },
  { q: 'Hangi ödeme yöntemlerini kabul ediyorsunuz?', a: 'Kredi kartı ve banka kartıyla ödeme alıyoruz. Ödeme, lisanslı ödeme kuruluşunun güvenli sayfasında yapılır; kart bilgilerin bize ulaşmaz ve saklanmaz.' },
  { q: 'Fiyatlara KDV dahil mi? Fatura alabilir miyim?', a: 'Tüm fiyatlara KDV dahildir. Ödeme sırasında bireysel ya da kurumsal fatura bilgilerini girebilirsin; faturan sipariş kargoya verildiğinde e-posta adresine gönderilir.' },
  { q: 'Kargo ücreti ne kadar?', a: 'Güncel kargo ücreti sepet ve ödeme sayfasında, ödemeden önce gösterilir.' },
  { q: 'İade edebilir miyim?', a: 'Ürünü teslim aldıktan sonra 14 gün içinde gerekçe göstermeden cayma hakkını kullanabilirsin. Üstüne isim yazılan ürünler kişiye özel hazırlandığı için bu hakkın dışında kalabilir. Ayrıntılar Teslimat, İade ve Değişim sayfasında.' },
  { q: 'İade kargo ücretini kim öder?', a: 'Anlaşmalı kargo firmamızla gönderdiğin iadelerde kargo ücreti ödemezsin. Kusurlu, hasarlı veya yanlış gelen ürünlerde iade ve değişim masrafı her zaman bize aittir.' },
  { q: 'Ürünüm kusurlu çıkarsa ne olur?', a: 'Sipariş numaranla bize yaz. Fermuar, dikiş, sayfa veya kaplamadaki üretim kusurlarında ücret iadesi, değişim, ücretsiz onarım ya da indirim isteyebilirsin. Ayrıntılar Teslimat, İade ve Değişim sayfasında.' },
  { q: 'Binder’ıma nasıl bakmalıyım?', a: 'Uzun süre güneşte, aşırı sıcakta ve nemde bırakma, kapasitesinden fazla doldurma ve fermuarı zorlama. Suya dayanıklıdır ama suya batırılmamalıdır.' },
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

/** Products to come, in the order of the timeline on the home page. */
const SOON_NAMES = ['Bindex Colors', 'Bindex Mini', 'Bindex Daily', 'Bindex Tokens', 'Bindex Mega & More'];

/** Questions visitors vote on. The Turkish text decides which votes belong to a question. */
const VOTE_TEXTS = {
  tr: ['Bindex’in başka renkleri de çıksın mı?', 'Daha küçük bir binder, Bindex Mini, ister misin?', 'Bindex’inin üstünde kendi adın yazsın mı?'],
  en: ['Should Bindex come in more colours?', 'Would you like a smaller binder, Bindex Mini?', 'Would you like your own name on your Bindex?'],
};

export const CONTENT_FIELDS: readonly ContentField[] = [
  f('SEO (ana sayfa)', 'seo.home.title', 'Sayfa başlığı (sekme ve Google)', 'BINDEX | Daha fazlasını sunan premium binder', 'text', 70, 'Google’da en fazla ~60 karakter görünür.'),
  f('SEO (ana sayfa)', 'seo.home.description', 'Açıklama (Google sonuçları)', 'BINDEX: kalem yuvası, ekstra büyük cepleri, dayanıklı sayfaları ve premium fermuarıyla yumuşak deri dokulu binder. Çekecek rengini seç.', 'multiline', 200, 'Google’da ~155 karakter görünür.'),
  f('SEO (ana sayfa)', 'seo.home.shareTitle', 'Paylaşım başlığı (WhatsApp, sosyal medya)', 'BINDEX | Premium binder', 'text', 90),
  f('SEO (ana sayfa)', 'seo.home.shareDescription', 'Paylaşım açıklaması', 'Daha fazlasını sunan premium binder. Çekecek rengini seç.', 'multiline', 200),

  f('Açılış', 'hero.lead', 'Slogan (galerinin altında)', 'İhtiyacın olan tek şey Bindex... Yolculuğa güven !', 'text', 80),

  f('Ürün seçici', 'chooser.lead1', '1. dönen başlık', '%100 Yerli üretim', 'text', 40, 'Başlıklar 3 saniyede bir değişir, her biri tek satır.'),
  f('Ürün seçici', 'chooser.title2', '2. dönen başlık', 'Daha fazlasını sunan tek binder', 'text', 40, 'Başlıklar 3 saniyede bir değişir, her biri tek satır.'),
  f('Ürün seçici', 'chooser.title3', '3. dönen başlık', 'Koleksiyonuna koruma sağla', 'text', 40, 'Başlıklar 3 saniyede bir değişir, her biri tek satır.'),
  ...['Kalem yuvası', 'Ekstra saklama cepleri', 'Bindex’ini etiketle', 'Güçlü, dayanıklı sayfalar', 'Yumuşak deri dokusu', 'Premium fermuar kalitesi', 'Suya dayanıklı', 'Yandan yüklemeli, güvenli tasarım'].map((t, i) =>
    f('Ürün seçici', `chooser.feature${i + 1}`, `${i + 1}. özellik`, t, 'text', 60),
  ),

  f('Oylama', 'vote.title', 'Başlık', 'Düşünceleriniz bizim için önemli...', 'text', 60),
  ...VOTE_TEXTS.tr.map((q, i) => f('Oylama', `vote.q${i + 1}`, `${i + 1}. soru`, q, 'text', 90, 'Tik ya da çarpıyla cevaplanır. Soruyu değiştirirsen oylar sıfırdan başlar.')),

  f('Çok yakında', 'soon.title', 'Başlık', 'ÇOK YAKINDA', 'text', 40),
  f('Çok yakında', 'soon.text', 'Metin', 'Şu anda yeni fazlarımız üzerinde çalışıyoruz. Bizi takip et, daha fazlası yolda...', 'multiline', 160),
  f('Çok yakında', 'soon.phases', 'Metnin altı, fazlar', 'Faz 1 - Faz 2 - Faz 3', 'text', 60),
  ...[1, 2, 3].map((n) => f('Çok yakında', `soon.phase${n}`, `${n}. faz`, `FAZ ${n}`, 'text', 20)),
  ...SOON_NAMES.map((t, i) => f('Çok yakında', `soon.item${i + 1}`, `${i + 1}. ürün`, t, 'text', 30)),
  f('Mağaza sayfası', 'shop.list.title', 'Ürün listesi, başlık', 'Mağaza', 'text', 40),
  f('Mağaza sayfası', 'shop.soon', 'Ürün listesi, gelecek ürünlerin yazısı', 'Çok yakında', 'text', 30),
  f('Mağaza sayfası', 'shop.binder.name', 'Ürün listesi, binder kartının adı', 'BINDEX Standart', 'text', 30),
  f('Mağaza sayfası', 'shop.title', 'Ürün adı', 'BINDEX Standart', 'text', 40),
  f('Mağaza sayfası', 'shop.capacity.label', 'Kapasite kutusu, üst yazı', 'Kapasite', 'text', 24),
  f('Mağaza sayfası', 'shop.capacity.number', 'Kapasite, sayı', '360', 'text', 6),
  f('Mağaza sayfası', 'shop.capacity.unit', 'Kapasite, birim', 'kart', 'text', 12),
  f('Mağaza sayfası', 'shop.capacity.detail', 'Kapasite, açıklama', 'Sayfa başına 9 cep · 10 sayfa', 'text', 44),
  f('Mağaza sayfası', 'shop.dimA.value', 'A ölçüsü, değeri', '28,5 cm', 'text', 16),
  f('Mağaza sayfası', 'shop.dimB.value', 'B ölçüsü, değeri', '23,5 cm', 'text', 16),
  f('Mağaza sayfası', 'shop.dimC.value', 'C ölçüsü, değeri', '4–6 cm', 'text', 16),
  f('Mağaza sayfası', 'shop.spec1', '1. ürün bilgisi', '10 arşiv kalitesinde sayfa', 'text', 44),
  f('Mağaza sayfası', 'shop.spec2', '2. ürün bilgisi', '6,8 × 9,7 cm cep ölçüsü', 'text', 44),
  f('Mağaza sayfası', 'shop.spec3', '3. ürün bilgisi', '35pt toploader’a uygun', 'text', 44),
  f('Mağaza sayfası', 'shop.spec4', '4. ürün bilgisi', 'Dolgulu premium kapak', 'text', 44),
  f('Mağaza sayfası', 'shop.spec5', '5. ürün bilgisi', 'Suya dayanıklı dış yüzey', 'text', 44),
  f('Mağaza sayfası', 'shop.spec6', '6. ürün bilgisi', 'Sağlam güvenlik fermuarı', 'text', 44),
  f('Mağaza sayfası', 'shop.spec7', '7. ürün bilgisi', 'Yandan yüklemeli güvenli cepler', 'text', 44),
  f('Mağaza sayfası', 'shop.spec8', '8. ürün bilgisi', 'Asitsiz · PVC içermez', 'text', 44),
  f('Mağaza sayfası', 'shop.sizes.title', 'Ölçü bölümü, başlık', 'Ölçüler', 'text', 40),
  f('Mağaza sayfası', 'shop.sizes.text', 'Ölçü bölümü, açıklama', 'Çantana, rafına, masana sığar mı? Siparişten önce ölçülere bak.', 'text', 140),
  f('Mağaza sayfası', 'shop.promise1.title', '1. güvence', '14 gün iade hakkı', 'text', 50),
  f('Mağaza sayfası', 'shop.promise1.text', '1. güvence, açıklama', 'Sebep göstermeden iade edebilirsin.', 'text', 80),
  f('Mağaza sayfası', 'shop.promise2.title', '2. güvence', 'Türkiye’nin her yerine kargo', 'text', 50),
  f('Mağaza sayfası', 'shop.promise3.title', '3. güvence', 'Güvenli ödeme', 'text', 50),
  f('Mağaza sayfası', 'shop.promise3.text', '3. güvence, açıklama', 'Kart bilgilerin bizde saklanmaz.', 'text', 80),

  // English pages (/en, /en/shop, /en/shop/binder, /en/contact). Same keys with an "en." prefix.
  f('İngilizce sayfa', 'en.seo.home.title', 'Sayfa başlığı (sekme ve Google)', 'BINDEX | The premium binder that offers more', 'text', 70),
  f('İngilizce sayfa', 'en.seo.home.description', 'Açıklama (Google sonuçları)', 'BINDEX: a soft leather-touch binder with a pencil holder, extra large pockets, durable pages and a premium zipper. Choose your zipper pull.', 'multiline', 200),
  f('İngilizce sayfa', 'en.seo.home.shareTitle', 'Paylaşım başlığı', 'BINDEX | Premium binder', 'text', 90),
  f('İngilizce sayfa', 'en.seo.home.shareDescription', 'Paylaşım açıklaması', 'The only premium binder that offers more. Choose your zipper pull.', 'multiline', 200),
  f('İngilizce sayfa', 'en.hero.lead', 'Slogan', 'Bindex is all you need... Trust the journey !', 'text', 80),
  f('İngilizce sayfa', 'en.vote.title', 'Oylama, başlık', 'Your thoughts matter to us...', 'text', 60),
  ...VOTE_TEXTS.en.map((q, i) => f('İngilizce sayfa', `en.vote.q${i + 1}`, `Oylama, ${i + 1}. soru`, q, 'text', 90, 'Türkçe sorunun çevirisi; oylar ortaktır.')),
  f('İngilizce sayfa', 'en.soon.title', 'Çok yakında, başlık', 'COMING SOON', 'text', 40),
  f('İngilizce sayfa', 'en.soon.text', 'Çok yakında, metin', 'We are currently working on our next phases. Follow us and stay tuned for more...', 'multiline', 160),
  f('İngilizce sayfa', 'en.soon.phases', 'Çok yakında, metnin altı, fazlar', 'Phase 1 - Phase 2 - Phase 3', 'text', 60),
  ...[1, 2, 3].map((n) => f('İngilizce sayfa', `en.soon.phase${n}`, `Çok yakında, ${n}. faz`, `PHASE ${n}`, 'text', 20)),
  ...SOON_NAMES.map((t, i) => f('İngilizce sayfa', `en.soon.item${i + 1}`, `Çok yakında, ${i + 1}. ürün`, t, 'text', 30)),
  f('İngilizce sayfa', 'en.shop.list.title', 'Ürün listesi, başlık', 'Shop', 'text', 40),
  f('İngilizce sayfa', 'en.shop.soon', 'Ürün listesi, gelecek ürünlerin yazısı', 'Coming soon', 'text', 30),
  f('İngilizce sayfa', 'en.shop.binder.name', 'Ürün listesi, binder kartının adı', 'BINDEX Standard', 'text', 30),
  f('İngilizce sayfa', 'en.shop.title', 'Ürün adı', 'BINDEX Standard', 'text', 40),
  f('İngilizce sayfa', 'en.shop.capacity.label', 'Kapasite kutusu, üst yazı', 'Capacity', 'text', 24),
  f('İngilizce sayfa', 'en.shop.capacity.number', 'Kapasite, sayı', '360', 'text', 6),
  f('İngilizce sayfa', 'en.shop.capacity.unit', 'Kapasite, birim', 'cards', 'text', 12),
  f('İngilizce sayfa', 'en.shop.capacity.detail', 'Kapasite, açıklama', '9 pockets per page · 10 pages', 'text', 44),
  f('İngilizce sayfa', 'en.shop.dimA.value', 'A ölçüsü, değeri', '28.5 cm', 'text', 16),
  f('İngilizce sayfa', 'en.shop.dimB.value', 'B ölçüsü, değeri', '23.5 cm', 'text', 16),
  f('İngilizce sayfa', 'en.shop.dimC.value', 'C ölçüsü, değeri', '4–6 cm', 'text', 16),
  f('İngilizce sayfa', 'en.shop.spec1', '1. ürün bilgisi', '10 archival-safe pages', 'text', 44),
  f('İngilizce sayfa', 'en.shop.spec2', '2. ürün bilgisi', '6.8 × 9.7 cm pocket size', 'text', 44),
  f('İngilizce sayfa', 'en.shop.spec3', '3. ürün bilgisi', 'Fits 35pt toploaders', 'text', 44),
  f('İngilizce sayfa', 'en.shop.spec4', '4. ürün bilgisi', 'Premium padded covers', 'text', 44),
  f('İngilizce sayfa', 'en.shop.spec5', '5. ürün bilgisi', 'Water-resistant shell', 'text', 44),
  f('İngilizce sayfa', 'en.shop.spec6', '6. ürün bilgisi', 'Heavy-duty security zipper', 'text', 44),
  f('İngilizce sayfa', 'en.shop.spec7', '7. ürün bilgisi', 'Secure side-loading pockets', 'text', 44),
  f('İngilizce sayfa', 'en.shop.spec8', '8. ürün bilgisi', 'Acid-free · PVC-free', 'text', 44),
  f('İngilizce sayfa', 'en.shop.sizes.title', 'Ölçü bölümü, başlık', 'Sizes', 'text', 40),
  f('İngilizce sayfa', 'en.shop.sizes.text', 'Ölçü bölümü, açıklama', 'Will it fit your bag, your shelf, your desk? Check the sizes before you order.', 'text', 140),
  f('İngilizce sayfa', 'en.shop.promise1.title', '1. güvence', '14-day right of return', 'text', 50),
  f('İngilizce sayfa', 'en.shop.promise1.text', '1. güvence, açıklama', 'No reason needed.', 'text', 80),
  f('İngilizce sayfa', 'en.shop.promise2.title', '2. güvence', 'Delivery across Türkiye', 'text', 50),
  f('İngilizce sayfa', 'en.shop.promise3.title', '3. güvence', 'Secure payment', 'text', 50),
  f('İngilizce sayfa', 'en.shop.promise3.text', '3. güvence, açıklama', 'We never store your card details.', 'text', 80),
  f('İngilizce sayfa', 'en.contact.location', 'Ana konum', 'Istanbul, Kadikoy, Caddebostan', 'text', 100),
  f('İngilizce sayfa', 'en.contact.delivery', 'Teslim noktaları', 'Kadikoy – Sariyer', 'text', 100),
  f('İngilizce sayfa', 'en.chooser.lead1', '1. dönen başlık', '100% Local made', 'text', 40),
  f('İngilizce sayfa', 'en.chooser.title2', '2. dönen başlık', 'The only binder that offers more', 'text', 40),
  f('İngilizce sayfa', 'en.chooser.title3', '3. dönen başlık', 'Offer protection to your collection', 'text', 40),
  ...['Pencil holder', 'Extra pockets for storage', 'Label your Bindex', 'Strong durable pages', 'Soft leather touch', 'Premium zipper quality', 'Water-resistant', 'Side loading and secure design'].map((t, i) =>
    f('İngilizce sayfa', `en.chooser.feature${i + 1}`, `${i + 1}. özellik`, t, 'text', 60),
  ),

  f('İletişim', 'contact.email', 'İletişim e-postası', 'bindex.contact@gmail.com', 'email', 120),
  f('İletişim', 'contact.location', 'Ana konum', 'İstanbul, Kadıköy, Caddebostan', 'text', 100),
  f('İletişim', 'contact.delivery', 'Teslim noktaları', 'Kadıköy – Sarıyer', 'text', 100),
  f('İletişim', 'contact.instagram', 'Instagram bağlantısı', 'https://www.instagram.com/bindex.tr', 'url', 200, 'https:// ile başlayan tam adres.'),
  f('İletişim', 'contact.instagramName', 'Instagram kullanıcı adı', 'bindex.tr', 'text', 40),
  f('İletişim', 'contact.lead', 'İletişim sayfası açıklaması', 'Siparişin, kurumsal alım ya da ürün hakkında sorun için formu doldur; genellikle bir iş günü içinde dönüyoruz.', 'multiline', 300),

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
