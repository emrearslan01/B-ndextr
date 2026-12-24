import { COMPANY, formatKurus, withCustomName } from '@bindex/shared';

/**
 * [HUKUKİ METİN – avukat onayı gerekli]
 *
 * Structure and placeholder wording for the pre-contractual information form and
 * the distance sales contract (6502 sayılı Kanun, Mesafeli Sözleşmeler Yönetmeliği).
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

function sellerTable(): string {
  return `<table>
<tr><th>Unvan</th><td>${esc(COMPANY.legalName)}</td></tr>
<tr><th>Adres</th><td>${esc(COMPANY.address)}</td></tr>
<tr><th>MERSİS No</th><td>${esc(COMPANY.mersisNo)}</td></tr>
<tr><th>Vergi dairesi / No</th><td>${esc(COMPANY.taxOffice)} / ${esc(COMPANY.taxNumber)}</td></tr>
<tr><th>KEP adresi</th><td>${esc(COMPANY.kepAddress)}</td></tr>
<tr><th>Telefon</th><td>${esc(COMPANY.phone)}</td></tr>
<tr><th>E-posta</th><td>${esc(COMPANY.email)}</td></tr>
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
<p>[Teslimat süresi, kargo firması ve ön siparişli ürünlerin tahmini kargo tarihine ilişkin açıklama — yasal azami süre 30 gündür.]</p>
<h2>5. Cayma hakkı</h2>
<p>Alıcı, ürünü teslim aldığı tarihten itibaren ${COMPANY.withdrawalDays} gün içinde herhangi bir gerekçe göstermeksizin ve cezai şart ödemeksizin cayma hakkına sahiptir. [Cayma hakkının kullanılma yöntemi, iade adresi, iade kargo masrafı ve bedel iadesinin süresine (en geç 14 gün) ilişkin açıklama.]</p>
<h2>6. Şikâyet ve itiraz</h2>
<p>[Tüketici hakem heyetleri ve tüketici mahkemelerine başvuru bilgileri.]</p>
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
<p>İşbu sözleşmenin konusu, Alıcı’nın Satıcı’ya ait ${esc(COMPANY.siteUrl.replace(/^https?:\/\//, ''))} internet sitesinden elektronik ortamda siparişini verdiği aşağıda nitelikleri ve satış fiyatı belirtilen ürünün satışı ve teslimi ile ilgili olarak 6502 sayılı Tüketicinin Korunması Hakkında Kanun ve Mesafeli Sözleşmeler Yönetmeliği hükümleri gereğince tarafların hak ve yükümlülüklerinin belirlenmesidir.</p>
<h2>Madde 3 — Ürün, fiyat ve ödeme</h2>
${productTable(d)}
<h2>Madde 4 — Teslimat</h2>
<p>[Teslimat şekli, süresi, teslimat masrafları ve ön siparişli ürünlerde tahmini kargo tarihi.]</p>
<h2>Madde 5 — Cayma hakkı</h2>
<p>[Cayma hakkı süresi (${COMPANY.withdrawalDays} gün), kullanımı, istisnaları ve bedel iadesi.]</p>
<h2>Madde 6 — Genel hükümler</h2>
<p>[Tarafların yükümlülükleri, temerrüt halleri, yetkili mahkeme ve tüketici hakem heyetleri.]</p>
<h2>Madde 7 — Yürürlük</h2>
<p>Alıcı, işbu sözleşmeyi elektronik ortamda onaylamakla Ön Bilgilendirme Formu’nu okuduğunu ve sözleşmenin tüm koşullarını kabul ettiğini beyan eder.</p>
<p><small>Tarih: ${d ? esc(d.date) : blank('Sipariş tarihi')}</small></p>`;
}

export function kvkkNotice(): string {
  return `
<p>${esc(COMPANY.legalName)} (“Şirket”) olarak, 6698 sayılı Kişisel Verilerin Korunması Kanunu (“KVKK”) kapsamında veri sorumlusu sıfatıyla kişisel verilerinizi aşağıda açıklanan amaçlarla işlemekteyiz.</p>
<h2>1. İşlenen kişisel veriler</h2>
<ul>
<li>Kimlik: ad, soyad; bireysel faturada isteğe bağlı T.C. kimlik numarası</li>
<li>İletişim: e-posta, cep telefonu, teslimat ve fatura adresi</li>
<li>Müşteri işlem: sipariş, ödeme durumu, kargo bilgileri</li>
<li>Kurumsal fatura: firma unvanı, vergi dairesi, vergi numarası</li>
<li>İşlem güvenliği: IP adresinin tek yönlü özeti (hash), işlem zamanı</li>
</ul>
<p>Kart bilgileriniz Şirket tarafından alınmaz ve saklanmaz; ödeme, lisanslı ödeme kuruluşunun sayfasında yapılır.</p>
<h2>2. İşleme amaçları ve hukuki sebepler</h2>
<p>[Siparişin kurulması ve ifası (KVKK m.5/2-c), faturalandırma ve yasal saklama yükümlülükleri (m.5/2-ç), dolandırıcılığın önlenmesi (m.5/2-f), açık rıza verilmesi halinde ticari elektronik ileti gönderimi (m.5/1).]</p>
<h2>3. Aktarım</h2>
<p>[Ödeme kuruluşu, kargo firması, e-posta hizmet sağlayıcısı, barındırma hizmeti (yurt dışı aktarım bilgisi dahil), mali müşavir ve yetkili kamu kurumları.]</p>
<h2>4. Saklama süresi</h2>
<p>[Ticari defter ve belgeler için 10 yıl; diğer veriler için işleme amacının gerektirdiği süre.]</p>
<h2>5. Haklarınız</h2>
<p>KVKK m.11 kapsamındaki haklarınız için ${esc(COMPANY.email)} adresine veya ${esc(COMPANY.kepAddress)} KEP adresine başvurabilirsiniz.</p>`;
}

export function marketingConsentText(): string {
  return `<p>${esc(COMPANY.brand)} tarafından kampanya, yeni ürün ve duyurulara ilişkin ticari elektronik iletilerin tarafıma e-posta ve SMS yoluyla gönderilmesine izin veriyorum. Bu izni dilediğim zaman ücretsiz olarak geri alabilirim. [HUKUKİ METİN – avukat onayı gerekli]</p>`;
}

export function privacyAndCookies(): string {
  return `
<h2>1. Genel</h2>
<p>Bu politika, ${esc(COMPANY.siteUrl.replace(/^https?:\/\//, ''))} sitesini ziyaret ettiğinizde ve sipariş verdiğinizde kişisel verilerinizin nasıl işlendiğini açıklar. Ayrıntılar için KVKK Aydınlatma Metni’ne bakınız.</p>
<h2>2. Çerezler ve yerel depolama</h2>
<p>Sitede reklam, analitik veya üçüncü taraf takip çerezi kullanılmaz. Yalnızca hizmetin çalışması için zorunlu olan teknik depolama kullanılır:</p>
<table>
<tr><th>Sepet (localStorage, <code>bindex.cart.v1</code>)</th><td>Sepetinizdeki ürün kodları ve adetleri. Fiyat veya kişisel veri içermez; siz silene kadar tarayıcınızda kalır.</td></tr>
<tr><th>Oylama (localStorage, <code>bindex.votes.v1</code>)</th><td>Ana sayfadaki sorulara oy verirseniz oluşturulan rastgele bir numara ve cevaplarınız. Kimliğinizle ilişkilendirilmez; numara, aynı soruya bir kez oy verilmesi için oyunuzla birlikte sunucuda saklanır.</td></tr>
<tr><th>Ödeme oturumu (sessionStorage)</th><td>Sipariş numarası ve sipariş sonucunu görmenizi sağlayan tek kullanımlık anahtar. Sekme kapanınca silinir.</td></tr>
<tr><th>Cloudflare Turnstile</th><td>Ödeme ve iletişim formunda robot doğrulaması için Cloudflare tarafından işlenen teknik veriler. [Cloudflare gizlilik politikasına bağlantı]</td></tr>
<tr><th>Çevrimdışı önbellek (Service Worker)</th><td>Sitenin hızlı açılması için görseller ve stil dosyaları. Kişisel veri içermez.</td></tr>
</table>
<p>Zorunlu teknik depolama için onay alınmaz; tarayıcı ayarlarınızdan dilediğiniz zaman silebilirsiniz.</p>
<h2>3. Hizmet sağlayıcılar</h2>
<p>[Barındırma: Cloudflare, Inc. (yurt dışı). E-posta: Resend (yurt dışı). Ödeme: lisanslı ödeme kuruluşu. Kargo: anlaşmalı kargo firmaları. Yurt dışına aktarımın hukuki dayanağı.]</p>
<h2>4. İletişim</h2>
<p>Sorularınız için ${esc(COMPANY.email)}.</p>`;
}

export function returnsPolicy(): string {
  return `
<h2>Cayma hakkı</h2>
<p>Ürünü teslim aldığınız tarihten itibaren ${COMPANY.withdrawalDays} gün içinde herhangi bir gerekçe göstermeden cayma hakkınızı kullanabilirsiniz. Bunun için sipariş numaranızla birlikte ${esc(COMPANY.email)} adresine yazmanız yeterlidir.</p>
<h2>İade süreci</h2>
<ol>
<li>Cayma bildiriminizi iletin; size iade adresini ve kargo bilgisini gönderelim.</li>
<li>Ürünü, cayma bildiriminden itibaren 10 gün içinde faturasıyla birlikte kargoya verin.</li>
<li>Ürün bize ulaştıktan sonra, cayma bildiriminizden itibaren en geç 14 gün içinde ödemeniz aynı karta iade edilir.</li>
</ol>
<p>[İade kargo ücretinin kimde olduğu, ürünün olağan kullanım dışında zarar görmesi halinde sorumluluk ve değişim koşulları.]</p>
<h2>Ön siparişler</h2>
<p>Ön siparişli ürünlerde tahmini kargo tarihi ürün sayfasında ve sipariş onayında yazar. Ürün kargoya verilmeden önce siparişinizi iptal etmek isterseniz bize yazın; ödemenizin tamamı iade edilir.</p>
<h2>Ayıplı ürün</h2>
<p>[6502 sayılı Kanun kapsamında ayıplı mal halinde seçimlik haklar ve başvuru yolu.]</p>`;
}

export function termsOfUse(): string {
  return `
<h2>1. Kapsam</h2>
<p>Bu koşullar, ${esc(COMPANY.siteUrl.replace(/^https?:\/\//, ''))} sitesinin kullanımını düzenler. Sitenin işletmecisi ${esc(COMPANY.legalName)} şirketidir. Satın alma işlemlerinde ayrıca Ön Bilgilendirme Formu ve Mesafeli Satış Sözleşmesi geçerlidir.</p>
<h2>2. Ürün bilgileri ve fiyatlar</h2>
<p>Fiyatlara KDV dahildir. Ürün renkleri ekrandan ekrana küçük farklılıklar gösterebilir. [Fiyat veya stok hatası halinde uygulanacak yol.]</p>
<h2>3. Fikri mülkiyet</h2>
<p>Sitedeki logo, metin, görsel ve tasarımlar izinsiz kopyalanamaz ve ticari amaçla kullanılamaz.</p>
<h2>4. Sorumluluk</h2>
<p>[Hizmet kesintileri, bağlantı verilen siteler ve sorumluluğun sınırları.]</p>
<h2>5. Uygulanacak hukuk</h2>
<p>Bu koşullara Türk hukuku uygulanır. [Yetkili merciler ve tüketicinin başvuru yolları.]</p>
<h2>6. İletişim</h2>
<p>Sorularınız için ${esc(COMPANY.email)}.</p>`;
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
  { slug: 'ticari-ileti-izni', title: 'Ticari Elektronik İleti Açık Rıza Metni', description: 'Kampanya ve duyuru iletileri için açık rıza metni.', html: marketingConsentText },
];
