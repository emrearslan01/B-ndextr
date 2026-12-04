# Canlıya alma

BINDEX'i canlıya almak için gereken her şey, sırasıyla. İki parça var:

- **Mağaza**: bu repo. Tek Worker; site, API ve veritabanı (`bindex`). Adresi `bindextr.com`.
- **Yönetim paneli**: [`bindex-admin`](https://github.com/emrearslan01/bindex-admin) reposu. Ayrı Worker (`bindex-admin`), adresi `admin.bindextr.com`.

Kod tarafı hazır. Aşağıda ✅ olanlar yapıldı ve test edildi. ⬜ olanları yalnızca sen yapabilirsin: hesap, anahtar, hukuki onay ya da karar gerektiriyorlar.

## Hazır olanlar

| | Ne | Nasıl doğrulandı |
| --- | --- | --- |
| ✅ | Site, sepet, ödeme akışı, sipariş takibi, iletişim, SSS, yasal sayfalar | Playwright: satın al → öde (mock) → kargola → takip, 1440 px ve 390 px |
| ✅ | Sipariş, stok, e-posta, iade mantığı | 77 API testi, 139 paylaşılan kod testi |
| ✅ | Yönetim paneli, bütün ekranlar | 18 E2E testi gerçek backend'e karşı. Hem geliştirme sunucusunda hem **canlıdaki gibi derlenmiş Worker'da** (service binding ile) çalıştırıldı |
| ✅ | Site metinlerinin panelden değiştirilmesi | E2E: panelde kaydet → sitede görünür |
| ✅ | Yanlış ayarla açılmama | Canlıda mock ödeme, console e-posta, `DEV_ADMIN_BYPASS`, eksik secret ya da eksik Access/panel ayarı varsa API 503 döner ve nedeni loga yazılır (test edildi) |
| ✅ | Admin API yalnızca panel adresinden | Canlıda `bindextr.com/api/admin/*` ve workers.dev adresi 404 döner. Erişim yalnızca `admin.bindextr.com` üzerinden, Access JWT doğrulamasıyla (test edildi) |
| ✅ | Deploy edilebilirlik | İki Worker için de `wrangler deploy --dry-run` sorunsuz |
| ✅ | CI | Her push'ta GitHub Actions: tip kontrolü, testler, build (mağazada E2E de) |

## Senin yapacakların (canlıdan önce)

### 1. İçerik ve hukuk

- ⬜ `packages/shared/src/company.ts`: şirket unvanı, adres, MERSİS, vergi dairesi ve no, KEP, telefon.
- ⬜ `/yasal/*` metinlerini avukata onaylat (`apps/web/src/legal/documents.ts`). Hepsinde `[HUKUKİ METİN – avukat onayı gerekli]` uyarısı var. Onaydan sonra uyarıyı kaldır.
- ⬜ **Açık kararlar** (aşağıda). Bunlar netleşmeden canlıya alma.

### 2. Ödeme (iyzico)

- ⬜ iyzico üye işyeri başvurusu, sandbox ve canlı API anahtarları.
- ⬜ Adapter'ın yazılması (`apps/api/src/payments/iyzico.ts`, adımlar README'de). Bu iş baştan kapsam dışı bırakıldı. Anahtarlar gelince yapılır.
- Adapter yokken mağaza canlıda **kendini kapatır** (API 503); yanlışlıkla mock ödemeyle açılamaz.

### 3. Cloudflare hesabı

- ⬜ **D1**:
  ```powershell
  pnpm exec wrangler d1 create bindex
  ```
  Çıkan `database_id`'yi `wrangler.toml`'a yaz (şu an `00000000-…` yer tutucusu duruyor), sonra:
  ```powershell
  pnpm db:migrate:remote
  ```
  ```powershell
  pnpm db:seed:remote
  ```
- ⬜ **Turnstile**: widget oluştur. Hostname'ler `bindextr.com`, test için ayrıca `bindex.<hesap>.workers.dev`. Site key `wrangler.toml` `TURNSTILE_SITE_KEY`'e, secret key secret olarak (adım 4).
- ⬜ **Resend**: `bindextr.com` alan adını ekle, SPF/DKIM kayıtlarını Cloudflare DNS'e gir, "Verified" olunca API anahtarı al.
- ⬜ **Zero Trust (Access)**: takım adı seç (`<takım>.cloudflareaccess.com`). Ücretsiz plan 50 kullanıcıya kadar yeter.

### 4. Secret'lar (mağaza)

```powershell
pnpm exec wrangler secret put TURNSTILE_SECRET_KEY
```
```powershell
pnpm exec wrangler secret put RESEND_API_KEY
```
```powershell
pnpm exec wrangler secret put PAYMENT_CALLBACK_SECRET
```

`PAYMENT_CALLBACK_SECRET` için en az 32 karakterlik rastgele bir değer üret. Bir yere yazma, yalnızca bu komuta gir. iyzico anahtarları da adapter yazılınca aynı yolla girilir.

## Kurulum sırası

Sıra önemli: panel, mağaza Worker'ına service binding ile bağlanır. Bu yüzden önce mağaza deploy edilir.

1. **Mağaza `[vars]`** (`wrangler.toml`): `TURNSTILE_SITE_KEY`, `ACCESS_TEAM_DOMAIN`. `ADMIN_ORIGINS` ve `ADMIN_URL` zaten `https://admin.bindextr.com`. `ACCESS_AUD`'u 3. adımda dolduracaksın.
2. **Mağazayı deploy et**:
   ```powershell
   pnpm run deploy
   ```
   `ACCESS_AUD` boş olduğu için API henüz 503 döner. Bu beklenen durum, site sayfaları açılır.
3. **Access uygulaması**: Zero Trust → Access → Applications → Add → Self-hosted.
   - Domain: `admin.bindextr.com`.
   - Policy: Allow, yalnızca yönetici e-postaların.
   - Kaydedince çıkan **Application Audience (AUD) Tag**'i mağazanın `wrangler.toml` `ACCESS_AUD`'una yaz ve mağazayı tekrar deploy et.
4. **Paneli deploy et** (`bindex-admin` reposunda):
   - `wrangler.jsonc` içindeki `routes` satırının yorumunu kaldır (`admin.bindextr.com`, `custom_domain: true`).
   - Sonra:
     ```powershell
     pnpm run deploy
     ```
5. **Test**:
   - `admin.bindextr.com`'u aç. Önce Access giriş ekranı gelmeli, sonra panel ve sağ altta senin e-postan.
   - `https://bindextr.com/api/admin/me` adresi **404** vermeli.
6. **Panelde ilk ayarlar**:
   - **Ayarlar**: kargo ücreti, ücretsiz kargo eşiği, kargo firmaları. Takip bağlantılarını gerçek bir takip numarasıyla dene; seed'deki Yurtiçi/Aras şablonları doğrulanmadı.
   - **Ürünler ve stok**: fiyatlar, stok modu, ön sipariş kargo metni.
   - **Site metinleri**: iletişim e-postası, Instagram/LinkedIn bağlantıları, fuar bilgisi.
7. **Alan adını taşı** (mevcut site Cloudflare Pages'te):
   1. Mağaza Worker'ını `workers.dev` adresinde dene.
   2. Worker → Settings → Domains: `bindextr.com` ve `www.bindextr.com` ekle.
   3. Pages projesindeki custom domain'leri kaldır. DNS'i Cloudflare kendisi günceller.
   4. Pages projesini silme, bir süre yedek olarak dursun.
8. **Gerçek sipariş testi**: kendine küçük tutarlı bir sipariş ver. Şunları kontrol et:
   - onay e-postası,
   - yönetici bildirimi (içindeki bağlantı panelde siparişi açmalı),
   - panelden kargola → kargo e-postası,
   - sipariş takip sayfası,
   - panelden iptal ve iade.

## Bir şey ters giderse

- **Mağazayı geri al**:
  ```powershell
  pnpm exec wrangler rollback
  ```
  Önceki sürüme döner. Panelde aynı komut `bindex-admin` reposunda çalışır.
- **Tamamen eski siteye dön**: Worker'daki custom domain'leri kaldır, Pages projesine geri ekle.
- **API 503 veriyorsa**: Worker → Logs'ta `config.invalid` satırı eksik ayarı adıyla yazar.
- **Veritabanı**: D1 Time Travel ile son 30 güne geri dönülebilir (`wrangler d1 time-travel`).

## Açık kararlar

Bunlar kod değil, iş/hukuk kararı. Cevaplanınca uygulanır.

1. **Teslimattan sonra iade (14 günlük cayma hakkı)**:
   - Şu an iade yalnızca iptal edilmiş siparişte yapılabiliyor.
   - Teslim edilmiş bir siparişte müşteri cayma hakkını kullanırsa panelde bunun bir yolu yok.
   - Önerim: "Teslim edildi → İade edildi" adımını ekleyelim. Panelde "İade (ürün geri geldi)" düğmesi olsun; ürün stoğa geri eklensin mi diye sorsun.
2. **iyzico ve T.C. kimlik no**:
   - iyzico ödeme isteğinde `identityNumber` alanı zorunlu, bizim ödeme formunda TCKN isteğe bağlı.
   - Seçenekler: TCKN'yi zorunlu yapmak ya da iyzico'nun kabul ettiği varsayılan değeri göndermek.
   - Bu ikincisi iyzico'ya teyit ettirilmeli.
