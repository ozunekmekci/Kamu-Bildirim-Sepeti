# Kamu Bildirim Sepeti: Durum Raporu ve Ürün Geliştirme Teklifi (Proposal)

- **Tarih:** 12 Aralık 2026
- **Canlı Adres:** https://kpssportal.ozunekmekci.workers.dev
- **Aktif Üretim Sürümü:** Worker `027e5f1d-eb86-4e47-aadc-373aac75f829` · D1 `0001..0011` · iOS `v0.6.2 (10)` · Android TWA API 36
- **Genel İlerleme:** **%84,5** (10 fazlık yol haritası ortalaması) · **%95** (Canlı çekirdek ürün hazırlığı)

---

## 1. Yönetici Özeti

**Kamu Bildirim Sepeti**, Türkiye'deki kamu istihdam ilanlarını tek bir güvenilir merkezde toplayan, resmî PDF kılavuzlarını metin ve Türkçe OCR ile ayrıştırıp adayın mezuniyet, bölüm, KPSS puanı ve özel şartlarına göre **kadro bazında** eşleştiren çok platformlu bir SaaS uygulamasıdır.

12 Aralık 2026 itibarıyla platformun çekirdek web, veritabanı, 6 resmî kaynak toplayıcısı, PDF/OCR boru hattı, Web Push ve KVKK 6698 altyapısı **canlı üretimde** çalışmaktadır:

- **6/6 Resmî Kaynak Sağlıklı (`coverageStatus: "current"`):** Kariyer Kapısı, SBB Kamu İlan, İŞKUR (81 il), Resmî Gazete günlük PDF ekleri, Basın İlan Kurumu (`ilan.gov.tr`) ve Yerel Yönetimler Genel Müdürlüğü.
- **Sıfır Eksik İlan Doğrulaması:** 6 canlı resmî kaynaktan okunan **198** güncel ilanın tamamı üretim Cloudflare D1 veritabanı ile birebir karşılaştırılmış ve **0 eksik ilan** doğrulanmıştır (`542` toplam kayıt: `144` açık, `38` yaklaşan, `360` kapalı).
- **Dakikalık Tespit ve Anlık Arayüz Güncellemesi:** Öncelikli kaynaklar (SBB ve Kariyer Kapısı) dakikada bir kontrol edilir; yeni kayıtlar saniyeler içinde D1'e aktarılır ve açık web sekmeleri 15 saniyede bir tek indeksli `?revisionOnly=1` denetimiyle otomatik yenilenir.
- **Doğrulanmış Yazılım Kalitesi:** `47` test dosyasında **`474/474` geçen test**, sıfır lint/TypeScript hatası, `54` Next.js üretim rotası ve 14 rota + 20/20 tema/ekran matrisinde `[AUDIT PASSED]` headless Chromium denetimi.

<p align="center">
  <img src="assets/infographic-progress.svg" alt="Yüzdelik Tamamlanma Panosu" width="100%" />
</p>

---

## 2. Şeffaf İlerleme Hesabı (Faz 1 - Faz 10)

Genel tamamlanma oranı olan **%84,5**, aşağıdaki 10 fazın ağırlıksız aritmetik ortalamasıdır (`845 / 1000`). Ayrıca mobil ekosistemin (iOS Native + Android TWA) bağımsız durumu **%75**, canlı çekirdek ürün hazırlığı ise **%95** olarak izlenir.

| Faz | Kapsam | Tamamlanma | Kanıt ve Kalanlar |
| --- | --- | :---: | --- |
| **Faz 1** | Çekirdek SaaS MVP, eşleştirme motoru, KVKK, KPSS arşivi | **%100** | 9.703 KPSS kadrosu (`/kpss-arsivi`), Web Crypto oturum, self-servis hesap silme, Açık/Koyu WCAG AA arayüz |
| **Faz 2** | Canlı D1, Cron, e-posta/ödeme adaptör mimarisi, hesap akışları | **%100** | `DatabaseAdapter`, `EmailAdapter`, `PaymentAdapter` arayüzleri, `/eposta-dogrula`, `/sifre-sifirla` tamamlandı |
| **Faz 3** | Web Push (RFC 8291/8292), `/analiz`, 81 il & kaynak SEO | **%100** | Sıfır bağımlılık ES256 VAPID gönderici, `/sehir/[slug]`, `/kaynak/[slug]`, profil senaryo karşılaştırması |
| **Faz 4** | Operasyonel hazırlık, `/api/health`, kurulum betikleri | **%100** | `scripts/setup-cloudflare.sh`, 17 değişkenli `.env.example`, `/ayarlar` altyapı hazırlığı çipleri |
| **Faz 5** | Worker `scheduled()` Cron, kaynak probu, tarayıcı denetimi | **%100** | `custom-worker.mjs`, `npm run probe:sources`, `scripts/browser-audit.mjs` (R-35) |
| **Faz 6** | Canlı Cloudflare D1 + Workers yayını, CPU optimizasyonu | **%100** | `kamu_bildirim_sepeti` D1 (`EEUR`), `/kpss-arsivi` istemci tarafı dinamik yükleme (`15 ms` startup) |
| **Faz 7** | Yapısal 6 kaynak, PDF+OCR, alt kadro eşleştirme, çoklu profil | **%100** | `0004..0010` migrasyonları, 657 DMK standart kalıp filtresi, 3 adlandırılmış Premium profil, belge işaretleri |
| **Faz 8** | Canlı ödeme (`iyzico`/`Stripe`), `Resend` e-posta, Telegram | **%35** | Adaptörler ve fail-closed HMAC webhook doğrulaması hazır; kullanıcı kararıyla ürün olgunlaşana dek demoda tutuluyor |
| **Faz 9** | Performans, D1 indeksleme, 6/6 kaynak eksiksizliği, 1 dk tazelik | **%90** | Paket `-%73,2`, D1 temizlik okuması `3,56M -> 1`, 6/6 kaynak `current` · **Kalan (%10):** 7/24 bağımsız VPS ve 7 günlük ölçüm |
| **Faz 10** | Büyüme SEO (`/nitelik`, `/kurum`), Android Play TWA, B2B | **%20** | 3 aday profili hazır; Android APK/AAB derlendi · **Kalan (%80):** Yeni SEO rotaları, Play mağaza yayını, B2B danışmanlık paneli |

---

## 3. Teknik Mimari ve Canlı Performans Bulguları

<p align="center">
  <img src="assets/infographic-architecture.svg" alt="6 Kaynaklı Gerçek Zamanlı Sistem Mimarisi" width="100%" />
</p>

### 3.1 Çözülen Kritik Güvenilirlik ve Veri Bütünlüğü Sorunları
1. **SBB Yıl Geçişi Hatası (8 Eksik İlan):** Kasım ve Aralık'ta yayımlanıp başvurusu Ocak 2027'de açılan yıl bilgisiz tarih aralıkları (`"18 Ocak - 20 Ocak"`) geçmiş yıl (`2026`) olarak ayrıştırıldığı için kapalı görünüyordu. Tarih ankrajı ilan listeleme gününe bağlandı; `sbbLegacyHashes` ile mevcut kullanıcı kayıtları korunarak 8 ilanın tamamı canlıda `2027-01` ve `yaklasan` durumuna taşındı.
2. **İŞKUR 30 İl Sınırı ve Sessiz Eksik Okuma:** `maxCities` sınırı `30`'dan `81`'e çıkarıldı. Kariyer Kapısı (`ilanCountForKurum`), SBB (`#nav2` bağlantı adedi) ve İŞKUR (SVG harita il adedi vs tablo satır adedi) uyumsuzluklarında kaynak artık temiz başarılı kaydedilmiyor; ayrıca `missingListingIds` ile yazım sonrası okunabilirlik doğrulanıyor.
3. **Resmî Gazete PDF ve İlan.gov.tr HTTP 429 Engeli:** Resmî Gazete ana sayfasının yalnızca günlük dizin (`-4.htm`) bağlantısı vermesi nedeniyle kaçan ilanlar için `scripts/gazette.ts` (PDF metin + sayfa bazlı OCR) eklendi. Cloudflare Browser Rendering'de HTTP 429 alan `ilan.gov.tr` için yerel headless Chromium ve detay önbellekli `scripts/ilan-gov.ts` devreye alındı.
4. **D1 Okuma Maliyeti ve Worker Paket Boyutu:** `kpss_records.json` Worker SSR paketinden çıkarılıp `99,2 KB` `kpss_archive_summary.json` özetine indirildi (`handler.mjs` `25,2 MB -> 6,44 MiB`). `0011_sync_read_indexes.sql` ile 24 saatte `3.560.394` satır okuyan 30 günlük temizlik sorgusu indeksli `1` satır okumaya indirildi.
5. **Anlık Arayüz Yansıması:** Anonim `s-maxage=60` Edge önbelleği kaldırılarak `Cache-Control: private, no-store` yapıldı; `GET /api/announcements?revisionOnly=1` tek indeksli sorgusuyla açık sekmelerin 15 saniyede bir mevcut filtreleri koruyarak yenilenmesi sağlandı.

### 3.2 Platform Bazlı Yetenek Matrisi

| Özellik | Web + PWA | Native iOS (`v0.6.2`) | Android TWA |
| --- | :---: | :---: | :---: |
| 6 Resmî Kaynak + Canlı Tazelik & Çoklu Kaynak Doğrulaması | Canlı | Canlı | Canlı (TWA) |
| Alt Kadro Tablosu, Şart Kanıtları ve 657 DMK Gürültü Temizliği | Canlı | Canlı | Canlı (TWA) |
| 3 Adlandırılmış Premium Aday Profili & Profil Eşleştirme | Canlı | Canlı | Canlı (TWA) |
| Başvuru Durumu (`Hazırlanıyorum`/`Başvurdum`) & Belge İşaretleri | Canlı | Canlı | Canlı (TWA) |
| Kayıtlı Arama Alarmları & Web Push (RFC 8291/8292) | Canlı | Yerel 3g/1g/Son Gün + Takvim | Cihaz Testi Açık |
| Çevrimdışı Önbellekli Soğuk Açılış | Service Worker | Hesaba Özel `LocalCache` | TWA Önbellek |
| 9.703 Kadroluk ÖSYM KPSS Arşivi & Senaryo Karşılaştırma | Canlı | Web Görünümü / API | Canlı (TWA) |
| KVKK 6698 Self-Servis Kalıcı Hesap Silme | Canlı | Canlı | Canlı (TWA) |

---

## 4. Ürün Geliştirme Teklifi (Proposal): Neler Ekleyebiliriz?

<p align="center">
  <img src="assets/infographic-proposal.svg" alt="Ürün Geliştirme Teklifi ve Yol Haritası" width="100%" />
</p>

### Öncelik 1: Kısa Vade (Operasyonel Kesintisizlik ve Mobil Yayın)

#### Teklif 1.1: 7/24 Bağımsız Bulut / VPS Toplayıcı Geçişi (Faz 9 Kapanışı)
- **Sorun:** `kbs-priority-source`, `kbs-gazette` ve `kbs-ilan-gov` servisleri şu an geliştirici Linux makinesinde çalışıyor. Makine kapalıyken Cloudflare Cron devreye girse de resmî portalların bulut IP kısıtları (SBB 403, Kariyer Kapısı RSS, İlan.gov.tr 429) nedeniyle kapsama daralabilir.
- **Öneri:** Mevcut `scripts/systemd/` şablonlarını düşük maliyetli tek bir Türkiye çıkışlı Linux VPS'ye (1 vCPU, 1-2 GB RAM, `poppler-utils`, `tesseract-ocr-tur`, `chromium`) taşımak, 7 gün boyunca kaynak bazlı kesintisiz çekim başarısı ve yayın gecikmesi ölçümü kaydetmek.
- **Beklenen Etki:** Geliştirici bilgisayarından tamamen bağımsız 7/24 kesintisiz `6/6` kaynak tazeliği.

#### Teklif 1.2: Fiziksel Cihaz Kabulü ve Google Play TWA Yayını
- **Öneri:** SideStore `v0.6.2 (10)` sürümünü gerçek iPhone'da uçak modu soğuk açılış, takvim ekleme ve yerel bildirim akışıyla doğrulamak; Google Play Console üzerinden alınan `ANDROID_PLAY_CERT_SHA256` parmak izini `/.well-known/assetlinks.json` uç noktasına ekleyip kapalı test kanalına çıkmak.
- **Beklenen Etki:** Hem iOS hem Android kullanıcılarına tek dokunuşla kurulum ve yüksek geri dönüş oranı.

### Öncelik 2: Orta Vade (Faz 10: Organik Büyüme ve Akıllı Aday Takibi)

#### Teklif 2.1: Programatik SEO Genişlemesi (`/nitelik/[kod]` ve `/kurum/[slug]`)
- **Öneri:** Mevcut 81 il (`/sehir/[slug]`) ve 6 kaynak (`/kaynak/[slug]`) sayfalarının yanına, ÖSYM arşivindeki 7.000+ nitelik kodu (`/nitelik/4531`, `/nitelik/3011` vb.) ve kamu kurumları (`/kurum/karayollari-genel-mudurlugu`) için canlı ilanlar + geçmiş taban puan grafiği içeren dinamik sayfalar eklemek.
- **Beklenen Etki:** Reklam bütçesi gerektirmeden "4531 nitelik kodu alımları", "Karayolları sözleşmeli personel" gibi yüksek niyetli aramalardan sürekli organik aday trafiği.

#### Teklif 2.2: Otomatik İptal, Düzeltme ve Süre Uzatım Bağlama v2
- **Öneri:** `scripts/gazette.ts` şu an 12 Aralık'taki İçişleri Bakanlığı süre uzatımı ve üniversite iptal/düzeltme duyurularını ayrı kayıt olarak yakalıyor. Bir sonraki adımda Resmî Gazete metnindeki `"23.11.2026 tarihli 33439 sayılı Resmî Gazete"` ve `"18 Aralık 2026 tarihine kadar uzatılmıştır"` kalıplarını kurum + tarih eşleşmesiyle mevcut asıl ilana bağlayarak son başvuru tarihini kanıt bağlantısıyla otomatik güncellemek ve kaydeden adaylara anlık bildirim göndermek.
- **Beklenen Etki:** Başvuru süresi uzatılan veya iptal edilen ilanı anında bildiren benzersiz güvenilirlik avantajı.

#### Teklif 2.3: Telegram Bot ve Mülakat / Evrak Teslim Takvimi
- **Öneri:** Kullanıcıların şehir, bölüm ve KPSS puan türüne göre kişisel Telegram sohbetinden anlık uyarı almasını sağlayan hafif bir webhook botu; ayrıca "Başvurdum" olarak işaretlenen ilanlarda kurumun yayımladığı sonuç, mülakat takvimi ve evrak teslim duyuruları için geri sayım takibi.
- **Beklenen Etki:** Tarayıcı bildirimi açmayan adaylara ulaşım ve başvuru sonrası elde tutma (retention) artışı.

### Öncelik 3: Uzun Vade (Faz 8 Gelir Aktivasyonu, Akıllı Analiz ve B2B)

#### Teklif 3.1: Canlı Ödeme (`iyzico` / `Stripe`) ve E-posta (`Resend`) Aktivasyonu (Faz 8)
- **Öneri:** Altyapısı ve fail-closed HMAC webhook doğrulaması hâlihazırda kodlanmış olan `PaymentAdapter` ve `EmailAdapter` katmanlarını canlı anahtarlarla etkinleştirmek; uçtan uca kayıt, e-posta doğrulama, Premium yükseltme ve yenileme/iptal E2E testlerini çalıştırmak.

#### Teklif 3.2: Kurumsal / Danışmanlık B2B Çoklu Aday Paneli
- **Öneri:** Mevcut 3 aday profilli altyapıyı KPSS kursları, üniversite kariyer merkezleri ve tercih danışmanları için 50+ öğrenci profilini tek ekrandan güncel ilanlarla eşleştiren, sınıf/bölüm bazlı PDF/CSV rapor üreten kurumsal plana genişletmek.

#### Teklif 3.3: Madde Kanıtlı PDF Özel Şart Özeti ve KPSS Taban Puan Simülatörü
- **Öneri:** Karmaşık 20-30 sayfalık PDF kılavuzlarında adayın profilini doğrudan etkileyen istisna şartları (ör. YDS puanı, vardiyalı çalışma, boy/kilo, mesleki tecrübe) mutlaka sayfa ve paragraf kanıtı ile özetlemek; `9.703` kadroluk ÖSYM arşivi ve güncel kontenjan yoğunluğu üzerinden il/bölüm bazlı gerçekçi taban puan aralığı simülasyonu sunmak.

---

## 5. Teklif Önceliklendirme Matrisi

| Teklif | Uygulama Eforu | Aday Değeri | İş / Büyüme Etkisi | Önerilen Sıra |
| --- | :---: | :---: | :---: | :---: |
| 1.1 · 7/24 Bulut / VPS Toplayıcı | Düşük (1-2 gün) | Çok Yüksek | Yüksek | **1** |
| 1.2 · Fiziksel Cihaz & Play TWA | Düşük (2-3 gün) | Yüksek | Yüksek | **2** |
| 2.2 · Otomatik İptal / Süre Uzatım v2 | Orta (3-4 gün) | Çok Yüksek | Yüksek | **3** |
| 2.1 · `/nitelik/[kod]` & `/kurum/[slug]` SEO | Orta (4-5 gün) | Yüksek | Çok Yüksek | **4** |
| 2.3 · Telegram Bot & Evrak Takvimi | Orta (4-5 gün) | Yüksek | Yüksek | **5** |
| 3.1 · Canlı Ödeme & E-posta (Faz 8) | Düşük (2-3 gün) | Orta | Çok Yüksek (Gelir) | **6** |
| 3.3 · Kanıtlı Özel Şart Özeti & Simülatör | Yüksek (1-2 hafta) | Çok Yüksek | Yüksek | **7** |
| 3.2 · Kurumsal B2B Danışmanlık Paneli | Yüksek (2 hafta) | Orta | Çok Yüksek (B2B) | **8** |

---

> **Bağlayıcılık Hatırlatması:** Bu rapordaki canlı metrikler 12 Aralık 2026 tarihli üretim veritabanı ve `/api/sync/status` çıktılarından alınmıştır. Tüm kamu ilanlarında ilgili kurumun resmî duyuru metni bağlayıcıdır.
