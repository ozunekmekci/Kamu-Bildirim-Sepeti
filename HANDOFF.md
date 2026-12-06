# Project Handoff: Kamu Bildirim Sepeti

- **Updated:** 2026-12-07 01:30 +03:00
- **Status:** READY (Kapsama, Performans, Güvenlik paketi ve Worker `0a6d72b6` canlıda; iOS `v0.6.0 (8)` CI'da doğrulanıyor)
- **Branch / HEAD:** `main` @ `5c100d8` (4 paralel geliştirme dalı birleştirildi; bu belge güncellemesi ayrı commit).
- **Live URL:** [Kamu Bildirim Sepeti](https://kpssportal.ozunekmekci.workers.dev), Worker `0a6d72b6-e853-4b27-ac87-00dcf6684659`, Cron `*/5 * * * *`.
- **Database:** `kamu_bildirim_sepeti`, üretimde `0001..0009`.
- **Verified Commands:**
  - `npx vitest run --no-file-parallelism`: 45/45 dosya, 458/458 test geçti (`EXIT=0`)
  - `npm run lint`, `npx tsc --noEmit`, `npm run build` (54 rota), `CIRCLE_NODE_TOTAL=1 npm run build:worker`, `npx wrangler deploy --dry-run` (`9587.84 KiB` / gzip `2230.65 KiB`): `EXIT=0`
  - `node scripts/browser-audit.mjs`: `[AUDIT PASSED]` (13 rota + detay, 20 matris, 5 R-35 etkileşimi)
  - `npm run sync:remote -- --dry-run --priority-only --pdf-limit=8 --ocr-limit=2`: `pdfEnrichedCount=8`, `positionsCount=447`, `reviewedCount=6`, `errorsCount=0`
  - Canlı Worker (`0a6d72b6`): `/api/health` 200 (`mode: "d1"`, `316` kayıt), `/api/announcements?status=acik` 200 (`29.049 B`, `withExcerpt: 0`, `s-maxage=60`), `/api/sync/status` 200 (`s-maxage=30`), `/` 200 (`173.467 B`)
  - Yerel öncelikli çalıştırıcı (`kbs-priority-source.service` @ `5c100d8`): 0 hata (`updated: 138`, `2.6s`)

## Current Goal

Kadro kapsaması, düşük gecikmeli API/önbellek, kimlik doğrulama koruması ve iOS `v0.6.0 (8)` yerel hatırlatıcı/tam profil/çevrimdışı önbellek paketini fiziksel cihazda doğrulamak ve Faz 9 Sprint 2 ile Faz 10'u tamamlamak.

## Completed Since Last Handoff

- **PDF Eşleştirme Kapsaması (`requirements-review.ts`, `pdf-criteria.ts`, `tests/pdf-criteria-and-matching.test.ts`):** Standart 657 DMK / başvuru belgesi kalıplarını (`ikametgâh belgesi`, `SGK hizmet dökümü`, `deneyim şartı aranmaz`, `görevini devamlı yapmasına engel... sağlık kurulu`) ayıklayıp gerçek engelleri koruyan `hasReviewOnlyConditions`, kapsanan unvan ayıklamalı `findDistinctPositionTitles` ve çok kadrolu PDF satır tarayıcısı (en fazla 25 kadro, kadro bazlı `requirementsReviewed`) eklendi.
- **Performans, Barrel Temizliği ve D1 Bakımı (`api/announcements/route.ts`, `api/sync/status/route.ts`, `app/page.tsx`, `tracking/*`, `app/kayitli/page.tsx`, `d1-adapter.ts`, `memory-adapter.ts`):** Kalan `@/modules/announcements` ve `service` içe aktarımları `filters.ts` üzerine alındı; liste/SSR yanıtlarından `extractedTextExcerpt`/`evidence` kaldırıldı (`?q=` araması korunarak `51.5 KB` -> `29.0 KB`); anonim Edge `Cache-Control` (`s-maxage=60`/`30`), D1 `status = 'acik'` SQL itmesi ve 30 günlük `sync_runs` temizliği eklendi.
- **Auth Hız Sınırı ve Ek Kaynak İstikrarı (`src/modules/identity/rate-limit.ts`, `api/auth/{login,register,forgot-password}`, `connectors.ts`, `sync-remote.ts`):** İzolat içi IP sabit pencere hız sınırı (`15`/`10`/`6` istek / 15 dk, HTTP 429 + `Retry-After`) eklendi; `yerel_yonetimler` için `>= 8sn` zaman aşımı + tek yeniden deneme + `Accept-Language` ve `--include-supplemental` bayrağı eklendi.
- **iOS `v0.6.0 (8)` (`ios/KamuBildirimSepeti/*`, `ios/project.yml`, `ios/RELEASE_NOTES.txt`):** `DeadlineNotifications` (ücretsiz `UNUserNotificationCenter`, 3g/1g/son gün yerel hatırlatma), `LocalCache` (anlık açılış önbelleği), tam aday profili (`departmentId`, askerlik, ehliyet, sertifika/YDS, nitelik kodu), şifre sıfırlama + e-posta onayı ve kayıtlı arama alarmları eklendi.

## Decisions & Constraints (Do Not Re-litigate)

- Önce Faz 9 Sprint 2, sonra Faz 10, en son Faz 8. Ödeme ve e-posta Faz 8'e kadar demo.
- Workflow dosyalarına dokunan push'lar SSH üzerinden yapılır. Marka ve `AGENTS.md` kuralları geçerlidir.

## Known Risks / Open Blockers

- SBB ve Kariyer Kapısı tam aktarımında yerel çalıştırıcı açık Linux makineye bağlı (GitHub Actions SBB 403 / KK RSS).
- Google Play `ANDROID_PLAY_CERT_SHA256` parmak izi bekleniyor; fiziksel iPhone (`v0.6.0`) ve Android/Web Push teslimi manuel doğrulama bekliyor.

## Next Atomic Steps

1. GitHub Actions `build-ios.yml` ile `v0.6.0 (8)` SideStore yayınının yeşil olduğunu doğrula ve fiziksel iPhone'da yerel hatırlatıcılar, tam profil ve şifre/e-posta akışını dene.
2. Sürekli açık TR IP'li bağımsız çalıştırıcı sağlandığında 7 günlük kapsama ölçümünü başlat; yeni SBB/İŞKUR ilanlarında kadro bazlı `requirementsReviewed` oranını izle.
3. Play App Signing sağlandığında `ANDROID_PLAY_CERT_SHA256` ile Android TWA doğrulamasını tamamla.

## Copy-Paste Resume Prompt

> Read `AGENTS.md`, `HANDOFF.md`, `docs/PROGRESS.md`, and `docs/ROADMAP.md`. Confirm `git status --short && git log -n 3 --oneline` and execute Next Atomic Step #1.
