# BINDEX — e-ticaret

Tek ürünlü (BINDEX organizer, 6 varyant) Türkiye e-ticaret sitesi. Tanıtım sayfası, 3D showroom ve
configurator birebir korunur. Bunlara sepet, ödeme, sipariş takibi, yasal sayfalar ve ayrı bir yönetim paneli (`bindex-admin` reposu) eklendi.

| Katman | Teknoloji |
| --- | --- |
| Ön yüz | Astro (statik), vanilla TypeScript, React yok |
| Sunucu | Tek Cloudflare Worker: Hono `/api/*` sunar, Astro çıktısı Workers Static Assets ile gelir (aynı origin, CORS yok) |
| Veri | D1 + Drizzle ORM, drizzle-kit migration'ları |
| Doğrulama | Zod şemaları, `packages/shared` içinde tarayıcı ve API ortak kullanır |
| E-posta | Resend (canlı) / console (lokal); Türkçe HTML ve düz metin şablonlar |
| Koruma | Turnstile (ödeme, iletişim), Rate Limiting binding'leri, Cloudflare Access (admin) |
| Test | Vitest + `@cloudflare/vitest-plugin` (Workers runtime), Playwright E2E |

```
apps/web/          Astro sitesi (sayfalar, configurator, sepet, ödeme, admin arayüzü)
apps/api/          Worker: Hono uygulaması, D1 şeması, migration'lar, seed, testler
packages/shared/   para, KDV, sipariş durum makinesi, Zod şemaları, il/ilçe listesi, şirket bilgileri
e2e/               Playwright uçtan uca testleri
wrangler.toml      tek Worker yapılandırması (assets, D1, cron, rate limit)
```

## Lokal kurulum

Gerekenler: Node 22+, pnpm 10.

```bash
pnpm install
cp .dev.vars.example .dev.vars        # lokal ayarlar (mock ödeme, console e-posta, Turnstile test anahtarları)
pnpm db:migrate:local
pnpm db:seed:local
pnpm dev                              # build + wrangler dev → http://localhost:8787
```

- **Ödeme**: `PAYMENT_PROVIDER=mock` test ödeme sayfası açar, "Başarılı öde" / "Başarısız" seçilir. Sonuç, imzalı bir callback ile gelir.
- **E-posta**: `MAIL_TRANSPORT=console` e-postayı terminale yazar ve `email_log`'a kaydeder; hiçbir şey gönderilmez.
- **Yönetim paneli**: ayrı repo, [`emrearslan01/bindex-admin`](https://github.com/emrearslan01/bindex-admin) (React). Bu Worker çalışırken orada `pnpm dev` → http://localhost:5173. `DEV_ADMIN_BYPASS=true` lokalde Access'i atlar (`dev@localhost` olarak); `ADMIN_ORIGINS` panelin adresine yazma izni verir.
- **Cron**: lokalde kendiliğinden çalışmaz. Tetiklemek için `curl "http://localhost:8787/cdn-cgi/local/scheduled"`.
- Sadece arayüz geliştirmek için `pnpm dev:web` (Astro dev sunucusu, API yok).

### Komutlar

| Komut | Ne yapar |
| --- | --- |
| `pnpm typecheck` | Tüm paketlerde strict TypeScript + `astro check` |
| `pnpm test` | shared + API birim/entegrasyon testleri (Workers runtime, gerçek D1) |
| `pnpm test:e2e` | Playwright: sepet → ödeme → admin → kargo → takip (1440 ve 390 px); ilk sefer `pnpm exec playwright install chromium` |
| `pnpm db:generate` | `apps/api/src/db/schema.ts` değişince yeni migration üretir |
| `pnpm deploy` | build + `wrangler deploy` |

## Nasıl çalışıyor

**Fiyat ve para.** Tüm tutarlar tam sayı **kuruş** olarak tutulur. Fiyatlar KDV dahildir. KDV oranı ayarlardan
gelir (varsayılan %20) ve her siparişe kopyalanır. Tarayıcı yalnızca SKU ve adet gönderir; fiyat, kargo ve KDV
her zaman sunucuda hesaplanır.

**Sipariş akışı.** Bir sipariş şu sırayla işlenir:

1. Sipariş oluşturma şu sırayla yürür: rate limit → Idempotency-Key → Zod → Turnstile → stok/fiyat → rezervasyon → ödeme başlatma.
2. Stokta olan (`in_stock`) ürünler `reserved_qty` ile ayrılır. Fazla satışı bir D1 `CHECK (reserved_qty <= stock_qty)` kısıtı engeller; eşzamanlı siparişlerde bile geçerlidir.
3. Ön siparişte (`preorder`) stok düşülmez. Tahmini kargo metni ürün, sepet, sözleşme ve e-postalarda gösterilir.
4. Ödeme bildirimi geldiğinde imza, tutar, ödeme referansı ve sağlayıcı doğrulanır. Ardından tek bir atomik batch'te şunlar yapılır: rezervasyon satışa dönüşür, durum `paid` olur, olay kaydı yazılır ve e-postalar sıraya alınır.
5. 30 dakika içinde ödenmeyen sipariş cron ile `expired` olur ve rezervasyon serbest kalır.

**Durum makinesi** (`packages/shared/src/order-status.ts`):
`pending_payment → paid | payment_failed | expired`, `paid → preparing → shipped → delivered`,
`paid | preparing → cancelled → refunded`. Her geçiş `order_events`'e yazılır; admin işlemlerinin aktörü `admin:<e-posta>` olur.

**E-posta outbox.** E-postalar, siparişi değiştiren batch'in içinde `email_log`'a yazılır. Gönderim önce hemen
(`waitUntil`) denenir. Başarısız olursa cron artan aralıklarla en fazla 5 kez tekrar dener. Yönetim panelinin
"E-postalar" sayfasından elle de tekrar gönderilebilir.

**Site metinleri.** Ana sayfa, alt bilgi, iletişim, SSS ve ana sayfa SEO metinleri panelden değiştirilir. Alanların
listesi, varsayılanları ve kuralları `packages/shared/src/content.ts` içinde. Astro sayfaları varsayılan metni basar ve
öğeyi `data-content="<anahtar>"` ile işaretler; Worker HTML'i sunarken kaydedilmiş metni HTMLRewriter ile yerleştirir
(`apps/api/src/site.ts`). Bu yüzden değişiklik yeniden derleme olmadan, birkaç saniye içinde yayına girer ve arama
motorları da gerçek metni görür. Bir sorun olursa sayfa derlendiği hâliyle, varsayılan metinlerle sunulur.

**Kişisel veri.** Loglarda ad, adres, telefon, TCKN ve e-posta yer almaz (`apps/api/src/lib/log.ts` bunları
maskeler). IP adresi yalnızca tek yönlü özet (hash) olarak rate limit anahtarında kullanılır. Sipariş takibi
müşteriye il/ilçe dışında adres göstermez.

## Ortam değişkenleri

Tam liste ve açıklamalar `.dev.vars.example` dosyasında. Canlı ortamda açık değerler `wrangler.toml` `[vars]`
bölümünde durur, gizli değerler `wrangler secret put` ile girilir.

| Değişken | Tür | Canlı değer |
| --- | --- | --- |
| `ENVIRONMENT` | var | `production` |
| `SITE_URL` | var | `https://bindextr.com` |
| `PAYMENT_PROVIDER` | var | `iyzico` (adapter yazılınca) |
| `MAIL_TRANSPORT`, `MAIL_FROM`, `ADMIN_NOTIFY_EMAIL` | var | `resend`, doğrulanmış gönderici, sipariş bildirim adresi |
| `TURNSTILE_SITE_KEY` | var | Turnstile panelinden |
| `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD` | var | Access uygulamasından |
| `TURNSTILE_SECRET_KEY`, `RESEND_API_KEY`, `PAYMENT_CALLBACK_SECRET` | secret | `wrangler secret put …` |
| `DEV_ADMIN_BYPASS` | — | **Canlıda tanımlanmaz** |

Worker her istekte yapılandırmayı kontrol eder. Canlıda `DEV_ADMIN_BYPASS` tanımlıysa, `PAYMENT_PROVIDER=mock` ise,
`MAIL_TRANSPORT=console` ise ya da bir secret eksikse hiçbir isteğe hizmet vermez: 503 döner ve logda nedenini yazar.

## Canlıya kurulum (Cloudflare)

1. **D1**: `pnpm exec wrangler d1 create bindex`, ardından çıkan `database_id`'yi `wrangler.toml`'a yaz. Sonra `pnpm db:migrate:remote` ve `pnpm db:seed:remote` çalıştır. Seed tekrar çalıştırılabilir; mevcut veriyi ezmez.
2. **Secret'lar**:
   ```bash
   pnpm exec wrangler secret put TURNSTILE_SECRET_KEY
   pnpm exec wrangler secret put RESEND_API_KEY
   pnpm exec wrangler secret put PAYMENT_CALLBACK_SECRET   # 32+ rastgele karakter
   ```
3. **Turnstile**: Cloudflare panelinden bir widget oluştur (hostname `bindextr.com`). Site key'i `[vars]`'a, secret key'i secret olarak gir.
4. **Resend**: `bindextr.com` alan adını ekle ve verilen SPF/DKIM DNS kayıtlarını Cloudflare DNS'e gir. Domain "Verified" olunca API anahtarı oluştur. `MAIL_FROM` bu domainden olmalı.
5. **Yönetim paneli ve Cloudflare Access**: panel ayrı bir Worker'dır (repo: `bindex-admin`, ör. `admin.bindextr.com`).
   `/api/admin/*` isteklerini service binding ile bu Worker'a iletir.
   - Zero Trust → Access → Applications → Self-hosted: domain `admin.bindextr.com`; policy yalnızca yönetici e-postaları.
   - Uygulamanın **AUD** etiketini `ACCESS_AUD`'a, takım alanını (`<takım>.cloudflareaccess.com`) `ACCESS_TEAM_DOMAIN`'e yaz.
   - `ADMIN_ORIGINS` ve `ADMIN_URL`'yi panelin adresine ayarla (`wrangler.toml` `[vars]`).
   - Önce bu Worker'ı, sonra paneli deploy et (ayrıntılar panelin README'sinde).

   Worker her admin API isteğinde `Cf-Access-Jwt-Assertion` header'ını jose ile doğrular: imza (takım JWKS),
   issuer ve audience. Panel hiçbir yetki taşımaz; bütün veri bu doğrulanmış API'den gelir. Yazma istekleri ayrıca
   `Origin` kontrolünden geçer (bu sitenin kendi adresi ya da `ADMIN_ORIGINS`).
6. **Deploy**: `pnpm deploy`.
7. **Pages'ten Workers'a geçiş**: Mevcut site Cloudflare **Pages**'te. Yeni sistem tek bir **Worker** olarak deploy edilir.
   1. Worker'ı deploy et.
   2. `workers.dev` adresinde test et.
   3. Worker → Settings → Domains'ten `bindextr.com` ve `www` custom domain'lerini ekle.
   4. Pages projesindeki custom domain'leri kaldır.
   5. Pages projesini bir süre yedek olarak tut.

   DNS kayıtlarını Cloudflare kendisi günceller.

## Gerçek ödeme sağlayıcısı (iyzico / PayTR)

Ödeme kodu sağlayıcıdan bağımsızdır: `apps/api/src/payments/provider.ts` arayüzünü uygulayan bir adapter yeter.
`iyzico.ts` ve `paytr.ts` adım adım uygulama notları içeren iskeletlerdir. Bir sağlayıcıyı eklemek için:

1. API anahtarlarını secret olarak ekle ve `Env` tipine tanımla.
2. `createPayment` yaz: ödeme sayfası URL'si (`redirectUrl`) ve sağlayıcı referansı döner.
3. `verifyCallback` yaz. Callback'e asla tek başına güvenme; sağlayıcının API'sinden sonucu tekrar sorgula ve imzayı doğrula.
4. `refund` yaz.
5. `implemented: true` yap.
6. Sağlayıcının alan adlarını CSP'ye ekle (`apps/web/integrations/security-headers.ts`).
7. Sandbox'ta `apps/api/test/payments.test.ts` senaryolarını çalıştır, ardından `PAYMENT_PROVIDER`'ı değiştir.

Tutar karşılaştırması, çift bildirim, geç gelen bildirim ve iade kilidi sağlayıcıdan bağımsız olarak zaten hazır.

## Canlıya almadan önce kontrol listesi

- [ ] `packages/shared/src/company.ts` içindeki şirket bilgilerini doldur (unvan, adres, MERSİS, vergi, KEP, telefon).
- [ ] Tüm `/yasal/*` metinlerini avukata onaylat. Metinler `apps/web/src/legal/documents.ts` içinde ve `[HUKUKİ METİN – avukat onayı gerekli]` uyarısı taşıyor.
- [ ] Kargo ücretini ve ücretsiz kargo eşiğini ayarla: panelde **Ayarlar**. Seed değeri **0 ₺** ve yalnızca yer tutucu.
- [ ] Kargo firmalarının takip bağlantılarını gerçek bir takip numarasıyla dene. Seed'deki Yurtiçi/Aras URL şablonları doğrulanmadı.
- [ ] İl/ilçe listesini (`packages/shared/src/data/tr-il-ilce.json`, 81 il / 973 ilçe) güncel resmi listeyle karşılaştır.
- [ ] Varyant fiyatlarını, stok modunu ve tahmini kargo metnini kontrol et: panelde **Ürünler ve stok**.
- [ ] Site metinlerini panelde **Site metinleri**'nden gözden geçir (iletişim e-postası, Instagram/LinkedIn, fuar bilgisi).
- [ ] Ödeme adapter'ını yaz ve sandbox'ta tam akışı dene (başarılı, başarısız, iade).
- [ ] Resend domain doğrulaması, Turnstile hostname'i, Access policy ve AUD.
- [ ] `wrangler.toml` `[vars]` canlı değerleri; `DEV_ADMIN_BYPASS` canlıda **yok**.
- [ ] Kendine küçük tutarlı gerçek bir sipariş ver: onay e-postası, admin bildirimi, kargo e-postası ve takip sayfası.

## Yardımcı scriptler

`scripts/` altındaki scriptler görsel optimizasyonu (`pnpm images`), ikon üretimi (`pnpm icons`), QR üretimi
(`pnpm qr`) ve ekran görüntüsü kontrolü (`pnpm shots`, dev sunucusu açıkken) içindir.
