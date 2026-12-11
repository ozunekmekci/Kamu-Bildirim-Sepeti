# Kamu Bildirim Sepeti - Ürün ve Altyapı Yol Haritası

## Adayın Takip Akışı

Aday mezuniyet, bölüm veya meslek, KPSS puan türü ve puanını bir kez kaydeder. Sistem resmî kaynakları izler ve her kadronun şartlarını adayın profiliyle karşılaştırır. Bildirim, hangi kadronun neden uygun olabileceğini, başvuru zamanını ve resmî ilan bağlantısını gösterir.

1. **Kaynakları izle.** Her kaynak için başarısız kontrolü, başarılı çekimi ve veritabanına aktarımı kaydet. Yayın saati doğrulanabiliyorsa yayın ile aktarım arasındaki gecikmeyi ölç. SBB ve Kariyer Kapısı için erişim ve kapsama doğrulamasını ayrı yürüt.
2. **İlanı ve kadroları ayrıştır.** Aynı alımı kaynaklar arasında ilişkilendir. Asıl ilan, düzeltme ve iptal bağlarını sakla. Mezuniyet düzeyi, bölüm, nitelik kodu, KPSS türü ve taban puanı kadro bazında tut. Çıkarılan şartı resmî metindeki kanıtıyla göster.
3. **Uygunluğu açıkla.** Eşleşmeyi uygun görünen, şartı karşılamayan ve bilgi eksikliği nedeniyle inceleme isteyen kadrolar olarak işle. Adaya sonucu etkileyen şartları göster. Kritik koşul eksikse kesin uygunluk bildirimini beklet.
4. **Bildirimi güvenilir teslim et.** Kaydedilen ilan ve aday eşleşmesini mevcut Web Push kanalına bağla. Bildirim işini veritabanında kalıcı tutarak gönderimi tekrar dene. Aday, ilan ve olay türü başına tekrarları önle. Başlangıç, son başvuru ve iptal olaylarını ayrı izle.

Saha ölçümü kaynak başına çekim başarısını, son iki tam çekim arasını, çekimden D1 aktarımına kadar geçen süreyi ve erişilebilen örneklerde kaynak ilan gününü izler. Kaynak yayın saati bulunduğunda dakika düzeyinde yayın gecikmesi hesaplanabilir. Doğrulanmış örneklerde kapsama ve eşleşme hataları izlenir. Başarı eşiği saha ölçümünden sonra belirlenir.

- [x] Çoklu unvan, görev ili, bölge ve isteğe bağlı kurum tercihleri ile aynı kadroda uygunluk kontrolü
- [x] Yerel ve uzak aktarım yollarında yayın listesinin kadro ayrıntılarından önce D1'e yazılması, tamamlanan kadronun sonraki turda değerlendirilmesi
- [x] Web Push hedefi başına kalıcı teslim kaydı, geçici hata sonrası yeniden deneme ve yinelenen çalışmalarda tek gönderim
- [ ] Adayın il, unvan ve kadro uygunluğuna göre kişiye özel Web Push teslimini gerçek cihazda doğrula. Tamamlanmış başvuruların son tarih hatırlatmalarını ve yerel iOS bildirim kanalını ayrıca doğrula.
- [ ] Kesintisiz kaynak erişimi olan sürekli çalışır sunucu ve uzun dönem kapsama ölçümü
- [x] Çok kadrolu PDF tabloları (satır tarama + 657 DMK standart kalıp ayıklama); doğrulanamayan özel şartlar ve güvenilir kaynaklar arası iptal bağlantıları izlenmeye devam ediyor

## Aday Takibi ve Android Uygulama Planı

- [x] Son tam aktarımın yaşını kaynak bazında raporla ve 429 sonrasında daha uzun bekle.
- [ ] SBB ve Kariyer Kapısı tam aktarımını bilgisayardan bağımsız yürüt. Fiziksel telefonlarda kayıt, takvim, Web Push ve ilana dönüşü doğrula.
- [x] Kaydedilen ilanların doğrulanmış tarih, şart, iptal ve başvuru sonrası duyurularını kalıcı olay olarak kaydet. Değişiklik bildirimlerini aynı cihazda tekilleştir.
- [x] Kadro şartlarını olumlu, eksik ve inceleme gerektiren gerekçeleriyle ve varsa çıkarıldığı resmî metinle göster.
- [x] Başvuru hazırlığında kişisel belge işaretlerini hesaba kaydet. Resmî olarak ilişkilendirilebilen duyuruları başvuruda göster.
- [x] Mevcut ana profil ve iki adlandırılmış Premium profil için Web/iOS düzenleme, ayrı eşleşme ve profil adını taşıyan bildirimler.
- [x] Android TWA test APK'sini ve sürüm AAB'sini derle.
- [ ] Google Play imzalama sertifikasıyla alan adı bağını kur. Play test kanalındaki Android akışını gerçek cihazda doğrula.

## Mobil Yayın

- [x] iOS'ta kayıtlı ilanları son başvuru tarihine göre sırala, yaklaşan son tarihleri öne al ve ilan detayından iPhone takvimine etkinlik ekleme akışı sun.
- [x] Kayıtlı ilanlarda adayın `Hazırlanıyorum` ve `Başvurdum` durumlarını hesaba kaydet.
- [x] Kaydedilen ilanlarda resmî tarih ve şart değişikliklerini göster. Kadro bazında eşleşen, karşılanmayan ve doğrulanamayan şartları iOS'ta ayrı ayrı görünür kıl.
- [ ] Kaynak aktarımının geliştirici bilgisayarı kapalıyken de sürdüğünü doğrula. Kurulu Android ve iPhone web uygulamalarında izin ver, uygulamayı arka plana al, gerçek bir aday bildiriminin bir kez geldiğini ve doğru ilanı açtığını kontrol et. Profil, kayıtlı ilan ve hesap silme akışlarını test hesabıyla dene.
- [ ] Android'de mevcut web uygulamasını Trusted Web Activity ile paketle. Play App Signing sertifikasının SHA-256 parmak izini siteye `/.well-known/assetlinks.json` üzerinden bağla. Play'den kurulan sürümde tam ekran açılışı, haricî resmî kaynak bağlantısını ve bildirimden ilana dönüşü dene. [Android TWA kılavuzu](https://developer.chrome.com/docs/android/trusted-web-activity/quick-start).
- [ ] Play Console için Veri Güvenliği beyanını ve herkese açık `/gizlilik-politikasi#hesap-silme` bağlantısını doğrula. Mağaza açıklamasında dört resmî kaynağı bağlantılarıyla göster ve uygulamanın bağımsız olduğunu belirt. Geliştirici hesabına uygulanan test şartını Play Console'da doğrula. [Kamu bilgisi politikası](https://support.google.com/googleplay/android-developer/answer/9514050), [hesap silme politikası](https://support.google.com/googleplay/android-developer/answer/13327111), [kişisel hesaplar için test şartı](https://support.google.com/googleplay/android-developer/answer/14151465).
- [ ] iPhone'da önce Safari üzerinden ana ekrana kurulumu ve bildirimi doğrula. App Store sürümü için profil eşleşmesi, kayıtlı ilanlar ve bildirimleri mobil deneyime taşıyan ayrı bir sürüm hazırla ve TestFlight'ta dene. [iOS web bildirimleri](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/), [App Store asgari işlevsellik kuralı](https://developer.apple.com/app-store/review/guidelines/#minimum-functionality).

## Planlanan Hesap ve Profil Özellikleri

- [ ] **Şifre sıfırlama (Web + iOS):** Giriş ekranından tek dokunuşla parola sıfırlama talebi ve kod/bağlantı ile yeni parola belirleme akışı (Web + iOS `v0.6.0` arayüzü tamamlandı; canlı e-posta gönderimi Faz 8'de)
- [ ] **E-posta onayı (Web + iOS):** Kayıt sonrası ve Ayarlar üzerinden doğrulama kodu/bağlantısı gönderme, doğrulama durum rozeti ve tekrar gönderme akışı (Web + iOS `v0.6.0` arayüzü tamamlandı; canlı e-posta gönderimi Faz 8'de)
- [x] **Premium'a özel 2. ve 3. profil + profil adlandırması (Web + iOS + D1):** Premium hesapların en fazla 3 aday profili oluşturabilmesi, karışıklığı önlemek için her profile özel ad verilebilmesi (ör. "Kendi Profilim - P3", "Eşimin Profili - P93") ve profil bazlı uygun ilan eşleşmesi ile bildirim takibi.

## Faz 1: Çekirdek SaaS MVP (Mevcut Hedef)
- Tekil ilan veri modeli ve 3 resmî kaynak (`Kariyer Kapısı`, `İŞKUR`, `Resmî Gazete`) HTML ayrıştırıcıları + 24 gerçekçi başlangıç ilanı
- Mevcut 9.703 KPSS merkezi yerleştirme kadrosu arşivinin `/kpss-arsivi` altında korunması
- Aday profili tabanlı uygunluk değerlendirme motoru (`matching`)
- Edge uyumlu kimlik doğrulama, KVKK veri envanteri ve self-servis hesap silme (`identity`)
- Kayıtlı ilanlar, bildirim tercihleri ve yaklaşan son başvuru takibi (`tracking` + `EmailAdapter` seam)
- Ücretsiz / Premium plan yetkilendirme kapısı (`billing` + `DemoPaymentAdapter` seam)
- Açık ve koyu temalı, mobil uyumlu Next.js 16 + Cloudflare Workers + D1 uygulaması

## Faz 2: Canlı Veri Senkronizasyonu, E-posta ve Ödeme Entegrasyonu
- Cloudflare D1 üretim veritabanı kurulumu ve `0 */6 * * *` Cron Trigger ile otomatik resmi kaynak senkronizasyonu
- Kaynak bazlı HTML değişiklik izleme, hata alarmı ve manuel yeniden deneme paneli
- `EmailAdapter` yerine Resend veya MailChannels entegrasyonu ile günlük/anlık e-posta bildirimleri ve son başvuru hatırlatmaları
- `PaymentAdapter` yerine iyzico / Stripe abonelik ödeme akışı ve webhook doğrulaması
- E-posta doğrulama ve parola sıfırlama akışları

## Faz 3: Web Push, Gelişmiş Analitik ve SEO Genişlemesi
- PWA Service Worker üzerinden tarayıcı anlık bildirimleri (Web Push + RFC 8291/8292 sıfır bağımlılıklı Web Crypto göndericisi)
- Kurum, şehir ve nitelik kodu bazlı geçmiş alım yoğunluğu ve taban puan eğilim panoları
- Dinamik il/kurum/nitelik kodu iniş sayfaları ve otomatik sitemap genişletmesi
- Kurumsal / danışmanlık hesapları için çoklu aday profili karşılaştırma desteği

## Faz 4 & Faz 5: Operasyonel Hazırlık, Cron Giriş Noktası ve Tarayıcı Doğrulaması (Tamamlandı)
- `GET /api/health`, `.env.example`, `scripts/setup-cloudflare.sh --generate-vapid` ve `/ayarlar` altyapı hazırlığı çipleri
- `custom-worker.mjs` + `src/modules/worker/scheduled.ts` ile Cloudflare Cron `scheduled()` -> `POST /api/cron/sync` bağlantısı
- `scripts/probe-sources.ts` (`npm run probe:sources`) ve `scripts/browser-audit.mjs` (Açık/Koyu + Masaüstü/Mobil `antislop` R-35 doğrulaması)

## Faz 6 & Faz 7: Maksimum Veri Kalitesi, 5 Dakikalık Senkronizasyon ve Premium UI (Tamamlandı)
- **Canlı Resmî Bağlayıcılar:** Kariyer Kapısı JSON API (`GetIseAlimPage`, `GetIlanPreviewPublic`, `GetAltIlanInfoByIlanIdPublic`), SBB Kamu İlan (`kamuilan.sbb.gov.tr`), İŞKUR Kamu Memur (`iskur.gov.tr/ilanlar/kamu-memur-alim-ilanlari/`) ve pozitif filtreli Resmî Gazete; çapraz kaynak tekilleştirme + 81 il/ilçe/üniversite il çıkarımı
- **İnce İşlenmiş D1 (`0004_phase7_enrichment.sql`):** `announcement_positions` alt kadro tablosu, `source_checkpoints`, `saved_searches` özel alarmları, monotonik veri kalitesi koruması, ihale/yönetmelik gürültüsü temizliği ve kadro bazlı Eşleştirme Motoru v2
- **Çift Katmanlı 5 Dakikalık Tazelik:** Cloudflare Cron `*/5 * * * *` (devre kesicili hızlı Worker turu) + GitHub Actions `sync-official-sources.yml` / `npm run sync:remote` (`POST /api/cron/ingest`) ile WAF engeli olmadan 179 alt kadronun D1'e aktarımı
- **Hallmark + Antislop Premium UI:** Canlı güncellik şeridi, iç kategori sekmeleri (`Memur A/B`, `Sözleşmeli 4/B`, `Akademik`, `Kamu İşçi`, `Askerî & Kolluk`), `Mülakatsız (KPSS)` hızlı filtresi, alt kadrolu slide-over çekmece ve tek tık arama alarmı

## Öncelik Sırası (Sonraki Fazlar)
1. **Faz 9 (Orta Öncelik - Ölçeklenebilirlik, Performans ve DevOps):**
   - [x] **Sprint 1 (Tamamlandı):** `9.703` KPSS kaydını kompakt `kpss_archive_summary.json` (`99.2 KB`) özetine ayırarak Worker paketini küçültme (`handler.mjs` `25.2 MB` -> `6.44 MiB`), `/analiz` içine `kamuilan-sbb` kartı ve `/api/sync/status` kaynak sağlığı paneli ekleme
   - [x] D1 senkronizasyon geçmişinde 30 günlük temizliği, son 10 çalışmayı ve eksik kadro incelemelerini indeksle. [Canlı ölçüm](PROGRESS.md#d1-senkronizasyon-okumaları)
   - [ ] **Sprint 2 (Kaynak tazeliği ve veri doğruluğu):** Kariyer Kapısı ve SBB için son başarılı çekim ve D1'e yazım zamanlarını ayrı ölç. Kaynakların gerçek yayın gecikmesini belirle, düzenli aktarım ve hata uyarısı ekle. Resmî iptal/düzeltmeleri başvuru ilanıyla eşleştir ve aynı ilanı kaynaklar arasında tekilleştir. OpenNext R2 önbellek kararı ölçüm sonrasına ertelendi.
2. **Faz 10 (Düşük Öncelik - Büyüme, Mobil TWA & B2B):** `/nitelik/[kod]` ve `/kurum/[slug]` SEO sayfaları, PWA üzerine Android TWA Google Play yayını, danışmanlık/B2B çoklu aday modu
3. **Faz 8 (En Son - Demoda Tutulacak / Gelir Aktivasyonu):** `RESEND_API_KEY` + `STRIPE_*` / `iyzico` canlı ödeme ve e-posta anahtarları, Telegram Bot bildirimleri ve tam E2E auth+billing otomasyonu (kullanıcı kararına göre tüm ürün olgunlaşana dek demoda tutulur)
