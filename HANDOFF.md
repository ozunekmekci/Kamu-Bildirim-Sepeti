# Project Handoff: Kamu Bildirim Sepeti

- **Updated:** 2026-12-12 02:31 +03:00
- **Status:** READY
- **Branch / HEAD:** `main` (son doğrulanan yayın: `027e5f1d-eb86-4e47-aadc-373aac75f829`)
- **Live URL:** [Kamu Bildirim Sepeti](https://kpssportal.ozunekmekci.workers.dev), Worker `027e5f1d-eb86-4e47-aadc-373aac75f829` (`33 ms` startup, Cron `*/5 * * * *`).
- **Database:** `kamu_bildirim_sepeti`, üretimde `0001..0011` migrasyonları tam (`No migrations to apply`).
- **Verified Commands:** `npx vitest run --no-file-parallelism` (47 dosya, 474 test, 53.27 s), `npm run lint`, `npx tsc --noEmit`, `npm run build` (54 rota), `CIRCLE_NODE_TOTAL=1 npm run build:worker`, `CIRCLE_NODE_TOTAL=1 npx wrangler deploy --dry-run` (9581.54 KiB / gzip 2230.96 KiB), `node scripts/browser-audit.mjs` (`[AUDIT PASSED]`), `systemd-analyze --user verify scripts/systemd/*.timer scripts/systemd/*.service`.

## Current Goal

Faz 9 Sprint 2 (kaynak kapsama bütünlüğü, anlık ilan tazeliği ve aday takip akışı) tamamlandı ve canlıya alındı; sıradaki odak fiziksel cihaz kabulü, 7 günlük bağımsız kapsama ölçümü ve Faz 10 hazırlığı. [Yol haritası](docs/ROADMAP.md#öncelik-sırası-sonraki-fazlar).

## Completed Since Last Handoff

- **Kaynak Eksiksizliği ve Bütünlük Denetimi (`src/modules/announcements/{connectors,application-status,supplemental-sources,filters,service,verified-aliases}.ts`, `src/app/api/cron/ingest/route.ts`, `src/modules/db/{types,d1-adapter,memory-adapter}.ts`):**
  - SBB yıl içermeyen tarih aralıklarında Aralık ilanı + Ocak başvurusu yıl hesabı düzeltildi; 8 Ocak 2027 SBB kaydı `sbbLegacyHashes` ile mevcut kimlikleri ve kayıtlı bağlantıları korunarak `2027-01` ve `yaklasan` durumuna geçti.
  - İŞKUR tarama sınırı `30 -> 81` ile çıkarıldı; Kariyer Kapısı (`ilanCountForKurum` / eksik alan), SBB (`#nav2` bağlantı sayısı) ve İŞKUR (il haritası vs tablo sayısı) eksik okuma tespitinde temiz kontrol saati ilerletmiyor.
  - `missingListingIds` ile aktarım sonrası okunabilirlik doğrulaması ve `linkSupplementalListings` ile uzak aktarımda (`POST /api/cron/ingest`) çapraz kaynak tekilleştirmesi eklendi.
- **Günlük Resmî Gazete PDF ve Yerel `ilan.gov.tr` Toplayıcıları (`scripts/{gazette,ilan-gov,pdf-extract,sync-remote}.ts`, `scripts/systemd/kbs-{priority-source,gazette,ilan-gov}.{service,timer}`):**
  - Resmî Gazete günlük `YYYYMMDD-4.htm` dizinindeki PDF'leri sayfa bazlı metin + OCR ile tarayan `--gazette-only` (`kbs-gazette.timer`, 5 dk) eklendi; 12 Aralık'ta 9 PDF'ten 5 kayıt (2 açık Kırklareli Üniversitesi alımı + 3 süre uzatım/iptal/düzeltme) canlı D1'e işlendi.
  - Cloudflare Browser Run'da HTTP 429 alan `ilan.gov.tr` için yerel headless Chromium + detay önbellekli `--ilan-gov-only` (`kbs-ilan-gov.timer`, 20 dk) ve Türkçe ay isimli başvuru aralığı ayrıştırması eklendi.
  - `kbs-priority-source.timer` 1 dakikaya (`--minute-check --include-supplemental`) alındı: değişiklik yoksa ara dakikalarda yazma yapmadan çıkar (`priority_unchanged`), yeni ilan geldiğinde 1 dakika içinde aktarır, 5. dakikalarda tam eşitleme + `yerel_yonetimler` + PDF/OCR detay zenginleştirmesi yapar.
- **Anlık Web Akışı Yenilemesi (`src/app/api/announcements/route.ts`, `src/app/page.tsx`, `src/components/AnnouncementFeed.tsx`):**
  - Anonim Edge önbelleği kaldırıldı (`Cache-Control: private, no-store`), 1 indeksli okuma yapan `?revisionOnly=1` uç noktası, 15 sn/görünürlük/çevrimiçi otomatik yenileme (arama ve filtreleri koruyarak), `Son Eklenenler` (`sort=newest`) sekmesi eklendi ve kesinti anında örnek ilan ikamesi kaldırıldı.
- **Native iOS `v0.6.2 (10)` Eşitlemesi (`ios/KamuBildirimSepeti/{Portal,AnnouncementsView,SettingsView}.swift`, `ios/project.yml`, `ios/RELEASE_NOTES.txt`):**
  - `Cache-Control: no-cache`, 15 sn ve ön plana dönüşte (`scenePhase == .active`) arama/filtreyi koruyan `?revisionOnly=1` otomatik yenileme (`FeedView` ve `MatchedAnnouncementsView`), `Son eklenen` sunucu sıralaması (`sort=newest`, `firstIngestedAt`), öğrenim/KPSS puan türü/ehliyet filtreleri, çoklu resmî kaynak doğrulaması (`VerifiedSource.safeURL`), PDF bölüm listesi ve 6 kaynaklı `coverageStatus` / `sourceHealth` telemetrisi eklendi.
  - [macOS Xcode CI #48898121293](https://github.com/ozunekmekci/Kamu-Bildirim-Sepeti/actions/runs/48898121293) geçti; SideStore `0.6.2 (10)` IPA (`1.000.564 B`, SHA-256 `b186c696f617a673d8917518f4d4706f268c0156c2ef08d6fb39629f961b1540`) doğrulandı.
- **Canlı Yayın ve Bütünlük Doğrulaması:**
  - Uzak D1'e `0010_listing_integrity.sql` ve `0011_sync_read_indexes.sql` uygulandı; Worker `027e5f1d-eb86-4e47-aadc-373aac75f829` ve `~/.local/share/kamu-bildirim-sepeti/collector` güncellendi.
  - Canlı `/api/sync/status` tüm 6 resmî kaynakta (`sbb`, `kariyer_kapisi`, `iskur`, `resmi_gazete`, `ilan_gov`, `yerel_yonetimler`) `status: "current"`, `mode: "full"`, `coverageStatus: "current"` ve `cloudflare_cron` `status: "success"` (0 hata) verdi.
  - 6 canlı kaynaktaki toplam **198** resmî ilanın üretim D1 ile birebir çapraz kontrolünde **0 eksik ilan** doğrulandı; 8 Ocak 2027 SBB ilanı ve Karayolları 3 kaynaklı birleşik kaydı (`10` kadro) canlıda doğrulandı.

## Decisions & Constraints (Do Not Re-litigate)

- Önce Faz 9 Sprint 2, sonra Faz 10, en son Faz 8. Ödeme ve e-posta Faz 8'e kadar demo.
- Marka yalnızca **Kamu Bildirim Sepeti**; em-dash (`\u2014`) yasak; Edge modüllerinde `node:*` importu yasak.
- Workflow dosyalarına dokunan push'lar SSH üzerinden yapılır.

## Known Risks / Open Blockers

- SBB, Kariyer Kapısı, Resmî Gazete PDF, Yerel Yönetimler ve İlan.gov.tr tam aktarımı Linux makinedeki `systemd` kullanıcı zamanlayıcılarına bağlıdır (makine kapalıyken Cloudflare Cron yedek olarak devreye girer ancak SBB 403 / KK RSS / İlan.gov.tr 429 verebilir).
- Google Play `ANDROID_PLAY_CERT_SHA256` parmak izi bekleniyor; fiziksel iPhone (`v0.6.2`) uçak modu soğuk açılış ve Android/Web Push cihaz teslimi manuel doğrulama bekliyor.

## Next Atomic Steps

1. SideStore `0.6.2 (10)` ile fiziksel iPhone'da otomatik yenileme, `Son eklenen` sıralaması, uçak modu soğuk açılış ve yerel hatırlatıcı akışını doğrula; Android/iOS PWA Web Push teslimini gerçek telefonda test et.
2. Bağımsız sürekli sunucu (VPS veya bulut çalıştırıcı) için `kbs-{priority-source,gazette,ilan-gov}` kurulumunu ve 7 günlük kesintisiz kapsama ölçümünü değerlendir.
3. Play App Signing SHA-256 parmak izi gelince `/.well-known/assetlinks.json` bağlantısını tamamla ve Faz 10 (`/nitelik/[kod]`, `/kurum/[slug]` SEO sayfaları) kapsamına geç.

## Copy-Paste Resume Prompt

> `HANDOFF.md`, `AGENTS.md` ve `docs/PROGRESS.md` dosyalarını oku. `git status --short && git log -n 5 --oneline` ile disk durumunu ve `npx vitest run --no-file-parallelism && npm run lint` ile temel sağlığı doğrula. Tüm `Decisions & Constraints` kurallarına uyarak `Next Atomic Steps` #1 adımından devam et.
