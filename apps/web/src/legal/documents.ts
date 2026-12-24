import { COMPANY, formatKurus, withCustomName } from '@bindex/shared';
import * as C from './clauses';

/**
 * [HUKUKİ METİN – avukat onayı gerekli]
 *
 * The legal pages, and the pre-contractual information form and distance sales
 * contract (6502 sayılı Kanun, Mesafeli Sözleşmeler Yönetmeliği). The wording that
 * holds for every order is in clauses.ts.
 * The same functions render the static /yasal pages (with blanks) and the filled
 * versions shown in the checkout modal. All dynamic values are HTML-escaped.
 */

export interface LegalOrderData {
  buyerName: string;
  buyerEmail: string;
  buyerPhone: string;
  deliveryAddress: string;
  billingSummary: string;
  lines: Array<{ name: string; variantName: string; customName: string | null; qty: number; unitPriceKurus: number; lineTotalKurus: number; preorderEtaText: string | null }>;
  subtotalKurus: number;
  shippingKurus: number;
  vatKurus: number;
  totalKurus: number;
  date: string;
}

export const esc = (v: string | number): string =>
  String(v).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch] ?? ch);

const blank = (label: string) => `<em>[${esc(label)}]</em>`;

export const LEGAL_WARNING = '[HUKUKİ METİN – avukat onayı gerekli]';
const SITE = COMPANY.siteUrl.replace(/^https?:\/\//, '');

function sellerTable(): string {
  return `<table>
<tr><th>Marka</th><td>${esc(COMPANY.brand)}</td></tr>
<tr><th>Unvan</th><td>${esc(COMPANY.legalName)}</td></tr>
<tr><th>Adres</th><td>${esc(COMPANY.address)}</td></tr>
<tr><th>MERSİS No</th><td>${esc(COMPANY.mersisNo)}</td></tr>
<tr><th>Vergi dairesi / No</th><td>${esc(COMPANY.taxOffice)} / ${esc(COMPANY.taxNumber)}</td></tr>
<tr><th>KEP adresi</th><td>${esc(COMPANY.kepAddress)}</td></tr>
<tr><th>Telefon</th><td>${esc(COMPANY.phone)}</td></tr>
<tr><th>E-posta</th><td>${esc(COMPANY.email)}</td></tr>
<tr><th>İnternet sitesi</th><td>${esc(SITE)}</td></tr>
</table>`;
}

function buyerTable(d: LegalOrderData | null): string {
  return `<table>
<tr><th>Ad soyad</th><td>${d ? esc(d.buyerName) : blank('Alıcı adı soyadı')}</td></tr>
<tr><th>Teslimat adresi</th><td>${d ? esc(d.deliveryAddress) : blank('Teslimat adresi')}</td></tr>
<tr><th>Telefon</th><td>${d ? esc(d.buyerPhone) : blank('Telefon')}</td></tr>
<tr><th>E-posta</th><td>${d ? esc(d.buyerEmail) : blank('E-posta')}</td></tr>
<tr><th>Fatura bilgileri</th><td>${d ? esc(d.billingSummary) : blank('Fatura bilgileri')}</td></tr>
</table>`;
}

function productTable(d: LegalOrderData | null): string {
  if (!d) {
    return `<table>
<tr><th>Ürün</th><td>${blank('Ürün adı ve çekecek seçimi')}</td></tr>
<tr><th>Adet / Birim fiyat</th><td>${blank('Adet')} / ${blank('KDV dahil birim fiyat')}</td></tr>
<tr><th>Kargo ücreti</th><td>${blank('Kargo ücreti')}</td></tr>
<tr><th>Toplam (KDV dahil)</th><td>${blank('Toplam tutar')}</td></tr>
</table>`;
  }
  const rows = d.lines
    .map(
      (l) =>
        `<tr><th>${esc(l.name)} — ${esc(withCustomName(l.variantName, l.customName))}</th><td>${l.qty} adet × ${esc(formatKurus(l.unitPriceKurus))} = ${esc(formatKurus(l.lineTotalKurus))}${
          l.preorderEtaText ? `<br><small>Ön sipariş · Tahmini kargo: ${esc(l.preorderEtaText)}</small>` : ''
        }</td></tr>`,
    )
    .join('');
  return `<table>${rows}
<tr><th>Ara toplam</th><td>${esc(formatKurus(d.subtotalKurus))}</td></tr>
<tr><th>Kargo ücreti</th><td>${d.shippingKurus === 0 ? 'Ücretsiz' : esc(formatKurus(d.shippingKurus))}</td></tr>
<tr><th>Toplam (KDV dahil)</th><td><strong>${esc(formatKurus(d.totalKurus))}</strong> (içerdiği KDV: ${esc(formatKurus(d.vatKurus))})</td></tr>
</table>`;
}

/** Titled sections, numbered from 1. */
const sections = (...parts: Array<[title: string, html: string]>): string => parts.map(([title, html], i) => `<h2>${i + 1}. ${title}</h2>\n${html}`).join('\n');

/** Named in the contract when the order has an item made to measure: the customer must know before paying. */
function customItems(d: LegalOrderData | null): string {
  const named = d?.lines.filter((l) => l.customName) ?? [];
  if (!named.length) return '';
  return `<p><strong>Bu siparişte kişiye özel hazırlanan ürün vardır (${named.map((l) => `“${esc(l.customName!)}” yazılı ${esc(l.name)}`).join(', ')}). Bu ürünlerde cayma hakkı kullanılamayabilir; ayıplı mala ilişkin haklarınız saklıdır.</strong></p>`;
}

/** Withdrawal, returns and refund, as they stand in both contracts. */
const returnTerms = (d: LegalOrderData | null): string =>
  `${C.WITHDRAWAL}\n<h3>İade kargo ücreti</h3>\n${C.RETURN_SHIPPING}\n<h3>Ücret iadesi</h3>\n${C.REFUND}\n<h3>Cayma hakkının istisnaları</h3>\n${C.WITHDRAWAL_EXCEPTIONS}${customItems(d)}`;

export function preInformationForm(d: LegalOrderData | null): string {
  return `
<h2>1. Satıcı bilgileri</h2>
${sellerTable()}
<h2>2. Alıcı bilgileri</h2>
${buyerTable(d)}
<h2>3. Sözleşme konusu ürün ve fiyat</h2>
${productTable(d)}
<p>Fiyatlara KDV dahildir. Ödeme kredi kartı / banka kartı ile ödeme kuruluşu aracılığıyla alınır.</p>
<h2>4. Teslimat</h2>
${C.DELIVERY}
${C.PREORDER}
<h2>5. Cayma hakkı</h2>
${returnTerms(d)}
<h2>6. Ayıplı ürün</h2>
${C.DEFECT_RIGHTS}
<h2>7. Şikâyet ve itiraz</h2>
${C.DISPUTES}
<p><small>Tarih: ${d ? esc(d.date) : blank('Sipariş tarihi')}</small></p>`;
}

export function distanceSalesContract(d: LegalOrderData | null): string {
  return `
<h2>Madde 1 — Taraflar</h2>
<h3>1.1 Satıcı</h3>
${sellerTable()}
<h3>1.2 Alıcı</h3>
${buyerTable(d)}
<h2>Madde 2 — Konu</h2>
<p>İşbu sözleşmenin konusu, Alıcı’nın Satıcı’ya ait ${esc(SITE)} internet sitesinden elektronik ortamda siparişini verdiği aşağıda nitelikleri ve satış fiyatı belirtilen ürünün satışı ve teslimi ile ilgili olarak 6502 sayılı Tüketicinin Korunması Hakkında Kanun ve Mesafeli Sözleşmeler Yönetmeliği hükümleri gereğince tarafların hak ve yükümlülüklerinin belirlenmesidir.</p>
<h2>Madde 3 — Ürün, fiyat ve ödeme</h2>
${productTable(d)}
${C.SALES}
<h2>Madde 4 — Teslimat</h2>
${C.DELIVERY}
${C.PREORDER}
<h2>Madde 5 — Cayma hakkı</h2>
${returnTerms(d)}
<h2>Madde 6 — Ayıplı ürün</h2>
${C.WARRANTY}
${C.DEFECT_RIGHTS}
<h2>Madde 7 — Mücbir sebepler</h2>
${C.FORCE_MAJEURE}
<h2>Madde 8 — Uyuşmazlıkların çözümü</h2>
${C.DISPUTES}
<h2>Madde 9 — Yürürlük</h2>
<p>Alıcı, işbu sözleşmeyi elektronik ortamda onaylamakla Ön Bilgilendirme Formu’nu okuduğunu ve sözleşmenin tüm koşullarını kabul ettiğini beyan eder.</p>
<p><small>Tarih: ${d ? esc(d.date) : blank('Sipariş tarihi')}</small></p>`;
}

export function kvkkNotice(): string {
  return `
<p>${esc(COMPANY.brand)} markası altında faaliyet gösteren ${esc(COMPANY.legalName)}, müşterilerinin ve internet sitesi ziyaretçilerinin kişisel verilerinin korunmasına önem vermektedir. Kişisel veriler, veri sorumlusu sıfatıyla, 6698 sayılı Kişisel Verilerin Korunması Kanunu (“KVKK”) ve ilgili mevzuat hükümleri doğrultusunda işlenmektedir.</p>
${sections(
    ['Veri sorumlusu', sellerTable()],
    ['İşlenen kişisel veriler', C.PERSONAL_DATA],
    ['İşlenme amaçları', C.DATA_PURPOSES],
    ['Toplanma yöntemi ve hukuki sebep', C.DATA_LEGAL_BASIS],
    ['Üçüncü taraflara aktarım', C.DATA_TRANSFER],
    ['Saklama ve güvenlik', C.DATA_RETENTION],
    ['Haklarınız', C.DATA_RIGHTS],
  )}`;
}

export function marketingConsentText(): string {
  return `<p>${esc(COMPANY.brand)} tarafından kampanya, yeni ürün ve duyurulara ilişkin ticari elektronik iletilerin tarafıma e-posta ve SMS yoluyla gönderilmesine izin veriyorum. Bu izni dilediğim zaman ücretsiz olarak geri alabilirim. ${LEGAL_WARNING}</p>
${C.MARKETING}`;
}

export function privacyAndCookies(): string {
  return `
<p>Bu politika, ${esc(SITE)} sitesini ziyaret ettiğinizde ve sipariş verdiğinizde bilgilerinizin nasıl korunduğunu açıklar. Hangi kişisel verilerin neden işlendiği <a href="/yasal/kvkk-aydinlatma-metni">KVKK Aydınlatma Metni</a>’nde yazar.</p>
${sections(
    ['Gizlilik ve ödeme güvenliği', C.PAYMENT_SECURITY],
    ['Çerez politikası', C.COOKIES],
    ['Kullanılan teknik depolama', `<table>
<tr><th>Sepet (localStorage, <code>bindex.cart.v1</code>)</th><td>Sepetinizdeki ürün kodları ve adetleri. Fiyat veya kişisel veri içermez; siz silene kadar tarayıcınızda kalır.</td></tr>
<tr><th>Oylama (localStorage, <code>bindex.votes.v1</code>)</th><td>Ana sayfadaki sorulara oy verirseniz oluşturulan rastgele bir numara ve cevaplarınız. Kimliğinizle ilişkilendirilmez; numara, aynı soruya bir kez oy verilmesi için oyunuzla birlikte sunucuda saklanır.</td></tr>
<tr><th>Ödeme oturumu (sessionStorage)</th><td>Sipariş numarası ve sipariş sonucunu görmenizi sağlayan tek kullanımlık anahtar. Sekme kapanınca silinir.</td></tr>
<tr><th>Cloudflare Turnstile</th><td>Ödeme ve iletişim formunda robot doğrulaması için Cloudflare tarafından işlenen teknik veriler. <a href="https://www.cloudflare.com/privacypolicy/" rel="noopener">Cloudflare gizlilik politikası</a></td></tr>
<tr><th>Çevrimdışı önbellek (Service Worker)</th><td>Sitenin hızlı açılması için görseller ve stil dosyaları. Kişisel veri içermez.</td></tr>
</table>
<p>Zorunlu teknik depolama için onay alınmaz; tarayıcı ayarlarınızdan dilediğiniz zaman silebilirsiniz.</p>`],
    ['Verilerin saklanması ve güvenliği', C.DATA_RETENTION],
    ['Hizmet sağlayıcılar', '<p>Site Cloudflare, Inc. altyapısında barındırılır, e-postalar Resend aracılığıyla gönderilir; bu şirketlerin merkezi yurt dışındadır. Yurt dışına kişisel veri aktarımında KVKK’nın 9. maddesinde düzenlenen şartlara uygun hareket edilir.</p>'],
    ['Ticari elektronik iletişim', C.MARKETING],
    ['İletişim', `<p>Sorularınız için ${esc(COMPANY.email)}.</p>`],
  )}`;
}

export function returnsPolicy(): string {
  return sections(
    [`${COMPANY.withdrawalDays} günlük cayma ve iade hakkı`, C.WITHDRAWAL],
    ['İade ve değişim süreci', C.RETURN_STEPS],
    ['İade kargo ücretleri', C.RETURN_SHIPPING],
    ['Ücret iadesi', C.REFUND],
    ['Cayma hakkının istisnaları', C.WITHDRAWAL_EXCEPTIONS],
    ['Ön siparişler', C.PREORDER],
    ['Ayıplı ürün', `${C.DEFECT_RIGHTS}\n<p>Nelerin üretim kusuru sayıldığı <a href="/yasal/garanti-ve-urun-bakimi">Garanti ve Ürün Bakımı</a> sayfasında yazar.</p>`],
  );
}

export function warrantyAndCare(): string {
  return sections(
    ['Garanti ve ürün kalite güvencesi', C.WARRANTY],
    ['Üretim kusurları ve malzeme hataları', C.DEFECTS],
    ['Tüketicinin seçimlik hakları', C.DEFECT_RIGHTS],
    ['Kullanıcı kaynaklı hasarlar', C.USER_DAMAGE],
    ['Ürün kullanımı ve bakım koşulları', C.CARE],
    ['Koleksiyon kartlarının korunması', C.CARD_PROTECTION],
  );
}

export function termsOfUse(): string {
  return sections(
    ['Genel bilgilendirme', C.INTRO],
    ['Satıcı bilgileri', sellerTable()],
    ['Sipariş ve satış koşulları', `${C.SALES}\n<p>Siparişe özel <a href="/yasal/mesafeli-satis-sozlesmesi">mesafeli satış sözleşmesi</a> ve <a href="/yasal/on-bilgilendirme-formu">ön bilgilendirme formu</a> ayrıca tüketiciye sunulur.</p>`],
    ['Teslimat ve kargo koşulları', C.DELIVERY],
    ['Fikrî ve sınai mülkiyet hakları', C.INTELLECTUAL_PROPERTY],
    ['Ürün görselleri ve teknik özellikler', C.PRODUCT_IMAGES],
    ['İnternet sitesi kullanım koşulları', C.SITE_USE],
    ['Mücbir sebepler', C.FORCE_MAJEURE],
    ['Şikâyet ve uyuşmazlıkların çözümü', C.DISPUTES],
    ['Politika güncellemeleri', C.UPDATES],
    ['Yasal hakların saklı tutulması', C.RIGHTS_RESERVED],
    ['Kalite ve müşteri memnuniyeti taahhüdü', C.COMMITMENT],
  );
}

export interface LegalDoc {
  slug: string;
  title: string;
  description: string;
  html: () => string;
}

/** Every document published under /yasal/<slug>. */
export const LEGAL_DOCS: readonly LegalDoc[] = [
  { slug: 'on-bilgilendirme-formu', title: 'Ön Bilgilendirme Formu', description: 'Mesafeli satış öncesi ön bilgilendirme formu.', html: () => preInformationForm(null) },
  { slug: 'mesafeli-satis-sozlesmesi', title: 'Mesafeli Satış Sözleşmesi', description: 'BINDEX mesafeli satış sözleşmesi.', html: () => distanceSalesContract(null) },
  { slug: 'kvkk-aydinlatma-metni', title: 'KVKK Aydınlatma Metni', description: 'Kişisel verilerin işlenmesine ilişkin aydınlatma metni.', html: kvkkNotice },
  { slug: 'gizlilik-ve-cerez-politikasi', title: 'Gizlilik ve Çerez Politikası', description: 'Gizlilik ve çerez politikası.', html: privacyAndCookies },
  { slug: 'kullanim-kosullari', title: 'Kullanım Koşulları', description: 'BINDEX sitesinin kullanım koşulları.', html: termsOfUse },
  { slug: 'iade-ve-degisim', title: 'İade ve Değişim', description: 'Cayma hakkı, iade ve değişim koşulları.', html: returnsPolicy },
  { slug: 'garanti-ve-urun-bakimi', title: 'Garanti ve Ürün Bakımı', description: 'Üretim kusurları, tüketici hakları, ürün kullanımı ve bakımı.', html: warrantyAndCare },
  { slug: 'ticari-ileti-izni', title: 'Ticari Elektronik İleti Açık Rıza Metni', description: 'Kampanya ve duyuru iletileri için açık rıza metni.', html: marketingConsentText },
];
