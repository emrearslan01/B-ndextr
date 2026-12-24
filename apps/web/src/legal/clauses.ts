import { COMPANY } from '@bindex/shared';

/**
 * The owner's legal text, by subject. documents.ts puts these clauses on the pages and
 * into the contracts, so that a sentence used in several places is written once.
 * Constant text only (no order data); [ ] marks what still has to be filled in.
 */
const p = (...texts: string[]): string => texts.map((t) => `<p>${t}</p>`).join('\n');
const ul = (...items: string[]): string => `<ul>\n${items.map((i) => `<li>${i}</li>`).join('\n')}\n</ul>`;

export const INTRO = p(
  'BINDEX olarak koleksiyon ürünlerinin yalnızca maddi değil, aynı zamanda manevi değer taşıdığının bilincindeyiz. Ürünlerimizi yüksek kalite, dayanıklılık, estetik, kullanım konforu ve koleksiyon güvenliği ilkeleri doğrultusunda geliştirmeyi amaçlıyoruz.',
  'Müşteri memnuniyeti, güvenli alışveriş, şeffaflık ve tüketici haklarının korunması temel önceliklerimiz arasındadır.',
  'Tüm satış ve hizmet süreçleri, başta 6502 sayılı Tüketicinin Korunması Hakkında Kanun, 6698 sayılı Kişisel Verilerin Korunması Kanunu, 6563 sayılı Elektronik Ticaretin Düzenlenmesi Hakkında Kanun ve Mesafeli Sözleşmeler Yönetmeliği olmak üzere yürürlükteki Türkiye Cumhuriyeti mevzuatı çerçevesinde yürütülmektedir.',
);

export const SALES = p(
  'BINDEX internet sitesi üzerinden satışa sunulan ürünlerin temel özellikleri, fiyatları, stok durumları ve varsa kampanya koşulları ilgili ürün sayfalarında belirtilmektedir.',
  'Satış fiyatları, aksi açıkça belirtilmedikçe ilgili vergiler dahil olarak sunulur. Teslimat ücretleri ve varsa diğer masraflar siparişin tamamlanmasından önce müşteriye bildirilir.',
  'Müşterinin siparişini elektronik ortamda onaylaması, ödeme yükümlülüğü doğurur.',
  'BINDEX, gelecekteki satışlara ilişkin ürün fiyatlarını, stok durumlarını, kampanyalarını ve ürün çeşitlerini değiştirme hakkını saklı tutar. Bu değişiklikler, daha önce geçerli şekilde kurulmuş satış sözleşmelerinden doğan müşteri haklarını etkilemez.',
);

export const DELIVERY = p(
  'Siparişler, müşterinin sipariş sırasında belirtmiş olduğu teslimat adresine gönderilir.',
  'Ürünler, sipariş sırasında belirtilen teslimat süresi içerisinde teslim edilir. Mevzuatta düzenlenen istisnalar dışında teslimat süresi 30 günü aşamaz.',
  'Ürünlerin tüketiciye teslim edilmesine kadar meydana gelen kayıp ve hasarlara ilişkin BINDEX’in yasal sorumluluğu saklıdır.',
  'Müşterilerin teslimat sırasında ürün ambalajını kontrol etmeleri, görünür bir hasar bulunması halinde mümkünse kargo görevlisi ile birlikte hasar tespit tutanağı düzenlemeleri önerilir. Hasar tespit tutanağının bulunmaması, tüketicinin yasal haklarını tek başına ortadan kaldırmaz.',
);

export const PREORDER = p(
  'Ön siparişli ürünlerde tahmini kargo tarihi ürün sayfasında ve sipariş onayında yazar. Ürün kargoya verilmeden önce siparişinizi iptal etmek isterseniz bize yazın; ödemenizin tamamı iade edilir.',
);

export const WITHDRAWAL = p(
  `6502 sayılı Tüketicinin Korunması Hakkında Kanun ve Mesafeli Sözleşmeler Yönetmeliği kapsamında tüketiciler, internet üzerinden satın aldıkları ürünleri teslim aldıkları tarihten itibaren ${COMPANY.withdrawalDays} gün içerisinde herhangi bir gerekçe göstermeksizin ve cezai şart ödemeksizin iade etme hakkına sahiptir.`,
  'Tüketici, ürünün teslim edilmesinden önce de cayma hakkını kullanabilir.',
  `Cayma hakkının kullanılması için müşterinin belirtilen süre içerisinde BINDEX müşteri hizmetlerine (${COMPANY.email}) yazılı olarak veya kalıcı veri saklayıcısı aracılığıyla bildirimde bulunması yeterlidir.`,
  'Cayma bildiriminin ardından ürünün 14 gün içerisinde geri gönderilmesi gerekmektedir.',
  'Müşterinin ürünü, işleyişine, teknik özelliklerine ve kullanım talimatlarına uygun şekilde incelemesi ve denemesi nedeniyle meydana gelen değişikliklerden tüketici sorumlu tutulmaz.',
  'Ürün ambalajının açılmış olması tek başına cayma hakkını ortadan kaldırmaz.',
);

export const RETURN_STEPS = p(
  'İade veya değişim talebinde bulunan müşterilerimizin sipariş numarası ve iletişim bilgileriyle birlikte BINDEX müşteri hizmetlerine ulaşmaları önerilir.',
  'Ürünlerin taşıma sırasında zarar görmeyecek şekilde paketlenmesi, mümkünse orijinal ambalajı, aksesuarları ve beraberinde teslim edilen diğer parçalarıyla birlikte gönderilmesi rica edilmektedir.',
  'Farklı renk, model veya ürün seçeneklerine ilişkin değişim talepleri stok durumuna göre değerlendirilir.',
  'Değişim imkânının bulunmaması, tüketicinin cayma hakkını veya ayıplı mala ilişkin yasal haklarını ortadan kaldırmaz.',
);

export const RETURN_SHIPPING = p(
  `BINDEX tarafından belirtilen anlaşmalı kargo firması (${COMPANY.returnCarrier}) aracılığıyla gerçekleştirilen cayma hakkı kapsamındaki iadelerde müşterilerden iade kargo ücreti talep edilmez.`,
  'Ayıplı, kusurlu, eksik, hasarlı veya yanlış gönderilen ürünlere ilişkin iade ve değişim masrafları BINDEX tarafından karşılanır.',
  'İade gönderimlerine ilişkin diğer hususlarda yürürlükteki tüketici mevzuatı uygulanır.',
);

export const REFUND = p(
  'Cayma hakkı kapsamında gerçekleştirilen iadelerde, ürün bedeli ve mevzuat gereğince iade edilmesi gereken teslimat masrafları, ilgili yasal sürenin başlangıcından itibaren en geç 14 gün içerisinde müşteriye geri ödenir.',
  'Geri ödeme işlemleri, müşterinin satın alma sırasında kullandığı ödeme aracına uygun şekilde, tüketiciye herhangi bir masraf veya yükümlülük getirmeksizin gerçekleştirilir.',
  'Bankaların ve ödeme kuruluşlarının işlem süreleri nedeniyle iade tutarının müşterinin hesabına yansıma süresi farklılık gösterebilir.',
);

export const WITHDRAWAL_EXCEPTIONS = p(
  'Müşterinin özel istekleri veya kişisel ihtiyaçları doğrultusunda hazırlanan ve ilgili mevzuat kapsamında cayma hakkı istisnasına giren ürünlerde cayma hakkı kullanılamayabilir.',
  'Bu ürünler arasında kişiye özel isim, logo, baskı, grafik, özel ölçü veya müşteriye özel tasarım içeren ürünler bulunabilir.',
  'Bir ürünün cayma hakkı istisnasına tabi olması, tüketicinin üretim kusurlarından veya ayıplı mallardan kaynaklanan yasal haklarını ortadan kaldırmaz.',
);

export const WARRANTY = p(
  'BINDEX markası altında satışa sunulan binder, kart albümü, soft sleeve, hard sleeve, kart koruyucu, koleksiyon saklama ürünü ve diğer aksesuarlar, ilgili tüketici mevzuatı kapsamında ayıplı mala ilişkin yasal güvenceye tabidir.',
  'Mevzuatta veya taraflar arasındaki sözleşmede daha uzun bir süre öngörülmediği takdirde, ayıplı maldan doğan sorumluluk ürünün tüketiciye teslim tarihinden itibaren iki yıllık zamanaşımı süresine tabidir. Ayıbın ağır kusur veya hile ile gizlenmesine ilişkin yasal hükümler saklıdır.',
  'BINDEX, ürünlerinde kullanılan malzemelerin, üretim tekniklerinin ve işçilik kalitesinin ürün için belirtilen özelliklere uygun olmasını amaçlamaktadır.',
  'Bu yasal güvence, ayrıca açıkça taahhüt edilmiş bir ticari garanti bulunmadığı sürece bağımsız bir ticari garanti taahhüdü niteliğinde değildir.',
);

export const DEFECTS =
  p('Ürünün kullanım koşulları ve teknik inceleme sonuçları dikkate alınarak aşağıdaki durumlar üretim veya malzeme kusuru kapsamında değerlendirilebilir:') +
  ul(
    'Fermuar mekanizmasındaki üretim kaynaklı arızalar.',
    'Dikiş ve bağlantı noktalarındaki işçilik hataları.',
    'Binder iç sayfalarının üretim kaynaklı ayrılması.',
    'Kart saklama ceplerindeki kaynak ve birleşim hataları.',
    'Dış kaplama malzemesindeki üretim kaynaklı deformasyonlar.',
    'İç kapak saklama ceplerindeki üretim kusurları.',
    'Hard sleeve ve soft sleeve ürünlerindeki malzeme veya üretim hataları.',
    'Ürünün belirtilen teknik özelliklere uygun olmaması.',
    'Normal kullanım sırasında ortaya çıkan üretim kaynaklı yapısal problemler.',
    'Ürünün kullanım amacını önemli ölçüde engelleyen diğer üretim ve işçilik kusurları.',
  );

export const DEFECT_RIGHTS =
  p('Satın alınan ürünün ayıplı olduğunun anlaşılması durumunda tüketici, 6502 sayılı Tüketicinin Korunması Hakkında Kanun kapsamında aşağıdaki seçimlik haklardan yararlanabilir:') +
  ul(
    'Satılan ürünü geri vermeye hazır olduğunu bildirerek sözleşmeden dönme ve satış bedelinin iadesini talep etme.',
    'Ürünün ayıpsız bir misli ile değiştirilmesini talep etme.',
    'Aşırı bir masraf gerektirmediği takdirde ücretsiz onarım talep etme.',
    'Ürünü muhafaza ederek ayıp oranında satış bedelinden indirim talep etme.',
  ) +
  p('Bu haklar ilgili mevzuatta düzenlenen koşullar çerçevesinde uygulanır.', 'Tüketicinin kanundan kaynaklanan diğer talep ve tazminat hakları saklıdır.');

export const USER_DAMAGE =
  p('Üretim veya malzeme kusurundan kaynaklanmadığı belirlenen aşağıdaki durumlar ücretsiz onarım veya değişim kapsamında değerlendirilmeyebilir:') +
  ul(
    'Kesici, delici veya aşındırıcı cisimlerden kaynaklanan hasarlar.',
    'Ürünün belirtilen kapasitesinin üzerinde doldurulması.',
    'Fermuar ve bağlantı noktalarına aşırı kuvvet uygulanması.',
    'Ürünün kullanım amacına aykırı şekilde kullanılması.',
    'Uygun olmayan temizlik ürünleri veya kimyasal maddelerle temas.',
    'Ürünün teknik dayanım sınırlarını aşan sıcaklık, nem veya sıvı teması.',
    'Düşme, ezilme veya aşırı basınç nedeniyle meydana gelen kullanıcı kaynaklı hasarlar.',
    'Kullanıcı tarafından gerçekleştirilen yetkisiz değişiklikler.',
    'Üretim kusurundan kaynaklanmayan doğal aşınma ve yıpranmalar.',
  ) +
  p('Bu hükümler, tüketicinin ayıplı mallardan ve üretim kusurlarından kaynaklanan yasal haklarını sınırlandırmaz.');

export const CARE = p(
  'BINDEX ürünlerinin kullanım ömrünün ve koruyucu özelliklerinin muhafaza edilmesi amacıyla ürünlerin kullanım talimatlarına uygun şekilde kullanılması önerilir.',
  'Ürünlerin uzun süre doğrudan güneş ışığına, aşırı sıcaklığa, yoğun neme, kimyasal maddelere ve yüksek basınca maruz bırakılmaması tavsiye edilir.',
  'Binder ürünlerinin belirtilen kart kapasitesinin üzerinde doldurulmaması ve fermuar mekanizmalarının aşırı kuvvet uygulanmadan kullanılması önerilir.',
  'Suya dayanıklı olarak belirtilen ürünler, ayrıca tamamen su geçirmez oldukları açıkça belirtilmedikçe suya batırılmamalıdır.',
);

export const CARD_PROTECTION = p(
  'BINDEX ürünleri; koleksiyon kartlarının, oyun kartlarının, spor kartlarının ve benzeri koleksiyon ürünlerinin düzenlenmesi, saklanması, taşınması ve fiziksel dış etkenlere karşı korunmasına yardımcı olmak amacıyla geliştirilmektedir.',
  'Ürünler, her türlü fiziksel, çevresel veya kimyasal etkiye karşı mutlak koruma garantisi sunmaz.',
  'Koleksiyon kartlarının uygun çevresel koşullarda muhafaza edilmesi ve ürünlerin kullanım talimatlarına uygun şekilde kullanılması önerilir.',
  'BINDEX’in ürün kusurlarından kaynaklanan zararlara ilişkin yasal sorumlulukları saklıdır.',
);

/** What the shop really collects (order, invoice, contact form); the site keeps no usage statistics. */
export const PERSONAL_DATA =
  p('Sunulan hizmetlerin niteliğine bağlı olarak aşağıdaki kişisel veriler işlenebilir:') +
  ul(
    'Ad ve soyadı.',
    'Telefon numarası.',
    'E-posta adresi.',
    'Teslimat ve fatura adresleri.',
    'Bireysel faturada isteğe bağlı T.C. kimlik numarası; kurumsal faturada firma unvanı, vergi dairesi ve vergi numarası.',
    'Sipariş ve alışveriş geçmişi, ürüne yazdırılması istenen isim.',
    'Fatura ve ödeme işlem bilgileri.',
    'IP adresi ve işlem güvenliği kayıtları.',
    'Müşteri hizmetleri görüşmeleri.',
    'İade, değişim ve destek talepleri.',
    'Çerez ve kullanıcı tercihleri.',
    'Kampanya ve ticari iletişim tercihleri.',
  ) +
  p('Kart bilgileriniz BINDEX tarafından alınmaz ve saklanmaz; ödeme, lisanslı ödeme kuruluşunun sayfasında yapılır.');

export const DATA_PURPOSES =
  p('Kişisel veriler aşağıdaki amaçlarla işlenebilir:') +
  ul(
    'Siparişlerin alınması, hazırlanması ve teslim edilmesi.',
    'Satış sözleşmelerinin kurulması ve yerine getirilmesi.',
    'Ödeme ve faturalandırma işlemlerinin yürütülmesi.',
    'Müşteri hizmetleri ve satış sonrası destek sağlanması.',
    'İade, değişim ve garanti süreçlerinin yürütülmesi.',
    'Yasal ve mali yükümlülüklerin yerine getirilmesi.',
    'Bilgi ve işlem güvenliğinin sağlanması.',
    'Dolandırıcılık ve kötüye kullanımın önlenmesi.',
    'Hukuki uyuşmazlıkların çözümlenmesi.',
    'Gerekli izinlerin bulunması halinde müşteri deneyiminin geliştirilmesi.',
    'Gerekli izinlerin bulunması halinde kampanya, reklam ve pazarlama faaliyetlerinin yürütülmesi.',
  );

export const DATA_LEGAL_BASIS =
  p(
    'Kişisel veriler; internet sitesi, sipariş formları, ödeme sistemleri, elektronik iletişim kanalları, müşteri hizmetleri ve ilgili hizmet altyapıları aracılığıyla elektronik veya fiziksel ortamda toplanabilir.',
    'Kişisel veriler, işlemin niteliğine göre KVKK’nın 5. maddesinde belirtilen aşağıdaki hukuki sebeplere dayanılarak işlenir:',
  ) +
  ul(
    'Sözleşmenin kurulması veya ifası,',
    'Kanunlarda açıkça öngörülmesi,',
    'Hukuki yükümlülüklerin yerine getirilmesi,',
    'Bir hakkın tesisi, kullanılması veya korunması,',
    'İlgili kişinin temel hak ve özgürlüklerine zarar vermemek kaydıyla veri sorumlusunun meşru menfaati,',
    'Gerekli hallerde ilgili kişinin açık rızası.',
  );

export const DATA_TRANSFER =
  p('Kişisel veriler, hizmetlerin yürütülmesi için gerekli olduğu ölçüde ve ilgili mevzuata uygun olarak aşağıdaki kişi ve kuruluşlara aktarılabilir:') +
  ul(
    'Kargo ve lojistik firmaları.',
    'Bankalar ve ödeme hizmeti sağlayıcıları.',
    'E-ticaret altyapısı sağlayıcıları.',
    'Bilgi teknolojileri ve sunucu hizmeti sağlayıcıları.',
    'Muhasebe ve mali müşavirlik hizmeti sağlayıcıları.',
    'Hukuki danışmanlar.',
    'Yetkili kamu kurum ve kuruluşları.',
  ) +
  p('Yurt dışına kişisel veri aktarımı yapılması halinde KVKK’nın 9. maddesinde düzenlenen aktarım şartlarına uygun hareket edilir.');

export const DATA_RETENTION = p(
  'Kişisel veriler, ilgili mevzuatta öngörülen veya işlenme amaçları için gerekli olan süre boyunca muhafaza edilir.',
  'Saklama süresinin sona ermesi veya kişisel verilerin işlenmesini gerektiren sebeplerin ortadan kalkması halinde veriler, ilgili mevzuata uygun şekilde silinir, yok edilir veya anonim hale getirilir.',
  'BINDEX, kişisel verilerin yetkisiz erişime, hukuka aykırı işlemeye, kaybolmaya veya değiştirilmesine karşı korunması amacıyla uygun teknik ve idari güvenlik tedbirlerini uygular.',
);

export const DATA_RIGHTS =
  p('6698 sayılı Kişisel Verilerin Korunması Kanunu’nun 11. maddesi kapsamında ilgili kişiler aşağıdaki haklara sahiptir:') +
  ul(
    'Kişisel verilerinin işlenip işlenmediğini öğrenme.',
    'Kişisel verileri işlenmişse buna ilişkin bilgi talep etme.',
    'Kişisel verilerin işlenme amacını ve amacına uygun kullanılıp kullanılmadığını öğrenme.',
    'Yurt içinde veya yurt dışında kişisel verilerin aktarıldığı üçüncü kişileri bilme.',
    'Eksik veya yanlış işlenen kişisel verilerin düzeltilmesini isteme.',
    'Yasal şartların oluşması halinde kişisel verilerin silinmesini veya yok edilmesini isteme.',
    'Düzeltme ve silme işlemlerinin ilgili üçüncü kişilere bildirilmesini isteme.',
    'Münhasıran otomatik sistemler aracılığıyla yapılan analizler sonucunda aleyhine bir sonucun ortaya çıkmasına itiraz etme.',
    'Kişisel verilerin hukuka aykırı işlenmesi nedeniyle uğradığı zararın giderilmesini talep etme.',
  ) +
  p(
    `KVKK kapsamındaki başvurular ${COMPANY.email} adresi, ${COMPANY.kepAddress} KEP adresi veya ${COMPANY.address} posta adresi üzerinden iletilebilir.`,
    'Başvurular, ilgili mevzuat kapsamında en geç 30 gün içerisinde sonuçlandırılır.',
  );

export const PAYMENT_SECURITY = p(
  'BINDEX, müşterilerinin kişisel bilgilerinin ve ödeme işlemlerinin güvenliğini önemsemektedir.',
  'Ödeme işlemleri, kullanılan banka ve ödeme hizmeti sağlayıcılarının güvenlik altyapıları üzerinden gerçekleştirilir.',
  'Müşteri bilgilerinin yetkisiz kişiler tarafından erişilmesini, değiştirilmesini veya hukuka aykırı şekilde kullanılmasını önlemek amacıyla uygun güvenlik tedbirleri uygulanır.',
  'Kişisel bilgiler, ilgili mevzuatta öngörülen hukuki şartlar dışında üçüncü kişilerle paylaşılmaz.',
);

/**
 * The site has no functional, analytics or advertising cookies and so no preference panel.
 * If one of them is ever added, it needs a consent panel, and this text has to change with it.
 */
export const COOKIES = `${p(
  'BINDEX internet sitesinde, sitenin doğru şekilde çalışmasını sağlamak, kullanıcı deneyimini geliştirmek ve gerekli izinlerin bulunması halinde ziyaretçi davranışlarını analiz etmek amacıyla çerezler kullanılabilir. Çerez türleri şunlardır:',
)}
<table>
<tr><th>Zorunlu çerezler</th><td>İnternet sitesinin temel işlevlerinin, alışveriş sepetinin, oturum yönetiminin ve güvenlik sistemlerinin çalışmasını sağlar.</td></tr>
<tr><th>İşlevsel çerezler</th><td>Kullanıcı tercihlerini hatırlamaya ve kişiselleştirilmiş kullanım deneyimi sunmaya yardımcı olur.</td></tr>
<tr><th>Analitik çerezler</th><td>İnternet sitesinin kullanım performansının ve ziyaretçi davranışlarının analiz edilmesine yardımcı olur.</td></tr>
<tr><th>Reklam ve pazarlama çerezleri</th><td>Kullanıcılara ilgi alanlarına uygun reklam ve kampanyaların sunulması amacıyla kullanılabilir.</td></tr>
</table>
${p(
  '<strong>Şu anda sitede analitik, reklam veya üçüncü taraf takip çerezi kullanılmaz;</strong> yalnızca aşağıda listelenen teknik depolama kullanılır.',
  'Açık rıza gerektiren çerezler, kullanıcı onayı alınmadan etkinleştirilmez.',
)}`;

export const MARKETING = p(
  'BINDEX tarafından sunulan kampanyalar, indirimler, yeni ürün duyuruları, özel koleksiyonlar ve diğer pazarlama içerikleri, ilgili mevzuat kapsamında gerekli iletişim onayları alınarak müşterilere iletilebilir.',
  'Müşteriler ticari elektronik ileti alma tercihlerini diledikleri zaman değiştirebilir ve verdikleri onayı geri çekebilir.',
  'Pazarlama iletişimlerine onay verilmemesi, müşterinin alışveriş yapmasına veya satış sonrası destek hizmetlerinden yararlanmasına engel oluşturmaz.',
);

export const INTELLECTUAL_PROPERTY =
  p(
    'BINDEX markasına ait özgün marka unsurları, logolar, ürün tasarımları, grafik çalışmalar, teknik çizimler, ambalaj tasarımları, ürün fotoğrafları, reklam içerikleri, internet sitesi tasarımları ve diğer özgün içerikler, ilgili fikrî ve sınai mülkiyet mevzuatı kapsamında korunur.',
    'BINDEX’in veya ilgili hak sahibinin izni olmaksızın bu içeriklerin hukuka aykırı şekilde aşağıdaki biçimlerde kullanılması yasaktır:',
  ) +
  ul('Kopyalanması,', 'Çoğaltılması,', 'Dağıtılması,', 'Ticari amaçlarla kullanılması,', 'Değiştirilmesi,', 'Taklit edilmesi,', 'Yetkisiz ürün ve ambalajlarda kullanılması.') +
  p('Üçüncü taraflara ait marka, karakter, logo, görsel ve diğer fikrî mülkiyet unsurlarının hakları ilgili hak sahiplerine aittir.', 'Kanundan kaynaklanan kullanım istisnaları ve diğer yasal haklar saklıdır.');

export const PRODUCT_IMAGES = p(
  'İnternet sitesinde yer alan ürün görselleri, ürünlerin özelliklerini ve tasarımlarını mümkün olduğunca doğru şekilde yansıtmak amacıyla hazırlanır.',
  'Kullanılan ekranın renk ayarları, görüntüleme koşulları ve üretim toleransları nedeniyle küçük görsel farklılıklar oluşabilir.',
  'Bu durum BINDEX’in ürünleri sözleşmede belirtilen niteliklere uygun şekilde teslim etme yükümlülüğünü ortadan kaldırmaz.',
  'BINDEX, gelecekte satışa sunulacak ürünlerin tasarımını, malzemelerini, ambalajlarını ve teknik özelliklerini geliştirme ve güncelleme hakkını saklı tutar.',
);

export const SITE_USE = p(
  'Kullanıcılar BINDEX internet sitesini yürürlükteki mevzuata uygun şekilde kullanmakla yükümlüdür.',
  'Sipariş işlemlerinde doğru ve güncel bilgilerin kullanılması gerekmektedir.',
  'İnternet sitesinin güvenliğini tehlikeye atan, diğer kullanıcıların haklarını ihlal eden, dolandırıcılık amacı taşıyan veya hukuka aykırı nitelikteki faaliyetlere izin verilmez.',
);

export const FORCE_MAJEURE = p(
  'Doğal afetler, savaş, yangın, salgın hastalık, ulaşım kesintileri, kamu otoritelerinin kararları ve tarafların makul kontrolü dışında meydana gelen benzeri olaylar, hizmet ve teslimat süreçlerini etkileyebilir.',
  'Bu gibi durumlarda müşteriler mümkün olan en kısa sürede bilgilendirilir.',
  'Mücbir sebep hükümleri, tüketicinin sözleşmenin sona erdirilmesi, ücret iadesi ve ilgili mevzuattan kaynaklanan diğer haklarını ortadan kaldırmaz.',
);

export const DISPUTES = p(
  'BINDEX, müşteri şikâyetlerinin ve uyuşmazlıkların mümkün olduğunca hızlı, adil ve müşteri memnuniyeti odaklı şekilde çözümlenmesini amaçlamaktadır.',
  'Müşteriler ürün ve hizmetlere ilişkin taleplerini BINDEX müşteri hizmetleri üzerinden iletebilir.',
  'Uyuşmazlıkların çözümlenememesi halinde tüketiciler, ilgili yıl için belirlenen parasal sınırlar ve başvuru koşulları çerçevesinde yetkili Tüketici Hakem Heyetlerine veya Tüketici Mahkemelerine başvurabilir.',
  'Dava şartı arabuluculuğa ilişkin mevzuat hükümleri saklıdır.',
);

export const UPDATES = p(
  'BINDEX, yürürlükteki mevzuat değişiklikleri, teknolojik gelişmeler ve hizmet süreçlerindeki güncellemeler doğrultusunda işbu politika metnini güncelleyebilir.',
  'Güncellenen metinler internet sitesi üzerinden yayımlanır.',
  'Yapılan değişiklikler, tüketicilerin daha önce kurulmuş sözleşmelerden kaynaklanan haklarını geriye dönük olarak sınırlandırmaz.',
);

export const RIGHTS_RESERVED = p(
  'İşbu metinde yer alan hiçbir hüküm, tüketicilerin Türkiye Cumhuriyeti mevzuatından kaynaklanan emredici haklarını ortadan kaldıracak veya sınırlandıracak şekilde yorumlanamaz.',
  'İşbu metin ile yürürlükteki emredici mevzuat arasında farklılık bulunması halinde ilgili mevzuat hükümleri uygulanır.',
);

export const COMMITMENT = `${p(
  'BINDEX olarak amacımız yalnızca koleksiyon aksesuarları üretmek değil, koleksiyoncuların değer verdikleri ürünleri güvenle muhafaza edebilecekleri, yüksek kalite standartlarını benimseyen ve uzun ömürlü kullanım deneyimi sunan bir marka oluşturmaktır.',
  'Ürün geliştirme, malzeme seçimi, üretim, kalite kontrol ve satış sonrası destek süreçlerimizde müşteri memnuniyetini ön planda tutmayı hedefliyoruz.',
  'Müşterilerimizle güvene, şeffaflığa, dürüstlüğe ve karşılıklı saygıya dayalı uzun vadeli ilişkiler kurmayı amaçlıyoruz.',
)}
<p lang="en"><strong>Designed for Collectors. Built to Protect.</strong></p>`;
