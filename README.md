<p align="center">
  <img src="docs/assets/banner-hero.svg" alt="Kamu Bildirim Sepeti: 6 Resmî Kaynak, Alt Kadro Uygunluk Motoru ve 9.703 Kadroluk ÖSYM KPSS Arşivi" width="100%" />
</p>

<p align="center">
  <a href="https://kpssportal.ozunekmekci.workers.dev"><strong>Canlı Uygulamayı Aç</strong></a>
  &nbsp;&middot;&nbsp;
  <a href="docs/PROJECT_REPORT_AND_PROPOSAL.md"><strong>Detaylı Rapor &amp; Proposal</strong></a>
  &nbsp;&middot;&nbsp;
  <a href="docs/ROADMAP.md"><strong>Yol Haritası</strong></a>
  &nbsp;&middot;&nbsp;
  <a href="docs/PROGRESS.md"><strong>İlerleme Defteri</strong></a>
  &nbsp;&middot;&nbsp;
  <a href="HANDOFF.md"><strong>Handoff Özeti</strong></a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Canl%C4%B1_Durum-6%2F6_Kaynak_Sa%C4%9Fl%C4%B1kl%C4%B1-047857?style=flat-square" alt="Canlı Durum: 6/6 Kaynak Sağlıklı" />
  <img src="https://img.shields.io/badge/Yol_Haritas%C4%B1-%2584%2C5_Tamamland%C4%B1-B91C1C?style=flat-square" alt="Yol Haritası: %84,5 Tamamlandı" />
  <img src="https://img.shields.io/badge/%C3%87ekirdek_%C3%9Cr%C3%BCn-%2595_Haz%C4%B1r-059669?style=flat-square" alt="Çekirdek Ürün: %95 Hazır" />
  <img src="https://img.shields.io/badge/Vitest-474%2F474_Ge%C3%A7ti-1D4ED8?style=flat-square" alt="Vitest: 474/474 Geçti" />
  <img src="https://img.shields.io/badge/Next.js_16-Cloudflare_Workers_%2B_D1-0F172A?style=flat-square" alt="Next.js 16 + Cloudflare Workers + D1" />
  <img src="https://img.shields.io/badge/Mobil-iOS_v0.6.2_%2B_Android_TWA-334155?style=flat-square" alt="Mobil: iOS v0.6.2 + Android TWA" />
</p>

---

## Kamu Bildirim Sepeti Nedir?

Türkiye'de kamu personeli alımı, memuriyet, 4/B sözleşmeli personel, akademik kadro ve kamu işçisi ilanları **altı farklı resmî portal** ve günlük **Resmî Gazete PDF ekleri** arasında dağınık biçimde yayımlanır. Adaylar her gün onlarca sayfayı tek tek taramak, 10-30 sayfalık taranmış PDF kılavuzlarının içinde kendi bölümlerini, KPSS puan türlerini, ehliyet veya özel şartlarını aramak ve iptal/süre uzatım duyurularını kaçırmamak zorunda kalır.

**Kamu Bildirim Sepeti**, bu sorunu uçtan uca çözen çok platformlu bir kamu ilan takip, alt kadro uygunluk eşleştirme ve KPSS arşiv analiz platformudur:

- **6 Resmî Kaynak Tek Akışta, 0 Eksik:** Kariyer Kapısı, SBB Kamu İlan, İŞKUR (81 il), Resmî Gazete günlük PDF ekleri, Basın İlan Kurumu (`ilan.gov.tr`) ve Yerel Yönetimler Genel Müdürlüğü tek bir temiz, tekilleştirilmiş akışta birleşir.
- **Dakikalık Kontrol ve Anlık Web Yansıması:** Öncelikli kaynaklar (SBB ve Kariyer Kapısı) her **1 dakikada** kontrol edilir; yeni ilan geldiğinde saniyeler içinde Cloudflare D1'e yazılır ve açık tarayıcı sekmeleri mevcut arama/filtreyi bozmadan **15 saniyede bir** otomatik yenilenir.
- **PDF + Türkçe OCR ile Alt Kadro Eşleştirme:** Yalnızca başlığa bakmak yerine resmî PDF ve alt ilan verilerinden mezuniyet düzeyi, bölüm, nitelik kodu, KPSS puan türü/taban puanı, ehliyet ve yaş şartları çıkarılır; adayın profiliyle kadro bazında karşılaştırılır.
- **9.703 Kadroluk ÖSYM KPSS Arşivi (`/kpss-arsivi`):** Merkezi yerleştirme verileri (`30.431` toplam kontenjan, 81 il ve nitelik kodları) tarayıcı içi milisaniye düzeyinde arama ile sunulur.

> **Resmî Kaynak ve Bağlayıcılık Bildirimi:** Her ilanın güncel, eksiksiz ve hukuken bağlayıcı metni ilgili kamu kurumunun resmî internet sitesinde veya resmî portalında yayımlanan metindir. Kamu Bildirim Sepeti üzerinde gösterilen özet bilgiler ile resmî kaynak arasında farklılık bulunması hâlinde her zaman resmî kaynak esas alınır.

---

## Projede Neredeyiz? Yüzdelik İlerleme Panosu

<p align="center">
  <img src="docs/assets/infographic-progress.svg" alt="Kamu Bildirim Sepeti Yüzdelik Tamamlanma ve İlerleme Panosu" width="100%" />
</p>

Yüzdeler tahmin değil, [docs/ROADMAP.md](docs/ROADMAP.md) ve [docs/PROGRESS.md](docs/PROGRESS.md) üzerindeki doğrulanmış teslimatların 10 fazlık açık hesabıdır:

| Aşama / Alan | Durum | İlerleme | Tamamlanan Çıktılar ve Kalan Adımlar |
| --- | --- | :---: | --- |
| **Faz 1 - 5 · Çekirdek SaaS, KVKK & Web Push** | Tamamlandı | **%100** | Kimlik (PBKDF2/HMAC), KVKK 6698 self-servis silme, 9.703 KPSS arşivi, `/analiz`, 81 il SEO, RFC 8291/8292 Web Push, Chromium denetimi |
| **Faz 6 - 7 · 6 Resmî Kaynak, PDF/OCR & Alt Kadro** | Tamamlandı | **%100** | 6 resmî bağlayıcı, `pdftotext` + Tesseract Türkçe OCR, 657 DMK gürültü ayıklama, 11 D1 migrasyonu, 3 adlandırılmış Premium aday profili |
| **Faz 9 · Performans, İndeksleme & Dakikalık Tazelik** | Canlıda | **%90** | Worker paketi `-%73,2` (`6,44 MiB`), D1 temizlik okuması `3,56M -> 1`, 6/6 kaynak `current`, `198/198` doğrulama · **Kalan:** 7/24 bağımsız VPS sunucusu ve 7 günlük ölçüm |
| **Mobil Ekosistem (iOS Native & Android TWA)** | Derlendi | **%75** | Native SwiftUI iOS `v0.6.2 (10)` SideStore CI'da (15 sn canlı yenileme + 6 kaynaklı sağlık), Android API 36 APK/AAB derlendi · **Kalan:** Fiziksel iPhone/Android kabul testi ve Play App Signing SHA-256 |
| **Faz 8 · Canlı Gelir Aktivasyonu (Ödeme & E-posta)** | Bilinçli Demo | **%35** | `iyzico`, `Stripe`, `Resend`, `MailChannels` adaptörleri ve webhook doğrulamaları hazır · **Kalan:** Canlı anahtarların ürün olgunlaştığında açılması |
| **Faz 10 · Programatik SEO, Play Yayını & B2B** | Sıradaki Faz | **%20** | Çoklu aday profili altyapısı hazır · **Kalan:** `/nitelik/[kod]`, `/kurum/[slug]` SEO sayfaları, Play mağaza yayını ve B2B danışmanlık paneli |
| **GENEL TOPLAM (Faz 1 - 10 Ortalaması)** | **Üretimde** | **%84,5** | **Canlı Çekirdek Ürün Hazırlığı: %95** (`474/474` test, `54` rota, `28` API ucu, `6/6` sağlıklı kaynak) |

---

## Canlı Uygulamadan Gerçek Görseller

Aşağıdaki tüm ekran görüntüleri doğrudan canlı dağıtımdan ([kpssportal.ozunekmekci.workers.dev](https://kpssportal.ozunekmekci.workers.dev)) alınmıştır.

### 1. Canlı İlan Akışı: Açık ve Koyu Tema (WCAG AA)
Dakikalık kaynak tazelik şeridi, `Açık (144)`, `Yaklaşan (38)`, `Kapalı (360)` ve `Son Eklenenler (542)` sekmeleri, iç istihdam taksonomisi (`Memur A/B`, `Sözleşmeli 4/B`, `Akademik`, `Kamu İşçi`, `Askerî & Kolluk`), `Mülakatsız (KPSS)` hızlı filtresi ve tek tık arama alarmı:

<table>
  <tr>
    <td width="50%">
      <img src="docs/assets/screenshot-home-light.png" alt="Kamu Bildirim Sepeti Açık Tema Ana Sayfa" />
      <p align="center"><sub><strong>Açık Tema (1440x1080):</strong> 6 canlı kaynak, filtre çubuğu ve Resmî Gazete PDF ilanları</sub></p>
    </td>
    <td width="50%">
      <img src="docs/assets/screenshot-home-dark.png" alt="Kamu Bildirim Sepeti Koyu Tema Ana Sayfa" />
      <p align="center"><sub><strong>Koyu Tema (1440x1080):</strong> WCAG AA kontrastlı koyu yüzey ve keskin 1px kenarlıklar</sub></p>
    </td>
  </tr>
</table>

### 2. Çoklu Kaynak Doğrulaması ve Alt Kadro Tablosu (`/ilan/[id]`)
Aynı kamu alımı birden fazla resmî kaynakta yayımlandığında yinelenen kart açılmaz; tek bir kanonik kayıtta birleşir ve alt kadrolar puan/öğrenim/sınav türü bazında ayrıştırılır:

<p align="center">
  <img src="docs/assets/screenshot-detail.png" alt="Karayolları Genel Müdürlüğü Çoklu Kaynak ve 10 Alt Kadro Detay Sayfası" width="96%" />
</p>

### 3. Canlı Kaynak Sağlığı Panosu, Veri Analizi (`/analiz`) ve Mobil Deneyim (`390x844`)
<table>
  <tr>
    <td width="73%" valign="top">
      <img src="docs/assets/screenshot-analiz.png" alt="Kamu Bildirim Sepeti Analiz ve 6 Kaynak Canlı Sağlık Panosu" />
      <p align="center"><sub><strong>/analiz:</strong> 9.703 arşiv kadrosu, 30.431 kontenjan, 81 il ve 6/6 <em>Sağlıklı</em> kaynak telemetrisi</sub></p>
    </td>
    <td width="27%" valign="top">
      <img src="docs/assets/screenshot-mobile-light.png" alt="Kamu Bildirim Sepeti 390x844 Mobil Görünüm" />
      <p align="center"><sub><strong>Mobil (390x844):</strong> 0 yatay taşma ve &gt;= 44px dokunma hedefleri</sub></p>
    </td>
  </tr>
</table>

---

## Gerçek Üretim Örnekleriyle Neler Yapabiliyor?

### Örnek 1: 3 Resmî Kaynaktan Tek Kanonik İlana ve 10 Alt Kadroya Birleştirme
- **Gerçek Kayıt:** Karayolları Genel Müdürlüğü 14 Sözleşmeli Personel Alımı ([canlı detay](https://kpssportal.ozunekmekci.workers.dev/ilan/kariyer_kapisi-kariyer_kapisi-8b27a0d4-9c23-4999-92f2-90964dfa52f2)).
- **Ne Oldu?** Aynı alım **Kariyer Kapısı**, **SBB Kamu İlan** ve **İŞKUR** üzerinde ayrı ayrı yayımlandı. Sistem üçünü tek kayıtta birleştirdi (`Çoklu Resmî Kaynak Doğrulaması: 3 Kaynak`), PDF ve alt ilan verilerinden **10 alt kadroyu** (Elektrik-Elektronik, İnşaat, Harita Mühendisi vb.), **P3 (70)** puan barajını ve **Mülakatsız** sınav türünü otomatik çıkardı.

### Örnek 2: Taranmış SBB PDF'inden Türkçe OCR ile Koşul Çıkarımı
- **Gerçek Kayıt:** Bozköy Belediye Başkanlığı İtfaiye Eri Alımı (`sbb-19e513b2ca14a4ca`, `pdfMethod: "ocr"`, `8.553` karakter).
- **Ne Oldu?** Metin katmanı olmayan taranmış PDF kılavuzu `pdftoppm` + `tesseract -l tur` ile okundu; sistem şehir (`NİĞDE`), kontenjan (`1`), öğrenim (`Lisans`), KPSS (`P3`, taban `65`), ehliyet (`C`), yaş (`<= 30`) ve 3 ilgili bölümü (`Egzersiz ve Spor Bilimleri`, `Spor Yöneticiliği`, `Antrenörlük Eğitimi`) çıkardı; ayrıca 27 Kasım Resmî Gazete iptal duyurusu geldiğinde her iki kaynak kopyasını otomatik kapatıp resmî iptal bağlantısını ekledi.

### Örnek 3: Tek Resmî Gazete PDF'inden Birden Fazla Alım ve Süre Uzatımı Ayrıştırma
- **Gerçek Kayıt:** 12 Aralık 2026 Resmî Gazete Çeşitli İlanlar dizini (9 PDF).
- **Ne Oldu?** `scripts/gazette.ts` aynı PDF içindeki **Kırklareli Üniversitesi Öğretim Üyesi** ve **Öğretim Elemanı** alımlarını iki ayrı açık ilan (`2026-12-26` son başvuru) olarak ayırdı; ihale yasaklama ve koruma alanı kararlarını eledi; İçişleri Bakanlığı **Süre Uzatım İlanı**, Aydın Adnan Menderes Üniversitesi **İptal İlanı** ve Kocaeli Sağlık ve Teknoloji Üniversitesi **Düzeltme İlanı** kayıtlarını ayrı takip duyurusu olarak D1'e işledi.

### Örnek 4: Yıl Geçişi Koruması (Ocak 2027 Yaklaşan İlanlar)
- **Gerçek Kayıt:** Bozköy, Zeytinburnu, Safranbolu, Gerede, Mucur, Gelir İdaresi Başkanlığı, Bursa Büyükşehir ve Başyayla belediyelerinin Kasım-Aralık'ta yayımlanan Ocak 2027 başvuruları.
- **Ne Oldu?** Yıl içermeyen `"18 Ocak - 20 Ocak"` tarih aralıkları artık ilan tarihine göre en yakın takvim yılına (`2027`) hizalanır; `sbbLegacyHashes` haritası sayesinde önceden bu ilanları kaydeden kullanıcıların bağlantıları ve belge listeleri kırılmadan `Yaklaşan İlanlar` sekmesine taşınır.

---

## Sistem Mimarisi ve Gerçek Zamanlı Veri Boru Hattı

<p align="center">
  <img src="docs/assets/infographic-architecture.svg" alt="Kamu Bildirim Sepeti 6 Kaynaklı Gerçek Zamanlı Mimari İnfografiği" width="100%" />
</p>

### Doğrulanmış Mühendislik Ölçümleri

| Metrik | Önceki Durum | Güncel Üretim | İyileşme / Kanıt |
| --- | --- | --- | --- |
| **Worker Sunucu Paketi (`handler.mjs`)** | `25,2 MB` | **`6,44 MiB`** | **`-%73,2`** (`kpss_archive_summary.json` 99,2 KB özet ayrıştırması) |
| **Wrangler Toplam Yükleme / Gzip** | `28.838 KiB` / `3.479 KiB` | **`9.581 KiB` / `2.229 KiB`** | **`-%66,8`** yükleme boyutu, `33 ms` başlangıç süresi |
| **D1 30 Günlük Temizlik Okuması** | `3.560.394` satır / 24 sa | **`1` satır / sorgu** | `0011_sync_read_indexes.sql` (`idx_sync_runs_started_at`) |
| **Ana Akış JSON Boyutu (`status=acik`)** | `51.561 B` | **`29.049 B`** | **`-%43,7`** (`extractedTextExcerpt` & `evidence` kırpması) |
| **Canlı 6 Kaynak Eksiksizlik Denetimi** | `8` ters tarih + `2` bayat kaynak | **`198 / 198` (`0` eksik)** | 6/6 kaynak `current`, `cloudflare_cron` `status: "success"` |
| **Otomatik Doğrulama Kapsamı** | 30 dosya / 345 test | **`47` dosya / `474` test** | `lint`, `tsc`, `next build`, `build:worker`, `browser-audit` EXIT 0 |

---

## Sırada Ne Var? Gelecek Teklifi (Proposal)

<p align="center">
  <img src="docs/assets/infographic-proposal.svg" alt="Kamu Bildirim Sepeti Ürün Geliştirme Teklifi ve Neler Ekleyebiliriz İnfografiği" width="100%" />
</p>

Aşağıdaki özet teklif tablosunun teknik gerekçe, efor, risk ve kabul ölçütleriyle tam hâli **[docs/PROJECT_REPORT_AND_PROPOSAL.md](docs/PROJECT_REPORT_AND_PROPOSAL.md)** dosyasındadır:

| # | Öneri | Vade | Etki | Özet Kapsam |
| :-: | --- | :---: | :---: | --- |
| **1** | **7/24 Bağımsız Bulut / VPS Toplayıcı** | Kısa | Kritik | `kbs-{priority-source,gazette,ilan-gov}` servislerini sürekli açık sunucuya taşıma ve 7 günlük kesintisiz kapsama ölçümü |
| **2** | **Fiziksel iPhone & Android Push Kabulü** | Kısa | Yüksek | SideStore `v0.6.2` uçak modu soğuk açılış, yerel hatırlatıcılar ve gerçek cihaz arka plan Web Push doğrulaması |
| **3** | **Google Play TWA Yayını** | Kısa | Yüksek | `ANDROID_PLAY_CERT_SHA256` -> `/.well-known/assetlinks.json` bağlantısı ve Play test kanalı yayını |
| **4** | **`/nitelik/[kod]` ve `/kurum/[slug]` SEO** | Orta (Faz 10) | Yüksek | 7.000+ nitelik kodu ve kurum bazlı canlı ilan + geçmiş KPSS taban puan organik giriş sayfaları |
| **5** | **Otomatik İptal ve Süre Uzatım Bağlama v2** | Orta (Faz 10) | Yüksek | Resmî Gazete sayı/tarih referansı ile süre uzatımı ve iptal duyurularını asıl ilana otomatik bağlama |
| **6** | **Telegram Bot & Sınav/Evrak Takvimi** | Orta (Faz 10) | Yüksek | Şehir/bölüm bazlı anlık Telegram bildirimleri, mülakat/sınav/belge teslim geri sayımı |
| **7** | **Canlı Ödeme & E-posta (Faz 8)** | Uzun (Faz 8) | Gelir | Hazır `iyzico`/`Stripe` ve `Resend` adaptörlerini canlı anahtarlarla açma, tam E2E abonelik akışı |
| **8** | **Kurumsal / Danışmanlık B2B Paneli** | Uzun (Faz 10+) | Gelir | KPSS kursları ve kariyer danışmanları için 50+ adaylı toplu uygunluk matrisi ve PDF/CSV rapor |
| **9** | **Kanıtlı Özel Şart Özeti & Puan Simülatörü** | Uzun | Farklılaşma | Resmî PDF madde referanslı kısa şart özeti ve 9.703 arşiv verisiyle puan yerleşme olasılığı tahmini |

---

## Resmî Kaynaklar ve KVKK 6698 Uyumluluğu

### İzlenen 6 Resmî Kaynak + ÖSYM Arşivi
1. **Kariyer Kapısı:** https://kariyerkapisi.gov.tr (JSON API + alt kadro/şart zenginleştirme, 1 dk hedef kontrol)
2. **SBB Kamu İlan:** https://kamuilan.sbb.gov.tr/ (deterministik ID, Referer-safe yönlendirme + PDF/OCR, 1 dk hedef kontrol)
3. **İŞKUR Kamu Memur:** https://www.iskur.gov.tr/ilanlar/kamu-memur-alim-ilanlari/ (81 il tam tarama + harita sayı doğrulaması)
4. **T.C. Resmî Gazete:** https://www.resmigazete.gov.tr/ (günlük Çeşitli İlanlar PDF + Türkçe OCR, çoklu alım & takip ayrımı)
5. **Basın İlan Kurumu (`ilan.gov.tr`):** https://www.ilan.gov.tr/ilan/kategori/8/kamu-akademik-personel (yerel headless Chromium + tarih doğrulaması)
6. **Yerel Yönetimler Genel Müdürlüğü:** https://yerelyonetimler.csb.gov.tr/duyurular (belediye/il özel idaresi memur-zabıta-itfaiye alımları)
7. **ÖSYM KPSS Arşivi (`/kpss-arsivi`):** 9.703 merkezi yerleştirme kadrosu, 30.431 kontenjan, taban puan ve nitelik kodu arama

### KVKK 6698 ve Güvenlik İlkeleri
- **Toplanan 5 Veri Kategorisi:** Ad *(isteğe bağlı)*, E-posta adresi, Kullanıcı kimlikleri, Telefon numarası *(isteğe bağlı)*, Profil bilgileri (eğitim, bölüm, KPSS puanı, tercihler).
- **Veri Paylaşımı ve Aktarım:** Üçüncü taraflarla kişisel veri paylaşımı yapılmaz; tüm trafik HTTPS/TLS ile şifrelenir, parolalar Edge uyumlu Web Crypto `PBKDF2` SHA-256 ile özetlenir, oturumlar `HttpOnly` + `SameSite=Lax` HMAC-SHA256 çereziyle korunur.
- **Self-Servis Kalıcı Hesap Silme:** Kullanıcılar `/ayarlar` veya `DELETE /api/account` (`'SIL'` onayıyla) üzerinden tüm ilişkili kayıtlarını (`ON DELETE CASCADE`) anında kalıcı olarak silebilir ([/gizlilik-politikasi#hesap-silme](https://kpssportal.ozunekmekci.workers.dev/gizlilik-politikasi#hesap-silme)).

---

## Hızlı Başlangıç ve Geliştirici Komutları

<details>
<summary><strong>Yerel kurulum, doğrulama komutları, D1 migrasyonları ve dağıtım adımlarını aç</strong></summary>

### Yerel Geliştirme
```bash
npm install
npm run dev
```
Yerel geliştirme ve testlerde D1 bağlamı yoksa `src/modules/db/` otomatik olarak bellek içi `MemoryDbAdapter` adaptörüne düşer; Cloudflare Workers üretiminde ise D1 yokluğunda fail-closed (`503`) davranır.

### Doğrulama Kapıları
```bash
npx vitest run --no-file-parallelism   # 47 dosya, 474 test
npm run lint                           # ESLint
npx tsc --noEmit                       # TypeScript tip kontrolü
npm run build                          # Next.js 16 üretim derlemesi (54 rota)
CIRCLE_NODE_TOTAL=1 npm run build:worker
CIRCLE_NODE_TOTAL=1 npx wrangler deploy --dry-run
node scripts/browser-audit.mjs         # 14 rota + 20/20 matris + 5/5 R-35 Chromium denetimi
```

### Canlı Kaynak Senkronizasyonu ve Yerel `systemd` Servisleri
```bash
npm run probe:sources                                              # Canlı kaynak tanılama
npm run sync:remote -- --dry-run --priority-only --include-supplemental
npm run sync:remote -- --dry-run --gazette-only                    # Günlük Resmî Gazete PDF taraması
npm run sync:remote -- --dry-run --ilan-gov-only                   # Yerel Chromium ilan.gov.tr taraması
```
Linux kullanıcı servis şablonları `scripts/systemd/` altındadır:
- `kbs-priority-source.{service,timer}`: Her dakika SBB + Kariyer Kapısı (`--minute-check`), 5. dakikalarda tam eşitleme + `yerel_yonetimler` + PDF/OCR
- `kbs-gazette.{service,timer}`: 5 dakikada bir günlük Resmî Gazete PDF taraması
- `kbs-ilan-gov.{service,timer}`: 20 dakikada bir yerel Chromium `ilan.gov.tr` taraması

### Cloudflare D1 Migrasyonları (`0001..0011`) ve Dağıtım
```bash
bash scripts/setup-cloudflare.sh --generate-vapid
npx wrangler d1 migrations apply kamu_bildirim_sepeti --local
npx wrangler d1 migrations apply kamu_bildirim_sepeti --remote
CIRCLE_NODE_TOTAL=1 npx wrangler deploy
```
Gerekli ortam değişkenlerinin tam listesi `.env.example` dosyasındadır (`SESSION_SECRET`, `CRON_SECRET`, `SOURCE_INGEST_SECRET`, `VAPID_*`, `RESEND_API_KEY`, `STRIPE_*`, `IYZICO_*`).

</details>

---

## Dokümantasyon Haritası
- **[docs/PROJECT_REPORT_AND_PROPOSAL.md](docs/PROJECT_REPORT_AND_PROPOSAL.md):** Yönetici özeti, faz bazlı ilerleme analizi, canlı mühendislik ölçümleri ve detaylı ürün geliştirme teklifi (Proposal)
- **[docs/ROADMAP.md](docs/ROADMAP.md):** Faz 1-10 ürün, mobil ve altyapı yol haritası
- **[docs/PROGRESS.md](docs/PROGRESS.md):** Doğrulanmış kilometre taşları ve canlı ölçüm defteri
- **[docs/RELIABILITY_PLAN.md](docs/RELIABILITY_PLAN.md):** Güvenilirlik denetimi ve saha iyileştirme kayıtları
- **[HANDOFF.md](HANDOFF.md)** ve **[AGENTS.md](AGENTS.md):** Canlı durum devir özeti, mimari modül haritası ve çoklu AI ajan direktifleri
- **[ios/README.md](ios/README.md)** ve **[android/README.md](android/README.md):** Native iOS SwiftUI (`v0.6.2`) ve Android TWA derleme kılavuzları
