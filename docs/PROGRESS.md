# Kamu Bildirim Sepeti - İlerleme ve Devir Defteri

**Son Güncelleme:** 2026-12-12

**Aktif Faz:** Faz 9 Sprint 2 kaynak tazeliği ve aday takip akışı

## Native iOS v0.6.2 (10) Web Eşitlemesi ve Anlık Akış (Tamamlandı)

- **Anlık Yenileme ve Sunucu Sıralaması (`ios/KamuBildirimSepeti/{Portal,AnnouncementsView}.swift`):** `Cache-Control: no-cache`, `?revisionOnly=1` (`RevisionResponse`), açık ekranda 15 saniyede bir ve uygulamaya dönüldüğünde (`scenePhase == .active`) mevcut arama/filtreyi bozmadan otomatik yenileme (`FeedView` ve `MatchedAnnouncementsView`), `firstIngestedAt` ile `Son eklenen` sunucu sıralaması (`sort=newest`) ve İstanbul saatli kontrol saati bilgisi eklendi.
- **Kriter Filtreleri, Çoklu Kaynak Doğrulaması ve 6 Kaynaklı Sağlık (`ios/KamuBildirimSepeti/{AnnouncementsView,SettingsView}.swift`, `ios/project.yml`, `ios/RELEASE_NOTES.txt`):** Öğrenim düzeyi, KPSS puan türü ve ehliyet filtreleri (kayıtlı arama alarmları dâhil), çoklu resmî kaynak rozeti/bağlantıları (SBB Referer korumalı), PDF'den çıkarılan ilgili bölümler ve 6 kaynaklı `coverageStatus` / `sourceHealth` / aktarım hızı panosu eklendi.
- **Doğrulama:** [SideStore macOS Xcode CI](https://github.com/ozunekmekci/Kamu-Bildirim-Sepeti/actions/runs/48898121293) geçti; indirilen `Kamu-Bildirim-Sepeti-iOS-0.6.2-10.ipa` (`1.000.564 B`, SHA-256 `b186c696f617a673d8917518f4d4706f268c0156c2ef08d6fb39629f961b1540`) `sidestore-source.json` ile birebir doğrulandı.

## Kaynak Eksiksizliği, Dakikalık Tazelik ve Anlık Web Akışı (Tamamlandı)

- **6/6 Resmî Kaynak Kapsaması ve Eksik İlan Koruması (`src/modules/announcements/{connectors,application-status,supplemental-sources,filters,service,verified-aliases}.ts`, `src/app/api/cron/ingest/route.ts`, `src/modules/db/{types,d1-adapter,memory-adapter}.ts`):**
  - SBB yıl içermeyen Aralık-Ocak tarih aralıklarının bir yıl geriye (Ocak 2026) yazılması düzeltildi; 8 Ocak 2027 ilanı `sbbLegacyHashes` eşlemesiyle eski kayıtlı bağlantıları kırılmadan `2027-01` ve `yaklasan` durumuna taşındı.
  - İŞKUR il tarama sınırı `30`'dan `81`'e çıkarıldı; Kariyer Kapısı (`ilanCountForKurum` / eksik alan), SBB (`#nav2` bağlantı sayısı) ve İŞKUR (il haritası vs tablo sayısı) eksik okuma tespit ettiğinde kontrol kaydını temiz başarılı işaretlemiyor.
  - `missingListingIds` ile aktarım sonrası okunabilirlik doğrulaması ve `linkSupplementalListings` ile uzak aktarımda (`POST /api/cron/ingest`) çapraz kaynak tekilleştirmesi eklendi.
- **Günlük Resmî Gazete PDF, Yerel `ilan.gov.tr` ve Dakikalık Öncelikli Toplayıcı (`scripts/{gazette,ilan-gov,pdf-extract,sync-remote}.ts`, `scripts/systemd/kbs-{priority-source,gazette,ilan-gov}.{service,timer}`):**
  - Resmî Gazete ana sayfasındaki günlük `YYYYMMDD-4.htm` dizinindeki PDF'leri sayfa bazlı metin + OCR ile tarayan `--gazette-only` (`kbs-gazette.timer`, 5 dk) eklendi; 12 Aralık dizinindeki 9 PDF'ten 5 ilgili kayıt (2 açık Kırklareli Üniversitesi alımı + 3 süre uzatım/iptal/düzeltme) canlı D1'e işlendi.
  - Cloudflare Browser Run'da HTTP 429 alan `ilan.gov.tr` için yerel headless Chromium + detay önbellekli `--ilan-gov-only` (`kbs-ilan-gov.timer`, 20 dk) ve Türkçe ay isimli başvuru aralığı desteği eklendi.
  - `kbs-priority-source.timer` 1 dakikaya (`--minute-check --include-supplemental`) alındı: değişiklik yoksa ara dakikalarda yazma yapmadan çıkıyor (`priority_unchanged`), yeni ilan geldiğinde 1 dakika içinde D1'e yazıyor, 5. dakikalarda tam eşitleme, `yerel_yonetimler` ve PDF/OCR detay zenginleştirmesi çalıştırıyor.
- **Anlık Web Akışı ve Sıfır Önbellek Gecikmesi (`src/app/api/announcements/route.ts`, `src/app/page.tsx`, `src/components/AnnouncementFeed.tsx`):**
  - Anonim Edge önbelleği (`s-maxage=60`) kaldırılarak `Cache-Control: private, no-store` yapıldı; 1 indeksli okuma yapan `?revisionOnly=1` uç noktası, 15 sn / sekme görünürlüğü / çevrimiçi olma anında arama ve filtreleri koruyan otomatik yenileme ile `Son Eklenenler` (`sort=newest`) sekmesi eklendi. Kesinti anında örnek ilan ikamesi kaldırıldı.
- **Doğrulama ve Canlı Yayın:**
  - `47/47` Vitest dosyası (`474/474` test, `53.27s`), `npm run lint`, `npx tsc --noEmit`, `npm run build` (54 rota), `CIRCLE_NODE_TOTAL=1 npm run build:worker`, `wrangler deploy --dry-run` (`9581.54 KiB` / gzip `2230.96 KiB`), `node scripts/browser-audit.mjs` (`[AUDIT PASSED]`, 14 rota HTTP 200, 20/20 matriste 0 taşma, 5/5 etkileşim), `systemd-analyze --user verify`: **EXIT=0**.
  - Uzak D1'de `0010_listing_integrity.sql` ve `0011_sync_read_indexes.sql` uygulandı (`No migrations to apply`), Worker `027e5f1d-eb86-4e47-aadc-373aac75f829` (`33 ms` startup) yayımlandı ve yerel toplayıcı servisleri (`kbs-priority-source`, `kbs-gazette`, `kbs-ilan-gov`) etkinleştirildi.
  - Canlı `/api/sync/status` tüm 6 resmî kaynakta (`sbb`, `kariyer_kapisi`, `iskur`, `resmi_gazete`, `ilan_gov`, `yerel_yonetimler`) `status: "current"`, `mode: "full"`, `coverageStatus: "current"` ve `01:45:35` `cloudflare_cron` `status: "success"` (`0` hata) döndürdü.
  - 6 canlı kaynaktaki **198** resmî ilanın üretim D1 ile birebir çapraz kontrolünde **0 eksik ilan** doğrulandı; 8 Ocak 2027 SBB kaydı `2027-01` / `yaklasan`, Karayolları kanonik kaydı 3 kaynak (`iskur`, `kariyer_kapisi`, `sbb`) ve `10` kadro ile doğrulandı.

## D1 senkronizasyon okumaları

- Son 24 saatte 645 temizlik sorgusu 3.560.394 satır okudu, hiç satır silmedi. 30 günlük saklama ve beş dakikalık tarama aralığı korundu.
- Canlı 0009 şemasına `0011_sync_read_indexes.sql` bağımsız uygulandı. `sync_runs.started_at` indeksi temizlikte tarih araması ve son 10 kayıtta ters sıralı okuma sağlıyor. `idx_positions_missing_review` yalnızca inceleme alanı eksik kadroları tutuyor. İndeks kurulumu bir defada 5.879 satır yazdı.
- Canlı D1 ölçümünde aynı tarih koşulunu sayan sorgu 5.817 → 1, son 10 çalışma 11.634 → 10, eksik kadro incelemeleri 1.011 → 58, örnek Kariyer Kapısı detay adayları 1.108 → 77 satır okudu. Sağlık ve senkronizasyon durum uçları yanıt verdi.
- Boş tablo kontrolü için `LIMIT 1` ve kadro sorgusu sadeleştirmesi Worker yayını bekliyor. Wrangler migrasyon defteri 0009'da. Sonraki yayında 0010 ve 0011 sırasıyla uygulanabilir. İndeksler `IF NOT EXISTS` ile tekrarlanabilir.
- 465 test, lint, TypeScript, Next.js, Worker ve Wrangler dry-run geçti. Yerel D1'de sıralı kurulum ve 0009 üzerine indeksleri önceden kurup 0010 ve 0011'i çalıştırma doğrulandı.
- Yerel Miniflare provasında doğrudan DELETE 5.817 yerine 1 satır okudu. Canlı 01.05 TSİ turunda iki öncelikli aktarım başarılı, Cron 39 kayıtla kısmi durumda. İlan.gov.tr hız sınırında ve Yerel Yönetimler gecikmiş. Bu tur için ayrı DELETE metriği henüz görülmedi.

## Sistematik hata düzeltmesi

- 7 Aralık incelemesindeki 11 bulgunun uygulama değişiklikleri hazır. Arama sunucu sonucunu koruyor. Kariyer Kapısı özel şartları kendi kadrosuna bağlıyor. Tecil, bilgisayar dersi transkripti ve inceleme gerektiren arazi şartı ayrı değerlendiriliyor.
- Karayolları örneğinde PDF ayrıştırıcı 10 satır ve toplam 14 kontenjan çıkardı. Ayrı Kariyer Kapısı kimlikleri korunuyor. Doğrulanmış üç Karayolları kaydı için `0010_listing_integrity.sql` resmî bağlantıları, kayıtlı ilan durumunu ve belge işaretlerini birleştirir.
- D1 ve bellek eski gözlemi reddeder. Kadroya özel doğrulanmış şart değişikliği üst ilan özeti aynı kalsa da kayıt ve bildirim izine girer. Eski ayrıştırıcı sürümü detay işine yeniden alınır. Yeni ilan ve kayıtlı arama bildirimleri takip başlangıcını ve kayıtlı durumu denetler.
- iOS 0.6.1 (9) çevrimdışı soğuk açılışta hesaba özel önbelleği kullanır ve son başvuru tarihine göre sıralar. [SideStore CI](https://github.com/ozunekmekci/Kamu-Bildirim-Sepeti/actions/runs/47718943040) ve IPA bütünlük kontrolü geçti. Fiziksel cihaz kabulü açık.
- Yerel workerd D1 provası 0001–0010 migrasyonlarını, mevcut izleme verisinin aktarımını, eski paket tekrarı, kadro olayı, gönderim tekilleştirme ve yeniden kuyruğa alma akışlarını doğruladı. Canlı Worker için 0010 migrasyonu yayından önce uygulanmalı.

## Kapsama, Performans, Güvenlik ve iOS v0.6.0 (Tamamlandı)

- **PDF Eşleştirme Kapsaması (`requirements-review.ts`, `pdf-criteria.ts`):** Standart 657 DMK ve başvuru belgesi kalıplarını (`ikametgâh belgesi`, `SGK hizmet dökümü`, `deneyim şartı aranmaz`, `görevini devamlı yapmasına engel... sağlık kurulu`) ayıklayıp gerçek özel şartları koruyan filtre, kapsanan unvan temizleyici ve 25 satıra kadar çok kadrolu PDF satır tarayıcısı eklendi; `sync:remote --dry-run --priority-only --pdf-limit=8 --ocr-limit=2` provasında 8 PDF'ten 6'sı `requirementsReviewed: true` oldu (`447` kadro, `0` hata).
- **Performans, Barrel Temizliği ve D1 Bakımı (`api/announcements`, `api/sync/status`, `app/page.tsx`, `tracking/*`, `d1-adapter.ts`, `memory-adapter.ts`):** Kalan 3 `@/modules/announcements` / `service` içe aktarımı `filters.ts` üzerine alındı; liste/SSR yanıtlarından `extractedTextExcerpt` ve `evidence` kırpılarak canlı `/api/announcements?status=acik` boyutu `51.561 B`'dan `29.049 B`'a indi; anonim Edge `Cache-Control` (`s-maxage=60`/`30`), `status = 'acik'` D1 SQL itmesi ve 30 günlük `sync_runs` temizliği eklendi.
- **Auth Hız Sınırı ve Ek Kaynak İstikrarı (`rate-limit.ts`, `api/auth/{login,register,forgot-password}`, `connectors.ts`, `sync-remote.ts`):** Giriş (`15`), kayıt (`10`) ve parola sıfırlama (`6` istek / 15 dk) için IP tabanlı HTTP 429 + `Retry-After` koruması; `yerel_yonetimler` için `>= 8 sn` zaman aşımı + tek yeniden deneme ve `--include-supplemental` bayrağı eklendi.
- **iOS `v0.6.0 (8)` (`ios/KamuBildirimSepeti/*`):** `DeadlineNotifications` (`UNUserNotificationCenter` ile 3g/1g/son gün yerel son başvuru uyarıları), `LocalCache` anlık açılış önbelleği, tam profil alanları (bölüm, askerlik, ehliyet, sertifika/YDS, nitelik kodları), şifre sıfırlama/e-posta onayı ve kayıtlı arama alarmları eklendi.
- **Doğrulama:** `45/45` Vitest dosyası (`458/458` test), `lint`, `tsc --noEmit`, `npm run build`, `build:worker`, `wrangler deploy --dry-run` (`9587.84 KiB` / gzip `2230.65 KiB`), `browser-audit.mjs` (`[AUDIT PASSED]`), canlı Worker `0a6d72b6-e853-4b27-ac87-00dcf6684659` (`11 ms` startup) ve yerel `kbs-priority-source.service` (`138` güncelleme, `0` hata) doğrulandı.

## Güvenilirlik Düzeltmeleri

- Worker D1 yokluğunda kalıcı yazıyı reddediyor. Tam kaynak çekimi RSS ve 429 modlarından ayrıldı. 0009 ile başarısız kadro ayrıntıları kalıcı beklemeye alınıyor. İstanbul gün sınırı, demo e-posta sayaçları ve dönen SBB bağlantılarının çoğalması düzeltildi.
- 445 test, lint, TypeScript, Next.js, Worker, Chromium ve Wrangler dry-run geçti. Yerel workerd, migrasyonlu D1 ve bağlamı olmayan Worker ile gerçek HTTP kabulünden geçti. Web ve D1 0009 üretimde. Canlı öncelikli aktarım 138 kaydı başarıyla güncelledi. Örnek SBB kaydında 435 dönüşümlü bağlantı teke indi. Canlı geçici hesapla profil, kayıt, başvuru durumu, belge ve hesap silme doğrulandı. 23.20 TSİ otomatik Worker turu 35 kayıt aktardı ve kaynak gecikmesini kısmi durumla raporladı. [Plan ve saha örnekleri](RELIABILITY_PLAN.md#uygulama-kaydı-ve-saha-başlangıcı)

## Sistematik Güvenilirlik İncelemesi

- Üretim D1 düşüşü, kaynak tazeliği ve kapsamı, bekleyen kadro, başvuru günü, bildirim teslimi, resmî düzeltme bağlantıları ve mobil kabul için yedi bulgu ve altı adımlı plan kaydedildi. [Güvenilirlik incelemesi ve çözüm planı](RELIABILITY_PLAN.md)
- 439 test, lint, TypeScript, Next.js ve Worker derlemeleri geçti. RSS/tam çekim saati migrasyonlu SQLite ve bellek provasında, ilk 503'ün sonraki detayı geciktirmesi ve İstanbul gece yarısı ayrışması yerel provalarda yeniden üretildi.

## Aday Takibi, Ek Profiller ve Android Paketi

- `0008_candidate_followup.sql` değişiklik geçmişini, belge işaretlerini, kaynak detay kontrolünü ve hesap başına iki ek profil yuvasını D1'e ekler. Doğrulanmış son tarih değişiklikleri önceki ve yeni tarihi taşır. Sonraki duyurular kurum ve asıl ilana açık bağlantıyla ilişkilendirilir. Kayıtlı ilan olayları Web Push hedefi başına kalıcı teslim kaydı kullanır.
- Web ve iOS'ta belge hazırlığı, ilan geçmişi ve kadro şartı kanıtları var. PDF sayfası çıkarılabiliyorsa bağlantı sayfayı işaret eder. Premium ek profiller ayrı eşleşir ve yeni ilan bildiriminde eşleşen profil adları yer alır.
- Kaynak durum API'si son tam çekimin ve D1'e aktarımın yaşını ayrı kaynak için raporlar. İlan.gov.tr 429 sonrasında 60 dakika bekler. [Bağımsız GitHub çalıştırması](https://github.com/ozunekmekci/Kamu-Bildirim-Sepeti/actions/runs/47542817952) SBB'de 403, Kariyer Kapısı'nda RSS geri dönüşü gösterdi.
- Yerel D1 HTTP provasında iki hesabın belge işaretleri, ücretsiz hesap kısıtı, Premium aday seçimi, eski ve yeni son tarih, doğrulanmış iptal ve tekrar aktarımı geçti. 439 test, lint, TypeScript ve Chromium denetimi geçti.
- 21.36 TSİ'de Worker `33e2d7ea-4d7c-4d4c-99ea-81606cd16b10` ve D1 `0008` canlıdaydı. Canlı kabul provasında iki geçici hesapla belge izolasyonu, Premium erişimi ve ayrı aday eşleşmesi geçti. Geçici hesaplar silindi. 21.40 TSİ üretim Cron 36 kayıtla başarılı oldu. İlan.gov.tr son başarılı çekimi yaklaşık 260 dakika eski olduğu için gecikmeli göründü.
- Yerel öncelikli çalıştırıcının kodu `3b67375` revizyonuna alındı. 21.37 TSİ turunda 138 kayıt güncellendi. SBB ve Kariyer Kapısı tam çekim yaptı. Bilgisayardan bağımsız aktarımda SBB 403 ve Kariyer Kapısı RSS sorunu devam ediyor.
- [SideStore iOS 0.5.0 (7) yayını](https://github.com/ozunekmekci/Kamu-Bildirim-Sepeti/actions/runs/47554865260) geçti. Yayından indirilen IPA, paket kimliği, sürüm, boyut ve SHA-256 açısından SideStore kaydıyla eşleşti. SHA-256 `7e9dbac62c66e4fa5dac9d82e4fb16067e5138737180546534778e1e7213064f`.
- [Android projesi](../android/README.md) Gradle 8.13 ve API 36 ile test APK'si ile imzasız sürüm AAB'si üretti. APK imzası ve paket metadatası doğrulandı, test APK'si Android 36 emülatörüne kuruldu. Emülatörün sistem arayüzü yanıt vermediğinden tam açılış denetimi tamamlanmadı. Play sertifika parmak izi, mağaza ve fiziksel telefon doğrulaması açık.

## Altı Resmî Kaynak ve Başvuru Durumu

- İlan.gov.tr, Cloudflare Browser Run ile Kamu-Akademik Personel listesinden okunur. Başvuru aralığı yalnızca ilanın kendi metninde iki tarih açıkça bulunabiliyorsa kaydedilir. Yerel Yönetimler duyuruları bakanlığın listesinde belediye ve işe alım işaretleriyle ayrılır. Son tarihi doğrulanmayan ilanlar açık ilan ve bildirim adayı sayılmaz.
- Yeni kaynak kayıtları kendi resmî liste kimlikleriyle yinelenmez. Kurum, normalize edilmiş başlık ve son başvuru tarihi tek bir mevcut ilanla doğrulanmış eşleşme verdiğinde o ilana bağlantı eklenir. Düzeltme ve iptaller ayrı duyuru olarak korunur.
- Web ve iOS'ta başvuru durumu hesaba kaydedilir. Başvuruldu olarak işaretli kayıtlar son başvuru hatırlatmasından çıkarılır. iOS, profil eşleşmesi ayrıntısını kadro satırlarında gösterir.
- Cloudflare provasında iki yeni kaynakta ilk listeden 12'şer satır okundu. Aynı bağımsız provada SBB HTTP 403, Kariyer Kapısı API zaman aşımı, RSS HTTP 200 döndü. Yerel Yönetimler ek belgesi HTTPS zincir hatası verdi.
- 5 Aralık 14:40 TSİ üretim turunda iki yeni kaynak 12'şer kayıt çekti. D1'de 11 yeni İlan.gov.tr ve 12 Yerel Yönetimler kaydı oluştu. Selçuk Üniversitesi'nin 21 Aralık son tarihli duyurusu ikinci kayıt açmadan mevcut Kariyer Kapısı kaydına bağlandı.
- 434 test, lint, TypeScript, Next.js, Worker ve Chromium denetimi geçti. Canlı API'de başvuru durumları kaydedilip tekrar okundu. iOS `0.4.1 (6)` SideStore'da ve IPA özeti kaynak kaydıyla eşleşiyor. [iOS yayın kaydı](https://github.com/ozunekmekci/Kamu-Bildirim-Sepeti/actions/runs/47515374003)

## iOS Başvuru Takibi

- `0.4.0 (5)` ilk paketinde kayıtlı ilanlar geçerli son başvuru tarihine göre sıralanır. Bugün ve sonraki yedi gün içindeki son tarihler üst grupta görünür. İlan detayındaki Takvime ekle düğmesi, son başvuru günü için düzenlenebilir tam gün etkinliği açar.
- 429 test, lint, TypeScript, Next.js ve Worker derlemesi ile Chromium denetimi geçti. Swift tarih kontrolleri İstanbul, Los Angeles ve Auckland saat dilimlerinde geçti.
- macOS arm64 derleme ve SideStore yayını tamamlandı. İndirilen IPA, SideStore kaynağındaki sürüm, build, boyut ve SHA-256 ile eşleşti. Takvim düzenleyicisinin fiziksel iPhone kontrolü bekliyor. [Yayın kaydı](https://github.com/ozunekmekci/Kamu-Bildirim-Sepeti/actions/runs/47513132036)
- Zamanlanmış uzak aktarımda SBB HTTP 403 döndü. Kariyer Kapısı API isteği RSS'e düştü. [GitHub Actions kaydı](https://github.com/ozunekmekci/Kamu-Bildirim-Sepeti/actions/runs/47499542654)

## Canlı Worker Onarımı

- 4 Aralık 23:45 ve 23:50 TSİ turlarında öncelikli aktarım HTTP 503 aldı. `wrangler tail` durum/aktarım uç noktalarında `exceededCpu` (1102), ana sayfada `components.ComponentMod.handler is not a function` kaydetti. Uzak D1 salt okunur sorguya cevap verdi.
- Next.js üretim derlemesi Webpack'e geçirildi. `10300324-e225-4246-90ac-32dd241c43ef` önizlemesinde ana sayfa, ilan detayı, API'ler ve mobil simgeler doğrulandı. Üretime alınca site açıldı. 5 Aralık 00:00 TSİ'de öncelikli kaynaklar 139 liste kaydını yaklaşık 300,37 sn çekim aralığıyla aktardı. Worker Cron da 36 kayıtla başarılı tamamlandı.
- Durum API'lerinde tam ilan ve kadro nesneleri yerine gerekli alanlar okunuyor. Uygulama tarihi ve doğrulanmış iptal kuralları korunuyor. İlan aktarımında kaynaktan gelen sınıflandırma alanları kullanılıyor, eksik alanlar mevcut sınıflandırıcıyla tamamlanıyor. Statik derleme yerel D1 simülasyonuna bağlanmadan tamamlanıyor.
- Son Worker `f1601b59-b35f-49b8-ba33-ab088d1abc6c` üretime alındı. Ana sayfa ve indirilebilir simgeler çalıştı, canlı 390×844 Chromium kurulum denetimi geçti. 426 test ve tüm derleme kapıları geçti. Öncelikli aktarım 00:05 zamanlanmış turda ve 00:06 son sürüm provasında 139 kayıt işledi. 00:05 Worker turunda İŞKUR isteği zaman aşımına uğradı.

## Mobil Yayın Hazırlığı

- Kurulum manifestinde 192 ve 512 piksel Android/PWA simgeleri ve maskelenebilir 512 piksel simge var. iPhone için 180 piksel ana ekran simgesi eklendi. Web Push statik simge kullanıyor ve eski `/icon` adresi statik simgeye yönlendiriliyor. Gizlilik politikasında tarayıcıdan hesap silme adımları `/gizlilik-politikasi#hesap-silme` altında.
- 425 test, lint, TypeScript, Next.js ve Worker derlemesi, Wrangler paket provası ve tarayıcı denetimi geçti. Next.js ve yerel Worker'da 390×844 Chromium manifesti kurulum hatası vermeden okudu. PNG boyutları, eski simge yönlendirmesi ve herkese açık hesap silme bağlantısı doğrulandı. D1 bağlı yerel Worker'da ana sayfa ve iki denetim rotası HTTP 200 döndü.
- Canlı Worker, 23:40 TSİ'deki başarılı turun ardından 23:45 aktarımında 503 verdi. `wrangler tail` üç API rotasında `exceededCpu`, ana sayfada `components.ComponentMod.handler is not a function` kaydetti. D1'e yapılan basit salt okunur sorgu başarılı. [Mobil yayın planı](ROADMAP.md#mobil-yayın) öncesinde canlı hizmetin toparlanması ve gerçek telefonda bildirim teslimi doğrulanacak.

## Öncelikli Kaynak Aktarımı ve Aday Takibi

- SBB ve Kariyer Kapısı için `npm run sync:remote -- --priority-only`, geçici kaynak hatasında bir kez daha dener. İlan listesi ve kaynak ölçümleri PDF/OCR öncesinde D1'e aktarılır. Arka plan işleminde kadro ve ilan şartları birlikte yazılır. Worker aynı kaynağın son tam öncelikli aktarımı 12 dakikadan yeniyse yinelenen çekimi atlar.
- `0006_candidate_watch.sql`, profilde çoklu unvan, il, bölge ve isteğe bağlı kurumları saklar. Uygunluk ve tercihler aynı kadroda aranır. İlan şartı okunmamışsa, belirsizse veya profil kritik şartı karşılaştırmaya yetmiyorsa uygunluk bildirimi bekler.
- Web Push mesajı kadroyu, eşleşme gerekçesini ve başvuru tarihini taşır. İlan detayına ve tarayıcı destekliyorsa resmî kaynağa geçiş sunar. Aday, ilan ve tarayıcı aboneliği başına kalıcı teslim kaydı, eşzamanlı denemeyi önler. Geçici hata beş dakika sonra tekrar işlenebilir. Aynı iletinin tarayıcıda birikmemesi için Web Push konusu ve bildirim etiketi kullanılır.
- Öncelikli çalıştırıcı Linux `systemd` kullanıcı servisiyle tutulur. `scripts/systemd/` şablonları beş dakikalık kurulum içindir. Çalıştırıcı kodu `~/.local/share/kamu-bildirim-sepeti/collector` altında doğrulanmış bir Git revizyonundan, Node ve sabitlenen paketlerle çalışır. İlan aktarımına özel `SOURCE_INGEST_SECRET` değeri Worker ve izinleri 600 olan `~/.config/kamu-bildirim-sepeti/priority-source.env` dosyasında tutulur. İzleme için `systemctl --user list-timers kbs-priority-source.timer` ve `journalctl --user -u kbs-priority-source.service` kullanılır.
- Yerel canlı gözlem 4 Aralık 18:51 TSİ'de 132 SBB ve 35 Kariyer Kapısı kaydı gösterdi. SBB portalındaki listeleme günü ile başvuru başlangıcı ayrı alanlardır. Kariyer Kapısı liste uç noktasında başvuru ve onay tarihleri görüldü, kesin yayın saati doğrulanamadı.

- 425 Vitest testi, lint, tip kontrolü, Next.js ve Worker derlemesi, Wrangler paket provası ve Chromium denetimi geçti. Yerel D1 üzerinde aynı ilan önce inceleme bekledi, kadro ayrıntısı kaydedilince Ege tercihiyle eşleşti. İki tarayıcıyla eşzamanlı denemede kabul edilen hedefe tekrar gönderilmedi. 390×844 tarayıcıda gerçek profil formuyla üç unvan ve Ege tercihi kaydedildi.

- Canlı Worker `e2d6ad27-52c1-4f07-b696-38df9337c05b` ve D1 `0006` ile 18:59 TSİ'deki ilk öncelikli aktarım 157 tekil kaydın 56'sını ekledi. SBB için çekimden D1 aktarım sonuna 3,43 sn, Kariyer Kapısı için 3,38 sn ölçüldü. 19:00 zamanlanmış turu iki kaynak için de başarılı oldu ve 2,44 sn ile 2,39 sn ölçüldü. Daha önce eksik olan Batman Üniversitesi ilanı canlı sitede doğrulandı.
- Kariyer Kapısı'nda bir ilanın doğrulanmış alt kadroları bağımsız değerlendirilir. Unvan tercihi, açıklayıcı kadro başlığı ve kadro adından aranır. Kontrol edilemeyen alt kadro, aynı ilandaki başka bir doğrulanmış kadroyu engellemez.

- İkinci zamanlanmış tur 19:05:15 TSİ'de başarıyla tamamlandı. İki tam çekim arasındaki süre kaynak başına 299,7 saniye. Son çekimden D1 aktarımına Kariyer Kapısı 1,471 saniye, SBB 1,515 saniye. Son Worker sürümü `718dd39d-06bb-480d-88d7-6cb11686619f`, uygulama revizyonu `06c52cb`. Çalıştırıcı açık ve çevrimiçi bir makineye bağımlı. Kesin yayın saati gözlemlenmedi.
- SQLite üzerinde D1 teslim kilidi 12 eşzamanlı istemle, hata sonrası tekrar, teslim sonrası tekilleştirme ve kullanıcı silme kaskadıyla doğrulandı. Canlı kullanıcı cihazı teslimi bu doğrulamanın dışında.

## Aday Takip Akışı ve Kaynak Ölçümleri

- [Yol haritası](ROADMAP.md#adayın-takip-akışı), adayın profilinden kadro bazında gerekçeli eşleşmeye ve tekrar denenebilir Web Push teslimine giden aşamaları tanımlıyor.
- `0005_source_freshness.sql`, kaynak başına son başarılı çekim ve aktarım zamanlarını tutuyor. İki aktarım yolu da bu zamanları `/api/sync/status` üzerinden gösteriyor. Kaynak hatası son başarılı zamanları koruyor. Daha eski deneme sonradan gelirse en yeni deneme durumu korunuyor. Önceki sürümde ölçülmeyen zamanlar boş kalıyor.
- SBB'de HTTP 200 ile gelen ve sonuç çıkarılamayan sayfa kaynak hatası olarak kaydediliyor. Uzak aktarım kaynak hatalarını kısmi başarı veya hata olarak kaydediyor. Ana akış planlanan kontrol aralığını, `/analiz#kaynak-durumu` son denemeyi ve doğrulanan zamanları gösteriyor.
- Yerel D1 ve Worker ile başarılı, kısmi başarısız ve sırası bozulmuş aktarım senaryoları doğrulandı. 424 test, lint, TypeScript, Next.js ve Worker derlemesi ile Chromium denetimi geçti. `24899dd`, `0005` geçişiyle canlıya alındı. Canlı mobil tarayıcıda ana akış uyarıları ve kaynak paneli doğrulandı.
- Worker `a0553691-391a-4c7a-ba5f-8b000b8edca4` ile ilk canlı zamanlanmış tur 4 Aralık 15:55 TSİ'de 43 kaydı işledi. İŞKUR ve Resmî Gazete için çekim ve aktarım zamanları kaydedildi, SBB HTTP 403 ve Kariyer Kapısı zaman aşımı görüldü. Aynı değişiklikle yerel yazmasız prova SBB'den 130, Kariyer Kapısı'ndan 34 ilan okuyabildi.
- Yerel eşleştirme örneğinde, şartları henüz okunmamış bir ilan uygun sayılabiliyor. Bildirim kararı için D1'deki kadro detaylarının kullanılması ve eksik koşulların tekrar değerlendirilmesi açık.

## Kaynak Tazeliği Denetimi (4 Aralık 2026)

- Cloudflare beş dakikada bir çalışıyor. 15:30 ve 15:35 turlarında SBB HTTP 403 ve Kariyer Kapısı zaman aşımı kaydedildi. Üretim D1'de en yeni kaynak görülme zamanı SBB için 27 Kasım 00:12, Kariyer Kapısı için 4 Aralık 15:25 (TSİ).
- Son GitHub Actions aktarımı 12:20'de 77 kaydı güncelledi, 0 yeni kayıt ekledi ve kaynak hatası bildirdi. Son dört planlı çalışma aralığı yaklaşık 16 ila 26 saat. Yerel provada 130 SBB ve 34 Kariyer Kapısı ilanı çekildi. Kariyer Kapısı'ndan görülen 34 kimliğin tümü üretimde bulundu. [Batman Üniversitesi'nin 4 Aralık ilanı](https://batman.edu.tr/Birimler/personel/duyurular/ogretim-uyesi-ilan-metni/20034) SBB listesinde vardı, canlı sitede bulunmadı.
- Denetimde üretime yazılmadı. 424 test, lint, TypeScript, Next.js ve Worker derlemesi geçti. Kaynak bazlı son başarılı çekim ve veritabanına yazım zamanlarını kaydetme ile SBB aktarımını düzenli hâle getirme açık.

## Yaklaşan Başvurular ve Resmî İptal Doğrulaması

- Kariyer Kapısı ve SBB için mevcut başvuru başlangıç günü kullanılıyor. Gelecekte başlayan ilanlar ayrı sekmede en yakın başlangıçtan itibaren sıralanıyor ve açık sayısına girmiyor. Durum Türkiye takvim günüyle, mevcut veritabanı şeması üstünde hesaplanıyor.
- Bozköy'ün iki kaynak kaydı [27 Kasım 2026 Resmî Gazete iptal duyurusuna](https://www.resmigazete.gov.tr/ilanlar/eskiilanlar/2026/11/20261127-4-2.pdf) bağlandı. Otomatik iptal eşleştirme ve kaynak gecikmesini azaltma Faz 9 Sprint 2 kapsamında açık.
- Yerel doğrulama 42 dosyada 424 test, lint, TypeScript, 53 rotalı Next.js derlemesi, Worker paketi ve Chromium denetiminden geçti. Worker paket provası 2.419,43 KiB gzip.
- `8a269ac` ile canlı Worker sürümü `7e5b9e16-0b95-4a11-a905-6deee9ba6788` yayımlandı. Canlı API 111 açık, 17 yaklaşan ve 64 kapalı ilan gösterdi. Mobil Chromium'da yaklaşan sekmesi ve Bozköy iptal detayı doğrulandı. SBB ve İŞKUR'daki Bozköy kopyaları açık filtresinden çıktı ve kapalı filtresinde resmî iptal bağlantısıyla göründü.

## Çoklu-Ajan Uyumluluğu ve Kanonik Direktif Optimizasyonu (Tamamlandı)
- [x] **Kanonik Direktifler & Devir Protokolü (`AGENTS.md`, `.agents/skills/github-handoff/SKILL.md`, `HANDOFF.md`):** `AGENTS.md` tek doğruluk kaynağı olarak güncellendi (SBB Kamu İlan, `pdf-criteria.ts`, `official-link.ts`, `kpss_archive_summary.json`, `scripts/pdf-extract.ts`, `scripts/sync-remote.ts`, Edge/bundle disiplinleri, 44px mobil hedef, `npx tsc --noEmit` doğrulama adımı ve Cross-Agent Entrypoints haritası eklendi; 1-9. satır Next.js bloğu korundu). `SKILL.md` içindeki `handoff-snapshot.sh` yolu düzeltildi.
- [x] **Çoklu-Ajan Giriş Yönlendiricileri (`CLAUDE.md`, `GEMINI.md`, `.github/copilot-instructions.md`, `.cursor/rules/project.mdc`, `.windsurfrules`, `.clinerules`):** Claude Code, Gemini CLI / Antigravity, GitHub Copilot, Cursor (`alwaysApply: true`), Windsurf ve Cline / Roo Code için kural tekrarı yaratmadan doğrudan `AGENTS.md` + `HANDOFF.md` + `.agents/skills/github-handoff/SKILL.md` dosyalarına yönlendiren kompakt giriş dosyaları oluşturuldu/hizalandı.
- [x] **Doğrulama:** `npx vitest run --no-file-parallelism` (**42/42 dosya, 421/421 test**, `43.76s`), `npm run lint`, `npx tsc --noEmit`, `npm run build` (53 rota), `npm run build:worker`: **EXIT=0**; em-dash (`\u2014`) taraması **0**.

## Saha Cilası: Canlı UX Taraması, Arama/Filtre Hızı ve Uç Durum Temizliği (Tamamlandı)
- [x] **Canlı SSR Akışı, Debounced Tam D1 Arama ve `memur_ab` Filtre Uyumu (`src/app/page.tsx`, `src/app/api/announcements/route.ts`, `src/components/AnnouncementFeed.tsx`, `src/modules/announcements/{types,service}.ts`):** `HomePage` `force-dynamic` ile ilk 15 canlı D1 kaydını doğrudan SSR içinde sunar (tohum flaşı kaldırıldı); `/api/announcements` `memur_ab` filtresi, havuz geneli `openTotal`/`closedTotal`, `facets.cities` ve `categoryCounts` döner; misafir akışı (`limitApplied=15`) arama/filtre/sıralama değişimlerinde 250ms debounce + `AbortController` ile tüm 160 D1 kaydını sunucudan filtreler.
- [x] **Canlı Durum / `/analiz` Uyumu ve SBB Çift Parantez Temizliği (`src/app/api/sync/status/route.ts`, `src/components/PublicInsightsClient.tsx`, `src/modules/announcements/connectors.ts`):** `/api/announcements` ve `/api/sync/status` içinde `checkpoints.activeCount` canlı D1 açık ilan sayısına hizalandı ve `liveSummary: { openCount, totalCount }` eklendi; `/analiz` ilk özet kartı canlı `156 / 160` sayılarını gösterir; `AnnouncementFeed` güncellik bandında `activeCount > 0` iken yanıltıcı uyarı rozeti bastırıldı; `parseSbbKamuIlanHtml` tarih özetindeki çift parantez (`((...))`) temizlendi.
- [x] **Mobil 44px Dokunma Hedefleri, Footer SBB Kaynağı ve Testler (`src/components/{AppShell,Header,SearchWorkbench}.tsx`, `tests/{field-polish.test.tsx,phase2-auth-sync.test.ts,phase7-ui.test.tsx}`):** Footer resmî kaynaklar listesine `SBB Kamu İlan` eklendi ve tüm 4 footer bağlantısı ile `Header` / `SearchWorkbench` düğmeleri `min-h-[44px]` dokunma hedefine getirildi.

## Doğrulama Özeti (Saha Cilası Son Doğrulama)
- [x] Hijyen taraması (`src/`, `tests/`, `scripts/`, `docs/`, `HANDOFF.md`, `AGENTS.md` satır 10+): **0** yasaklı rakip adı, **0** `\u2014`
- [x] `npx vitest run --no-file-parallelism`: **42/42 test dosyası, 421/421 test geçti (`44.28s`, `EXIT=0`)**
- [x] `npm run lint`, `npx tsc --noEmit`, `npm run build` (53 rota), `npm run build:worker`: **EXIT=0**
- [x] `node scripts/browser-audit.mjs`: **`[AUDIT PASSED]`** (14 rota HTTP 200, 20/20 matriste 0 taşma, 5/5 R-35 etkileşimi geçti)
- [x] Canlı Workers deploy (`https://kpssportal.ozunekmekci.workers.dev`, Version `ca0b833b-5d7f-4f58-baa0-dde793149a20`): Total Upload `10531.49 KiB` / gzip `2404.11 KiB`, startup `11 ms`
- [x] Canlı üretim ve mobil `390x844` Chromium doğrulaması: `GET /` HTTP 200 (`158957B`, tohumsuz), `/api/announcements?source=iskur` (`total=36`), `?employmentType=memur_ab` (`total=47`), `/api/sync/status` (`openCount: 156`, `totalCount: 160`, `sbb` `activeCount: 96`), `/`, `/analiz`, `/kpss-arsivi` mobilde `overflow: false`, footer bağlantıları `h: 44`, `0` konsol/sayfa/ağ hatası

## SBB/İŞKUR PDF + OCR Zenginleştirme, Kriter Filtreleri ve Kayıtlı Arama Alarmları (Tamamlandı)
- [x] **PDF Kriter Ayrıştırma, Eşleştirme v2.1 ve D1 JSON Alanları (`src/modules/announcements/{types,parsers,pdf-criteria,index}.ts`, `src/modules/matching/engine.ts`, `src/modules/db/{types,d1-adapter,memory-adapter}.ts`, `tests/pdf-criteria-and-matching.test.ts`):** `AnnouncementCriteria` (`departments`, `maxAge`, `gender`, `extractedTextExcerpt`), `AnnouncementFilter` ve `SavedSearchFilters` sıfır SQL migrasyonu ile genişletildi; saf Edge-uyumlu `enrichAnnouncementFromPdfText` eklendi; parantezli/çoklu ehliyet (`(C) sınıfı`), KPSS tablo puanı öncelikli taban puan ayrıştırma (sözlü/uygulamalı 60 barajı yanlış pozitifleri engellendi), OCR sütun gürültüsü temizlemeli bölüm çıkarımı ve pozisyon bazlı ehliyet/sertifika/bölüm eşleştirmesi eklendi.
- [x] **SBB/İŞKUR PDF + Türkçe OCR Boru Hattı ve Artımlı Uzak Sync (`scripts/pdf-extract.ts`, `scripts/sync-remote.ts`, `src/modules/announcements/connectors.ts`, `.github/workflows/sync-official-sources.yml`, `tests/pdf-extract.test.ts`, `tests/sync-remote-pdf.test.ts`):** `pdftotext` + `pdftoppm`/`tesseract -l tur` geri dönüşlü PDF çıkarıcı, SBB `Referer` başlığı, `GET /api/cron/ingest` ile artımlı atlama (`--pdf-limit`, `--ocr-limit`) ve GitHub Actions `poppler-utils` + `tesseract-ocr-tur` adımı eklendi (`sync:remote --dry-run --pdf-limit=15 --ocr-limit=5`: 15/15 PDF zenginleştirildi, 194 alt kadro, 0 hata).
- [x] **Gelişmiş Kriter Filtreleri, `/ilan/[id]` PDF Şartları UI ve Kayıtlı Arama Bildirimleri (`src/modules/announcements/service.ts`, `src/app/api/{announcements,saved-searches,cron/ingest}/route.ts`, `src/modules/{tracking,push}/service.ts`, `src/components/{AnnouncementFeed,AnnouncementDetailClient}.tsx`, `tests/criteria-filters-and-saved-search-alerts.test.tsx`):** `educationLevel`, `kpssScoreType`, `maxKpssScore`, `driverLicense` ve `department` filtreleri API + ana akış + kayıtlı aramalara bağlandı; `/ilan/[id]` sayfasına çıkarılan bölüm/ehliyet/sertifika/yaş/cinsiyet ve katlanabilir PDF özeti eklendi; `saved_searches` e-posta ve Web Push bildirim akışı tekilleştirmeli olarak bağlandı.

## Doğrulama Özeti (PDF+OCR ve Kriter Filtreleri Son Doğrulama)
- [x] Hijyen taraması (`src/`, `scripts/`, `tests/`, `docs/`, `HANDOFF.md`, `AGENTS.md` satır 10+): **0** yasaklı rakip adı, **0** `\u2014`, `pdf-criteria.ts` içinde **0** `node:*` importu
- [x] `npx vitest run --no-file-parallelism`: **41/41 test dosyası, 417/417 test geçti (`46.17s`, `EXIT=0`)**
- [x] `npm run lint`, `npx tsc --noEmit`, `npm run build`, `npm run build:worker`: **EXIT=0** (54 statik/SSG/dinamik rota)
- [x] `node scripts/browser-audit.mjs`: **`[AUDIT PASSED]`** (14 rota HTTP 200, 0 konsol/ağ hatası, 20/20 Masaüstü/Mobil Açık/Koyu matriste 0 taşma, 5/5 R-35 etkileşimi geçti)
- [x] Canlı Bozköy SBB OCR doğrulaması (`sbb-19e513b2ca14a4ca`, `pdfMethod: "ocr"`, `8.553` karakter): `city: "NİĞDE"`, `quota: 1`, `applyUrl: "https://www.bozkoy.bel.tr"`, `educationLevels: ["lisans"]`, `kpssScoreTypes: ["P3"]`, `minKpssScore: 65`, `driverLicenses: ["C"]`, `maxAge: 30`, `departments: ["Egzersiz ve Spor Bilimleri", "Spor Yöneticiliği", "Antrenörlük Eğitimi"]`, `positionsCount: 1`
- [x] Canlı Workers deploy (`https://kpssportal.ozunekmekci.workers.dev`, Version `fa0469df-00ed-495b-8565-8ded9e2f92f7`): Total Upload `10,462.87 KiB` / gzip `2,390.23 KiB`, startup `19 ms`, Cron `*/5 * * * *`

## SBB Referer 404, Stabil ID ve RSS Status Düzeltmeleri (Tamamlandı)
- [x] **SBB Harici 404 Koruması (`src/modules/announcements/official-link.ts`, `src/modules/announcements/index.ts`, `AnnouncementDetailClient.tsx`, `AnnouncementFeed.tsx`, `kayitli/page.tsx`, `sehir/[slug]/page.tsx`, `kaynak/[slug]/page.tsx`):** `kamuilan.sbb.gov.tr/ilanDetay.aspx?kod=...` yalnızca SBB içi `Referer` kabul ettiğinden, dış tıklamada 404 yerine varsa çapraz kaynak direkt linki veya `https://kamuilan.sbb.gov.tr/` + tek tık `Kurum Adını Kopyala` fallback akışı bağlandı.
- [x] **SBB Deterministik ID (`src/modules/announcements/connectors.ts`):** `parseSbbKamuIlanHtml` dönen şifreli `kod=` yerine `institution|title|publishedAt|deadlineAt` anahtarı ile kararlı ID ve tekilleştirme yapacak şekilde güncellendi; canlı D1'deki eski rastgele-hash SBB satırları temizlenip `sync:remote` ile `96` kararlı SBB kaydı yüklendi.
- [x] **RSS Fallback `status` Koruması (`src/modules/db/d1-adapter.ts`, `src/modules/db/memory-adapter.ts`, `tests/bugfix-sbb-links-and-status.test.tsx`):** `enriched` gelecek tarihli ilanların RSS fallback sırasında `status='kapali'` olarak ezilmesi durduruldu (`37/37` test dosyası, `387/387` test, `browser-audit`, canlı `sync:remote` + `POST /api/cron/sync` sonrasında `kariyer_kapisi` `26/26` `acik` ve `sbb` `96/96` korundu).

## Faz 9 Sprint 1 Tamamlananlar
- [x] **KPSS Arşiv Özet Ayrıştırması ve Worker Paket Küçültme (`scripts/generate-archive-summary.ts`, `src/data/kpss_archive_summary.json`, `src/modules/analytics/public-insights.ts`, `package.json`, `tests/phase9-bundle-diet.test.ts`):** `npm run build:archive-summary` betiği eklendi; `src/data/kpss_records.json` (9.703 kadro) deterministik olarak `99.249` baytlık (`< 100 KB`) kompakt `src/data/kpss_archive_summary.json` özetine ayrıştırıldı. `src/modules/analytics/public-insights.ts` içindeki `@/data/records` importu tamamen kaldırılarak varsayılan çağrılarda ön hesaplanmış özet, açık `records` parametreli çağrılarda ise dinamik hesaplama korundu (`tests/phase9-bundle-diet.test.ts` ile derin eşitlik doğrulandı).
- [x] **`/analiz` SBB Kartı, Canlı Kaynak Sağlığı ve Sitemap (`src/components/PublicInsightsClient.tsx`, `src/app/analiz/page.tsx`, `src/app/kaynak/[slug]/page.tsx`, `src/app/sitemap.ts`, `tests/phase3-ui.test.tsx`, `tests/phase9-ui.test.tsx`):** `PublicInsightsClient` içine 4. resmî kaynak kartı (`kamuilan-sbb` -> `/kaynak/kamuilan-sbb`) ve `/api/sync/status` üzerinden canlı beslenen `Canlı Kaynak Sağlığı ve Ayrıştırıcı Durumu` paneli (yükleniyor, boş, `role="alert"` hata ve `Sağlıklı`/`Uyarı` durum rozetleri) eklendi; `/kaynak/kamuilan-sbb` rotası ve `sitemap.xml` kaydı doğrulandı.
- [x] **R2 Önbellek Kararı (YAGNI):** OpenNext R2 önbellek katmanı mevcut ISR/SSG trafiği gerektirinceye kadar bilinçli olarak ertelendi.

## Doğrulama Özeti (Faz 9 Sprint 1 Son Doğrulama)
- [x] Hijyen taraması (`src/`, `tests/`, `scripts/`, `docs/`, `HANDOFF.md`, `AGENTS.md` satır 10+): **0** yasaklı rakip adı, **0** `\u2014`
- [x] `npm test`: **36/36 test dosyası, 383/383 test geçti (`10.65s`, `EXIT=0`)**
- [x] `npm run lint`, `npx tsc --noEmit`, `npm run build`, `npm run build:worker`: **EXIT=0** (54 statik/SSG/dinamik rota)
- [x] Worker paket küçülmesi (`npx wrangler deploy --dry-run` & `CI=true npm run deploy`): `.open-next/server-functions/default/handler.mjs` **`25,229,987 B` -> `6,757,239 B` (`6.44 MiB`, -%73.2)**; Wrangler Total Upload **`28,838.18 KiB` -> `10,801.50 KiB` (-%62.5)**, gzip **`3,479.21 KiB` -> `2,427.52 KiB` (-%30.2)**, startup **`13 ms`**
- [x] `node scripts/browser-audit.mjs`: **`[AUDIT PASSED]`** (14 rota HTTP 200, 0 konsol/ağ hatası, 20/20 matriste 0 taşma, 5/5 R-35 etkileşimi geçti)
- [x] Canlı Workers deploy (`https://kpssportal.ozunekmekci.workers.dev`, Version `12e91f1e-f10e-41a6-8a8d-6d2b8ac59a86`): `/`, `/analiz`, `/kaynak/kamuilan-sbb`, `/sehir/ankara`, `/kpss-arsivi`, `/sitemap.xml` (`kamuilan-sbb` doğrulandı), `/api/health` (`mode: "d1"`, `151` ilan) ve `/api/sync/status` **8/8 HTTP 200**

## Faz 7 Tamamlananlar
- [x] **Yapısal Kaynak Bağlayıcıları ve Taksonomi (`src/modules/announcements/{types,taxonomy,connectors,parsers,index}.ts`, `scripts/probe-sources.ts`, `tests/phase7-sources-taxonomy.test.ts`):** Kariyer Kapısı JSON API (`GetIseAlimPage`, `GetIlanPreviewPublic`, `GetAltIlanInfoByIlanIdPublic` + BBCode temizleyici + RSS fallback hata kaydı), SBB Kamu İlan (`kamuilan.sbb.gov.tr` `#nav2` + `#manset` + `İPTAL`/`Düzeltme` tespiti), İŞKUR Kamu Memur (`iskur.gov.tr/ilanlar/kamu-memur-alim-ilanlari/` 18 aktif il), pozitif Resmî Gazete filtresi, 81 il/ilçe/üniversite il çıkarımı, iç istihdam/sınav/duyuru taksonomisi ve çapraz kaynak tekilleştirme eklendi (`probe:sources`: 183 ham -> 145 tekil ilan, %73 il doluluğu).
- [x] **D1 Şeması `0004`, Push-Ingest, 5 Dakikalık Senkronizasyon ve Eşleştirme v2 (`migrations/0004_phase7_enrichment.sql`, `src/modules/db/`, `src/modules/announcements/service.ts`, `src/modules/matching/engine.ts`, `src/app/api/**`, `wrangler.jsonc`, `scripts/sync-remote.ts`, `.github/workflows/sync-official-sources.yml`, `tests/phase7-db-sync-matching.test.ts`):** `announcement_positions`, `source_checkpoints`, `saved_searches` + 10 yeni `announcements` sütunu eklendi; 10 tablolu KVKK silme paritesi korundu; monotonik `enriched` korumalı chunked upsert + İŞKUR ihale/IT gürültüsü temizliği eklendi; Worker Cron `*/5 * * * *` (devre kesicili `8.2s` tamamlama) + yetkili `POST /api/cron/ingest` + `npm run sync:remote` ile Cloudflare WAF aşılıp 179 alt kadro üretim D1'e işlendi; pozisyon bazlı Eşleştirme Motoru v2 ve `/api/saved-searches` eklendi.
- [x] **Hallmark & Antislop Premium UI (`src/app/globals.css`, `src/components/{AnnouncementFeed,AnnouncementDetailClient}.tsx`, `src/app/{ilan/[id],ayarlar,kaynak/[slug]}/page.tsx`, `src/modules/analytics/public-insights.ts`, `tests/phase7-ui.test.tsx`):** Canlı güncellik bandı, iç kategori sekmeleri (`Memur A/B`, `Sözleşmeli 4/B`, `Akademik`, `Kamu İşçi`, `Askerî & Kolluk`), `Mülakatsız (KPSS)` filtresi, çoklu kaynak/iptal rozetleri, alt kadrolu slide-over çekmece, detaylı `/ilan/[id]` Alt Kadrolar tablosu, tek tık arama alarmı + `/ayarlar` alarm/kaynak durumu ve `kamuilan-sbb` kaynağı eklendi.

## Doğrulama Özeti (Faz 7 Son Doğrulama)
- [x] SQLite şema bütünlüğü (`0001..0004`, `PRAGMA foreign_keys = ON`): `PRAGMA foreign_key_check = []`, kaskad silme doğrulandı
- [x] `npm test`: **34/34 test dosyası, 373/373 test geçti (`9.28s`, `EXIT=0`)**
- [x] `npm run lint`, `npx tsc --noEmit`, `npm run build`, `npx opennextjs-cloudflare build`, `npx wrangler deploy --dry-run`: **EXIT=0** (`28838.18 KiB` / gzip `3479.21 KiB`, startup `16 ms`)
- [x] `node scripts/browser-audit.mjs` ve görsel ekran görüntüsü incelemesi: **`[AUDIT PASSED]`** (14 rota HTTP 200, 0 hata, 20/20 matriste 0 taşma, 5/5 R-35 etkileşimi geçti)
- [x] Uzak D1 `0004` + canlı deploy (`https://kpssportal.ozunekmekci.workers.dev`, Version `eae0b0ed-4bb7-419f-a457-a506b5a65dfc`, `*/5 * * * *`) + canlı `sync:remote` (`145` tekil ilan, `179` alt kadro) + hızlı Worker `/api/cron/sync` (`8.2s`, HTTP 200)
- [x] Canlı D1 veri kalitesi denetimi: `151` canlı ilan (`sbb` 90, `iskur` 36, `kariyer_kapisi` 25), **`179` `announcement_positions`** (`22` ilanda), **`%77.48` il doluluk oranı (`117/151`)**, **`0` ihale/TV/DNS/SiEM/Stratejik Plan gürültüsü**, 12/12 canlı uç ve sayfa HTTP 200

## Faz 6 Tamamlananlar
- [x] **Kariyer Kapısı Resmî RSS Entegrasyonu (`src/modules/announcements/parsers.ts`, `scripts/probe-sources.ts`, `tests/phase6-kariyer-rss.test.ts`):** `OFFICIAL_SOURCE_URLS.kariyer_kapisi.feedUrl = 'https://kariyerkapisi.gov.tr/RSS'` tanımlandı; `splitInstitutionAndTitle` Türkçe büyük/küçük harf (`normalizeTrSearch`) ve üniversite/komutanlık kurum ekleri ile güncellendi; `IlanDetay?i=<uuid>` kalıcı ID çıkarımı eklendi (`npm run probe:sources`: toplam `53` canlı ilan = Kariyer Kapısı `25` + İŞKUR `12` + Resmî Gazete `16`).
- [x] **Canlı Cloudflare D1, Gizli Anahtarlar ve Workers Dağıtımı (`wrangler.jsonc`):** `kamu_bildirim_sepeti` D1 veritabanı (`37ec183a-11be-4a6c-b0fd-caa2039677f7`, `EEUR`) oluşturuldu; `0001_init.sql`, `0002_phase2.sql`, `0003_phase3.sql` uzak migrasyonları uygulandı; 8 gizli anahtar (`SESSION_SECRET`, `CRON_SECRET`, `VAPID_*`, `NEXT_PUBLIC_SITE_URL`, `PAYMENT_PROVIDER`) `wrangler secret bulk` ile yüklendi ve ilk canlı `POST /api/cron/sync` çalıştırılarak `53` canlı ilan üretim D1'e yazıldı (`total = 77`).
- [x] **Cloudflare Worker 10ms CPU (Error 1102) Optimizasyonu (`src/modules/analytics/public-insights.ts`, `src/components/KpssArchiveLoader.tsx`, `src/app/kpss-arsivi/page.tsx`, `scripts/browser-audit.mjs`):** `canonicalizeCityName`/`slugifyTurkishCity` için sınırlı memoizasyon ve `WeakMap` şehir indeksi eklendi; `/kpss-arsivi` 9.703 kayıtlık arama motoru `KpssArchiveLoader` (`next/dynamic` `ssr: false`) ile tarayıcıya alınarak Worker SSR'deki `656.81 ms` senkron indeksleme kaldırıldı (paket boyutu `33,312 KiB` -> `28,451 KiB`, başlangıç `15 ms`, tüm canlı sayfalar HTTP 200).

## Doğrulama Özeti (Faz 6 Son Doğrulama)
- [x] Canlı Workers URL (`https://kpssportal.ozunekmekci.workers.dev`, Version `c6fd9845-5e34-4987-9163-16fed3f80baf`): `/api/health` (`mode: "d1"`, `announcementsCount: 77`, `pushConfigured: true`, `cronSecretConfigured: true`, `sessionSecretConfigured: true`), `/api/announcements` (`total=77`), `/`, `/analiz`, `/kpss-arsivi`, `/sehir/ankara`, `/sehir/istanbul`, `/sehir/izmir`, `/kaynak/kariyer-kapisi`, `/ayarlar`, `/profil` -> hepsi **HTTP 200**
- [x] `npm test`: **31/31 test dosyası, 347/347 test geçti (`9.09s`, `EXIT=0`)**
- [x] `npm run lint`, `npx tsc --noEmit`, `npm run build`, `npm run deploy`: **EXIT=0**
- [x] `node scripts/browser-audit.mjs`: **`[AUDIT PASSED]`** (14 rota, 20/20 Masaüstü/Mobil Açık/Koyu matris 0 taşma, 5/5 R-35 etkileşim geçti)

## Faz 5 Tamamlananlar
- [x] **Cloudflare Cron `scheduled()` Worker Sarmalayıcısı (`custom-worker.mjs`, `src/modules/worker/scheduled.ts`, `wrangler.jsonc`):** OpenNext çıktı worker'ının yalnızca `fetch()` dışa aktarması nedeniyle `0 */6 * * *` cron tetikleyicisinin üretimde sessiz kalmasını önleyen özel giriş noktası eklendi (`DOQueueHandler`, `DOShardedTagCache`, `BucketCachePurge` yeniden ihracı + `ctx.waitUntil` içinde `POST /api/cron/sync` çağrısı, `Authorization: Bearer` ve `x-cron-trigger: cloudflare_cron` / `cf-cron` başlıkları, gizli anahtar sızdırmayan güvenli hata kaydı); `tests/phase5-worker-cron.test.ts` (6 test) ve `npx wrangler deploy --dry-run` paket doğrulaması geçti.
- [x] **Canlı Resmî Kaynak Probu ve Ayrıştırıcı İyileştirmeleri (`scripts/probe-sources.ts`, `package.json`, `src/modules/announcements/parsers.ts`, `tests/phase5-live-parsers.test.ts`):** `npm run probe:sources` (`--offline`, `--strict`, `--json`, 10sn timeout, güvenli WAF/ağ tanısı) eklendi; canlı HTML çıktısı sonrası `resolveUrl`, `stripLayoutChrome`, `hasCardClassToken` ve `extractWrappedCardAnchors` cerrahi olarak sertleştirildi (canlı İŞKUR `12`, Resmî Gazete `16` toplam `28` ilan ayrıştırıldı; Kariyer Kapısı statik kabuk/JS render olarak tanılı raporlandı; `npx wrangler whoami` ile CLI oturumunun henüz açılmadığı tespit edildi).
- [x] **Gerçek Tarayıcı (`antislop` R-35) Denetimi, Yerel D1 Fallback ve 401/Mobil Taşma Düzeltmeleri (`scripts/browser-audit.mjs`, `src/modules/db/index.ts`, `src/components/**`, `src/app/**`):**
  - `src/modules/db/index.ts` içine `WeakSet` önbellekli şema kontrolü (`SELECT 1 FROM announcements LIMIT 1`) eklendi; migrate edilmemiş yerel Miniflare `env.DB` altında `next start` artık `MemoryDbAdapter` adaptörüne zarifçe düşer (`tests/phase5-db-fallback.test.ts`).
  - `AnnouncementFeed.tsx`, `/profil`, `/kayitli`, `/premium` ve `/ayarlar` içinde `/api/auth/me` ön kontrolü ile oturumsuz ilk yüklemedeki 401 ağ/konsol gürültüsü sıfırlandı (mock test uyumu korundu).
  - `/kpss-arsivi` mobilde (`390px`) tespit edilen `421px` taşma `src/components/SearchWorkbench.tsx` mod seçici şeridinde `flex flex-wrap max-w-full` ile giderildi (`390 <= 390`).

## Doğrulama Özeti (Faz 5 Son Doğrulama)
- [x] Yasaklı referans marka taraması: 0 eşleşme (`src/`, `custom-worker.mjs`, `scripts/*`, `docs/`, `README.md`, `AGENTS.md`, `tests/`, `.env.example`, `wrangler.jsonc`, `package.json`)
- [x] Em-dash (`\u2014`) metin taraması: 0 eşleşme (`src/`, `custom-worker.mjs`, `scripts/*`, `README.md`, `.env.example`, `AGENTS.md` satır 10+, `docs/PROGRESS.md`, `docs/ROADMAP.md`)
- [x] Varsayılan paralel `npm test`: **30/30 test dosyası, 345/345 test geçti (`EXIT=0`, `9.15s`)**
- [x] `npm run lint` ve `npx tsc --noEmit`: 0 hata (`EXIT=0`)
- [x] `npm run build` ve `npx opennextjs-cloudflare build`: Başarılı (`EXIT=0`, 53 statik/SSG rota)
- [x] `npx wrangler deploy --dry-run --outdir /tmp/kbs-wrangler-dry-run`: Başarılı (`33310.23 KiB` / gzip `3703.20 KiB`, pakette `scheduled`, `handleScheduledSync`, `DOQueueHandler`, `DOShardedTagCache`, `BucketCachePurge` doğrulandı)
- [x] Gerçek Chromium headless denetimi (`node scripts/browser-audit.mjs`): **`[AUDIT PASSED]`** (13 rota + `/ilan/kk-2026-101` HTTP 200, 0 konsol/sayfa/4xx-5xx hatası, Desktop `1440x900` + Mobile `390x844` Açık/Koyu 20/20 matriste 0 taşma, 5/5 R-35 etkileşimi geçti, 4 ekran görüntüsü görsel incelendi)
- [x] İki eksenli kod incelemesi (`Standards` + `Spec`) ve `antislop` denetimi: Geçti

## Faz 4 Tamamlananlar
- [x] **Sıfır Bağımlılıklı Web Crypto VAPID & RFC 8291 Push (`src/modules/push/`, `src/app/api/cron/sync/route.ts`):** `src/modules/push/vapid.ts` içinde standart Web Crypto (`crypto.subtle`, `crypto.getRandomValues`) ile `bytesToBase64Url`, `base64UrlToBytes`, `generateVapidKeyPair`, RFC 8292 ES256 JWT imzalayıcı `createVapidAuthHeader` ve RFC 8291 (`aes128gcm`) `encryptPushPayload` uygulandı; `VapidWebPushAdapter`, `createWebPushAdapter`, `404`/`410` otomatik abonelik budama (`dispatchPushNotification`) ve Premium/profil/tekilleştirme (`push_new_announcement`) kurallı `dispatchPushForNewAnnouncements` eklenerek `POST /api/cron/sync` (`pushAlerts`) içine bağlandı.
- [x] **Resmî Kaynak Ayrıştırıcı Kalibrasyonu (`src/modules/announcements/parsers.ts`):** `tests/announcements.test.ts` uyumluluğu korunarak `application/ld+json` `JobPosting` ayrıştırması, RSS `<item>` / Atom `<entry>` XML geri dönüş desteği, Resmî Gazete `fihrist-item` PDF bağlantı çıkarımı ile kurum/başlık ayrımı ve `fetchOfficialAnnouncements` için `User-Agent` başlığı eklendi.
- [x] **Sağlık Uç Noktası, Ortam Şablonu ve Cloudflare Kurulum Aracı (`src/app/api/health/route.ts`, `.env.example`, `scripts/setup-cloudflare.sh`):** Gizli anahtar değerlerini sızdırmadan yalnızca sağlayıcı adları ile hazır olma bayraklarını döndüren `force-dynamic` `GET /api/health`, Faz 1-4 için 17 değişkenli `.env.example` ve `0001_init.sql + 0002_phase2.sql + 0003_phase3.sql` + `--generate-vapid` (P-256 Web Crypto anahtar üretimi) destekli `scripts/setup-cloudflare.sh` tamamlandı.
- [x] **Ayarlar Altyapı Hazırlığı Şeridi ve Test Stabilizasyonu (`src/app/ayarlar/page.tsx`, `tests/phase4-*.test.*`, `tests/search-engine-empirical-challenge.test.ts`):** `/ayarlar` içindeki `Resmî Kaynak Senkronizasyon Durumu` kartına canlı `GET /api/health` tabanlı 4 etiketli `Sistem Altyapı Hazırlığı` (`Veritabanı`, `E-posta`, `Ödeme`, `Web Push`) şeridi ve hata durumunda zarif geri dönüş eklendi; paralel Vitest CPU çekişmesi için `search-engine-empirical-challenge.test.ts` eşiği stabilize edildi.

## Doğrulama Özeti (Faz 4 Son Doğrulama)
- [x] Yasaklı referans marka taraması: 0 eşleşme (`src/`, `tests/`, `migrations/`, `docs/`, `public/`, `scripts/`, `.env.example`)
- [x] Em-dash (`\u2014`) metin taraması: 0 eşleşme (`src/app/**`, `src/components/**`, `src/modules/**`, `public/sw.js`, `scripts/setup-cloudflare.sh`, `.env.example`, `docs/`, `README.md`, `AGENTS.md` satır 10+)
- [x] Varsayılan paralel `npm test`: **27/27 test dosyası, 331/331 test geçti (`EXIT=0`, `8.08s`)**
- [x] `npm run lint`: 0 hata (`EXIT=0`)
- [x] `npm run build`: Next.js 16.3.5 üretim derlemesi başarılı (`EXIT=0`)
- [x] `npx opennextjs-cloudflare build`: Başarılı, `.open-next/worker.js` üretildi (`2278` bayt, `EXIT=0`)
- [x] Kurulum betiği doğrulaması (`bash -n scripts/setup-cloudflare.sh && bash scripts/setup-cloudflare.sh --dry-run && bash scripts/setup-cloudflare.sh --generate-vapid`): `EXIT=0`
- [x] İki eksenli kod incelemesi (`Standards` + `Spec`) ve `antislop` denetimi: Geçti (`/api/health` sıfır secret sızıntısı, RFC 8291/8292 Web Crypto doğruluğu ve 410 budama, parser geri dönüş güvenliği, `.env.example` bütünlüğü, `/ayarlar` WCAG AA ve zarif hata düşüşü doğrulandı)

## Faz 3 Tamamlananlar
- [x] **Veritabanı ve Push Migrasyonu (`migrations/0003_phase3.sql`, `src/modules/db/`):** `push_subscriptions` tablosu (`ON DELETE CASCADE`, tekil `endpoint`) ve `idx_push_subscriptions_user_id` indeksi eklendi; `PushSubscriptionRecord` tipi ile `upsertPushSubscription`, `listPushSubscriptionsByUser`, `deletePushSubscriptionByEndpoint`, `listAllPushSubscriptions` yöntemleri `D1Adapter` ve `MemoryDbAdapter` içine işlendi; her iki `deleteUser` akışı `push_subscriptions` temizliğini içerecek şekilde güncellendi (9 tablo).
- [x] **Web Push Modülü, Service Worker ve API (`public/sw.js`, `src/modules/push/`, `src/app/api/push/**`):** Çevrimdışı/PWA bildirimleri için hafif `public/sw.js` (`skipWaiting`, `clients.claim`, `push` JSON ayrıştırma + güvenli varsayılanlar, `notificationclick`), `getPublicVapidKey`, HTTPS uç nokta ve `p256dh`/`auth` doğrulamalı `subscribeUserPush`, `unsubscribeUserPush`, `listUserPushSubscriptions`, `dispatchPushNotification`, `WebPushAdapter` seam'i (`NoopWebPushAdapter`, `InMemoryWebPushAdapter`), `GET /api/push/vapid-key` ve oturum korumalı `GET`/`POST`/`DELETE /api/push/subscriptions` uç noktaları eklendi.
- [x] **Analitik ve Programatik SEO Motoru (`src/modules/analytics/`, `src/app/sitemap.ts`):** `PLACEMENTS`/`INITIAL_ANNOUNCEMENTS`/`QUALIFICATIONS_BY_CODE` verilerinden doğrudan hesaplanan `getPublicInsightsSummary`, 81 ili kapsayan `slugifyTurkishCity` + `getCitySeoCatalog`, `getCityLandingData`, `getSourceLandingData` ve `compareProfileScenarios` eklendi; `sitemap.ts` ana sayfayı `/` indeks `0` konumunda koruyarak `/analiz`, `/kaynak/*` ve ilk 15 `/sehir/*` rotalarını ekledi.
- [x] **Faz 3 Arayüz Sayfaları ve SEO Rotaları (`src/app/**`, `src/components/**`):** `AppShell` navigasyon/altbilgi bağlantıları genişletildi; `/analiz` (`PublicInsightsClient`), SSG destekli `/sehir/[slug]` (ilk 30 il) ve `/kaynak/[slug]` (3 resmî kaynak) sayfaları bağlayıcı metin uyarısıyla eklendi; `/ayarlar` içine dürüst VAPID durumlu `Tarayıcı Anlık Bildirimleri (Web Push)` kartı ve `/profil` altına canlı `Senaryo Karşılaştırma (Puan / İl / Ehliyet Etkisi)` paneli eklendi.

## Doğrulama Özeti (Faz 3 Son Doğrulama)
- [x] Yasaklı referans marka taraması: 0 eşleşme (`src/`, `tests/`, `migrations/`, `docs/`, `public/`, `scripts/`)
- [x] Em-dash (`\u2014`) metin taraması: 0 eşleşme (`src/app/**`, `src/components/**`, `src/modules/**`, `public/sw.js`, `docs/`, `README.md`, `AGENTS.md` satır 10+)
- [x] SQLite şema doğrulaması (`0001_init.sql` + `0002_phase2.sql` + `0003_phase3.sql`): Bellek içi Python `sqlite3` (`PRAGMA foreign_keys = ON`) üzerinde 11 tablo temiz uygulandı, `PRAGMA foreign_key_check = []`
- [x] `npx vitest run --no-file-parallelism`: 24/24 test dosyası, 312/312 test geçti (`EXIT=0`, `30.21s`); izole `npx vitest run tests/search-engine-empirical-challenge.test.ts` 32/32 geçti (`EXIT=0`) (Not: varsayılan 24 paralel worker çalıştırmasında CPU çekişmesi nedeniyle mevcut `search-engine-empirical-challenge.test.ts` 5.5 mikro-benchmarkı `< 5.0ms` hedefini `7.48ms` / `8.33ms` ile aştı, Faz 3 koduna dokunulmadı)
- [x] `npm run lint`: 0 hata (`EXIT=0`)
- [x] `npm run build`: Next.js 16.3.5 üretim derlemesi başarılı, 53 statik/SSG sayfa derlendi (`EXIT=0`)
- [x] `npx opennextjs-cloudflare build`: Başarılı, `.open-next/worker.js` üretildi (`2278` bayt, `EXIT=0`)
- [x] İki eksenli kod incelemesi (`Standards` + `Spec`) ve `antislop` denetimi: Geçti (HTTPS endpoint + key doğrulamalı push uç noktaları, 9 tablolu KVKK silme, sıfır uydurma istatistik, async `params`, çift tema WCAG AA kontrastı ve 44px dokunma hedefleri doğrulandı)

## Faz 2 Tamamlananlar
- [x] **Veritabanı ve Migrasyonlar (`migrations/0002_phase2.sql`, `src/modules/db/`):** `users.email_verified_at`, `subscriptions.external_subscription_id`, `auth_tokens` ve `sync_runs` tabloları eklendi; `D1Adapter` ve `MemoryDbAdapter` için `markEmailVerified`, `updateUserPassword`, `createAuthToken`, `findAuthTokenByHash`, `markAuthTokenUsed`, `recordSyncRun` ve `listSyncRuns` yöntemleri uygulandı.
- [x] **E-posta Doğrulama ve Parola Sıfırlama (`src/modules/identity/`, `src/app/api/auth/**`):** Web Crypto tek kullanımlık token üretimi ve SHA-256 hash saklama (`issueAuthToken`, `requestEmailVerification`, `verifyEmailWithToken`, `requestPasswordReset`, `resetPasswordWithToken`), kullanıcı varlığını sızdırmayan `POST /api/auth/forgot-password`, tüm aktif oturumları iptal eden `POST /api/auth/reset-password`, `POST /api/auth/verify-email`, `POST /api/auth/resend-verification` ve `GET /api/sync/status` uç noktaları eklendi.
- [x] **Gerçek E-posta Adaptörleri ve Anlık Uyarılar (`src/modules/tracking/`):** `ResendEmailAdapter`, `MailChannelsEmailAdapter` ve `createEmailAdapter()` eklendi; `dispatchNewAnnouncementAlerts` ile tekilleştirilmiş (`reminderType = 'new_announcement'`) ve profil eşleştirmeli anlık yeni ilan bildirimleri bağlandı.
- [x] **Ödeme Adaptörleri, Webhook Güvenliği ve Cron Kaydı (`src/modules/billing/`, `src/app/api/billing/**`, `src/app/api/cron/sync/route.ts`):** `StripePaymentAdapter` (Checkout Session + Web Crypto HMAC-SHA256 `verifyStripeWebhookSignature` 300sn pencere) ve `IyzicoPaymentAdapter` (`IYZWSv2` + `verifyIyzicoWebhookSignature`) eklendi; `POST /api/billing/checkout`, fail-closed `POST /api/billing/webhook/stripe` (`503`/`400`), fail-closed `POST /api/billing/webhook/iyzico` (`503`/`401`) ve `sync_runs` kaydı tutan `POST /api/cron/sync` tamamlandı.
- [x] **Faz 2 Arayüz Sayfaları ve Altyapı Betiği (`src/app/**`, `scripts/setup-cloudflare.sh`):** `<Suspense>` sarmallı `/sifre-sifirla` ve `/eposta-dogrula` sayfaları, `/giris` üzerinde "Parolamı Unuttum" bağlantısı, `/ayarlar` üzerinde E-posta Doğrulama Durumu ve Resmî Kaynak Senkronizasyon Durumu kartları, `/premium` üzerinde checkout yönlendirme/demo akışı ve `--dry-run` varsayılanlı `scripts/setup-cloudflare.sh` kurulum betiği eklendi.

## Doğrulama Özeti (Faz 2 Son Doğrulama)
- [x] Yasaklı referans marka taraması: 0 eşleşme (`src/`, `tests/`, `migrations/`, `docs/`, `scripts/`, `README.md`, `AGENTS.md`)
- [x] Em-dash (`\u2014`) metin taraması: 0 eşleşme (`src/app/**`, `src/components/**`, `src/modules/**`, `docs/`, `README.md`, `AGENTS.md`)
- [x] SQLite şema doğrulaması (`0001_init.sql` + `0002_phase2.sql`): Bellek içi Python `sqlite3` (`PRAGMA foreign_keys = ON`) üzerinde 10 tablo temiz uygulandı, `FK_CHECK=[]`
- [x] `npm test`: 21/21 test dosyası, 292/292 test geçti (`EXIT=0`)
- [x] `npm run lint`: 0 hata (`EXIT=0`)
- [x] `npm run build`: Next.js 16.3.5 üretim derlemesi başarılı (`EXIT=0`)
- [x] `npx opennextjs-cloudflare build`: Başarılı, `.open-next/worker.js` üretildi (`EXIT=0`)
- [x] İki eksenli kod incelemesi (`Standards` + `Spec`) ve `antislop` denetimi: Geçti (fail-closed webhook imza doğrulaması, non-enumerating parola sıfırlama, oturum iptali, çift tema WCAG AA kontrastı, 44px dokunma hedefleri doğrulandı)

## Faz 1 Tamamlananlar
- [x] **İlan Modülü (`src/modules/announcements/`):** Tekil `Announcement` şeması, 24 gerçekçi kamu ilanı (`seed.ts`: 18 `acik`, 6 `kapali`), sıfır harici bağımlılıklı HTML ayrıştırıcılar (`parsers.ts`: Kariyer Kapısı, İŞKUR, Resmî Gazete + timeout destekli `fetchOfficialAnnouncements`), filtreleme/faset/senkronizasyon servisi (`service.ts`).
- [x] **Profil Eşleştirme Motoru (`src/modules/matching/`):** `@/lib/turkish`, `@/data/departments` ve `@/data/qualifications` kullanarak eğitim düzeyi, KPSS puan/türü, ikamet ili, askerlik durumu, ehliyet, sertifika ve nitelik kodlarını (`4001`/`3001`/`2001` genel kodları ve eşdeğer kodlar dahil) değerlendiren saf eşleştirme motoru (`evaluateAnnouncementMatch`, `matchAnnouncementsForProfile`).
- [x] **Veritabanı ve D1 Şeması (`src/modules/db/`, `migrations/0001_init.sql`, `wrangler.jsonc`):** `ON DELETE CASCADE` ilişkili 8 tabloluk SQLite/D1 şeması, `D1Adapter` + `MemoryDbAdapter` + `getDb()` seam'i, `0 */6 * * *` cron yapılandırması.
- [x] **Kimlik Doğrulama ve KVKK (`src/modules/identity/`):** Edge uyumlu Web Crypto (`PBKDF2` + `HMAC-SHA256`) `kbs_session` çerez yönetimi, kayıt/giriş/profil servisi ve `'SIL'` onaylı kalıcı hesap silme akışı.
- [x] **Takip ve Bildirim Tercihleri (`src/modules/tracking/`):** İlan kaydetme/çıkarma, plan limit kontrolü, bildirim tercihleri ve `EmailAdapter` seam'i arkasında hatırlatıcı tekilleştirme.
- [x] **Plan Yetkilendirme ve Demo Faturalandırma (`src/modules/billing/`):** Ücretsiz (15 görünür ilan / 10 kayıt) ve Premium (sınırsız / profil eşleşme / anlık uyarı) kapıları ve Faz 1 `DemoPaymentAdapter`.
- [x] **API Yüzeyi (`src/app/api/**`):** 14 adet `force-dynamic` Route Handler (`auth/*`, `profile`, `account`, `announcements/*`, `saved`, `notifications/preferences`, `billing/*`, `cron/sync`).
- [x] **Arayüz, Tema, Yasal Sayfalar ve PWA (`src/app/**`, `src/components/**`):** Açık/Koyu tema (`ThemeProvider`), `/` ilan akışı (`AnnouncementFeed`), `/ilan/[id]`, `/kayitli`, `/profil`, `/ayarlar`, `/premium`, `/giris`, `/kayit`, `/kpss-arsivi` (`KpssArchiveClient`), `/gizlilik-politikasi`, `/kullanim-kosullari`, manifest/icon/opengraph/sitemap.

## Doğrulama Özeti (Faz 1 Son Doğrulama)
- [x] Yasaklı referans marka taraması: 0 eşleşme (`src/`, `tests/`, `migrations/`, `docs/`, `README.md`, `AGENTS.md`, `CLAUDE.md`)
- [x] Em-dash (`\u2014`) UI/modül/dokümantasyon metin taraması: 0 eşleşme
- [x] `npm test`: 18/18 test dosyası, 265/265 test geçti (`EXIT=0`)
- [x] `npm run lint`: 0 hata (`EXIT=0`)
- [x] `npm run build`: Next.js 16.3.5 üretim derlemesi başarılı, 30 rota derlendi (`EXIT=0`)
- [x] `npm run build:worker`: OpenNext Cloudflare Worker derlemesi başarılı, `.open-next/worker.js` üretildi (`EXIT=0`)
- [x] İki eksenli kod incelemesi (`Standards` + `Spec`) ve `antislop` denetimi: Geçti (açık/koyu tema WCAG AA kontrastı, `CRON_SECRET` fail-closed üretim koruması, 44px dokunma hedefleri, Escape kapanışları, KVKK ve 3 resmî kaynak beyanları doğrulandı)

## Üretim Ortamı Önkoşulları ve Gizli Değişkenler (Harici Kurulum)
1. Cloudflare D1 veritabanı oluşturulup gerçek `database_id` değeri `wrangler.jsonc` içine yazılmalı (`REPLACE_WITH_D1_DATABASE_ID` yerine) veya `bash scripts/setup-cloudflare.sh --execute` kullanılmalı.
2. `npx wrangler d1 migrations apply kamu_bildirim_sepeti --remote` komutu ile `0001_init.sql`, `0002_phase2.sql` ve `0003_phase3.sql` uygulanmalı.
3. Cloudflare Worker ortamında aşağıdaki ortam/gizli değişkenleri tanımlanmalı:
   - Zorunlu güvenlik: `SESSION_SECRET`, `CRON_SECRET`
   - E-posta sağlayıcıları: `RESEND_API_KEY` veya `MAILCHANNELS_API_KEY`, `EMAIL_FROM`
   - Ödeme sağlayıcıları: `PAYMENT_PROVIDER` (`demo` | `stripe` | `iyzico`), `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `IYZICO_API_KEY`, `IYZICO_SECRET_KEY`, `IYZICO_BASE_URL`
   - Web Push (VAPID): `VAPID_PUBLIC_KEY`, `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`

## Sıradaki Başlangıç Adımı (Yol Haritası Sırasıyla)
- [x] **Faz 7 Tamamlandı:** Yapısal SBB/İŞKUR Kamu Memur/Kariyer Kapısı API + 179 alt kadro, 5 dk Cron + push-ingest, D1 `0004` ve Premium UI/UX canlıda doğrulandı.
- [x] **GitHub Actions Otomatik Senkronizasyon Aktivasyonu:** `.github/workflows/sync-official-sources.yml` etkinleştirildi; Cloudflare Worker ve GitHub repo `Secrets` (`CRON_SECRET`) ile `Variables` (`SYNC_TARGET_URL`) senkronize edildi.
- [x] **Faz 9 Sprint 1 Tamamlandı:** `9.703` KPSS kaydı `99.2 KB` özet JSON'a ayrıştırılarak `handler.mjs` %73.2 küçültüldü (`25.2 MB` -> `6.44 MiB`), `/analiz` SBB kartı ve canlı kaynak sağlık paneli eklendi (`Version 12e91f1e-f10e-41a6-8a8d-6d2b8ac59a86`). OpenNext R2 cache katmanı YAGNI kapsamında ertelendi.
- [ ] **Faz 9 Sprint 2 (Opsiyonel) veya Faz 10 (Düşük Öncelik):** Kaynak bazlı ayrıştırıcı alarm bildirimi/retry veya programatik `/nitelik/[kod]` + `/kurum/[slug]` SEO ve TWA Android yayını.
- [ ] **Faz 8 (En Son - Demo modunda kalsın):** Ödeme/e-posta (`Resend`/`Stripe`/`iyzico`) ürün olgunlaşınca aktif edilecek.
