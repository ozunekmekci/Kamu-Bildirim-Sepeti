# Project Handoff: Kamu Bildirim Sepeti

- **Updated:** 2026-12-12 01:06 +03:00
- **Status:** READY (D1 indeksleri canlıda, Worker değişiklikleri yayın bekliyor)
- **Branch / HEAD:** `main` @ `7e4ea56` tabanında D1 optimizasyonu. Devir ve uygulama değişiklikleri bu commit içinde.
- **Live URL:** [Kamu Bildirim Sepeti](https://kpssportal.ozunekmekci.workers.dev), Cron `*/5 * * * *`. Son kayıtlı Worker `0a6d72b6`. Bu çalışmada Worker yayımlanmadı.
- **Database:** `kamu_bildirim_sepeti`, üretimde migrasyon kaydı `0001..0009`. `0011_sync_read_indexes.sql` doğrudan uygulandı. Wrangler listesinde 0010 ve 0011 bekliyor.
- **Verified Commands:** `npx vitest run --no-file-parallelism` 46 dosya, 465 test (48 s), `npm run lint`, `npx tsc --noEmit`, `npm run build` (54 sayfa), `CIRCLE_NODE_TOTAL=1 npm run build:worker`, `CIRCLE_NODE_TOTAL=1 npx wrangler deploy --dry-run` (gzip 2236.80 KiB) geçti.

## Current Goal

Faz 9 Sprint 2 kapsamında senkronizasyonun D1 okuma maliyetini azalt ve 30 günlük çalışma geçmişini koru. [Yol haritası](docs/ROADMAP.md#öncelik-sırası-sonraki-fazlar) ve [güvenilirlik planı](docs/RELIABILITY_PLAN.md#uygulama-sırası-ve-kabul-ölçütleri).

## Completed Since Last Handoff

- `wrangler d1 insights` son 24 saatte 645 temizlik sorgusunda 3.560.394 okuma ve sıfır yazma gösterdi. `migrations/0011_sync_read_indexes.sql` tarih indeksini, inceleme alanı eksik kadrolar için kısmi indeksi ve `PRAGMA optimize` adımını içerir.
- Canlı D1'de eşik için eşdeğer COUNT sorgusu 5.817 → 1, son 10 çalışma 11.634 → 10, eksik kadro incelemeleri 1.011 → 58 ve örnek Kariyer Kapısı detay adayları 1.108 → 77 satır okudu. DELETE planı indeksli aramaya geçti. Yerel Miniflare provasında 5.817 kayıtla DELETE doğrudan 5.817 → 1 okuma yaptı. `/api/health` D1 sağlıklı, `/api/sync/status` 10 çalışma döndürdü.
- `src/modules/db/d1-adapter.ts` başlangıçta ilk ilanı bulunca durur ve eksik kadrolar için kısmi indeksle aynı koşulu kullanır. Bu iki kod değişikliği Worker yayını bekliyor. Gerçek toplam isteyen çağrılar korunuyor.
- `tests/phase7-db-sync-matching.test.ts` indeksleri, sınır tarihini ve NULL/false ayrımını kontrol eder. `tests/identity-tracking-billing.test.ts` başlangıçta süresi dolan ilan yüzünden başarısızdı. Testin saati hatırlatma tarihiyle eşitlendi.
- Yerel Wrangler D1'de hem 0001..0011 sırası hem 0009 üzerine bağımsız indeks + 0010 + 0011 tekrarı geçti. Kayıtlı ilanları birleştiren 0010 üretimde çalıştırılmadı.

## Sistematik hata düzeltmesi (7 Aralık)

- 7 Aralık hata raporundaki 11 bulgu ele alındı. Arama, kadro şartı kapsamı, eski aktarım sırası, resmî kimlikler ve PDF yeniden işleme düzeltildi. Kadro değişikliği olayı, alarm filtreleri ve iOS çevrimdışı kayıtlar ile son tarih sıralaması güncellendi.
- `0010_listing_integrity.sql` yerel workerd D1'da geçti. Üç resmî Karayolları kaydı, kayıtlı ilerleme ve belge işaretleriyle korundu. Resmî PDF 10 pozisyon ve toplam 14 kontenjan üretti.
- 465 test, lint, TypeScript, Next.js, Worker derlemesi, Chromium ve Wrangler dry-run geçti. [iOS 0.6.1 (9)](https://github.com/ozunekmekci/Kamu-Bildirim-Sepeti/actions/runs/47718943040) SideStore'da. İndirilen IPA ve kaynak kaydı sürüm, paket kimliği, boyut ve SHA-256 açısından eşleşti. Fiziksel cihaz kabulü açık.
- Canlı D1'da 0010 uygulanması ve Worker yayını bekliyor. [Güvenilirlik planı](docs/RELIABILITY_PLAN.md#uygulama-sırası-ve-kabul-ölçütleri)

## Decisions & Constraints (Do Not Re-litigate)

- Önce Faz 9 Sprint 2, sonra Faz 10, en son Faz 8. Ödeme ve e-posta Faz 8'e kadar demo.
- Workflow dosyalarına dokunan push'lar SSH üzerinden yapılır. Marka ve `AGENTS.md` kuralları geçerlidir.

## Known Risks / Open Blockers

- 01.05 TSİ kontrolünde iki öncelikli tur başarılı. Cron 39 kayıt, kısmi durum ve sıfır işlem hatası bildirdi. İlan.gov.tr hız sınırında, Yerel Yönetimler hata durumunda. Insights bu turdaki DELETE sayacını henüz ayrı göstermedi.
- SBB ve Kariyer Kapısı tam aktarımında yerel çalıştırıcı açık Linux makineye bağlı (GitHub Actions SBB 403 / KK RSS).
- Google Play `ANDROID_PLAY_CERT_SHA256` parmak izi bekleniyor; fiziksel iPhone (`v0.6.1`) ve Android/Web Push teslimi manuel doğrulama bekliyor.

## Next Atomic Steps

1. Planlı Worker yayınında önce `npx wrangler d1 migrations list kamu_bildirim_sepeti --remote` ile durumu kontrol et. 0010 ve tekrar uygulanabilir 0011 migrasyonlarını sırayla tamamla. Ardından Worker yayınını doğrula. Öncelikli kaynak çalıştırıcısını aynı revizyona al. Karayolları bağlantılarını ve arama sonucunu yayından sonra salt okunur kontrol et.
2. SideStore 0.6.1 (9) ile fiziksel iPhone'da uçak moduyla soğuk açılış, sıralama, yerel hatırlatıcı akışını doğrula.
3. Bağımsız yedi günlük kaynak kapsama ölçümü ve Play App Signing doğrulaması açık.

## Copy-Paste Resume Prompt

> HANDOFF.md, AGENTS.md ve docs/PROGRESS.md dosyalarını oku. main revizyonunu doğrula. Canlı D1 indekslerini ve 0010/0011 migrasyon durumunu kontrol et. Worker yayın planından devam et.
