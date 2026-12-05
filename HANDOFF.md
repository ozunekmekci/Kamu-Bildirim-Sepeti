# Project Handoff: Kamu Bildirim Sepeti

- **Updated:** 2026-12-05 14:41 +03:00
- **Status:** WIP (aday takibi ve Android paketi geliştiriliyor)
- **Branch / Checkpoint:** `main` ve `codex/kaynaklar-ve-aday-takibi` icin uygulama revizyonu `cf44399`. Bu kayit sonraki belge commit'idir.
- **Live URL:** [Kamu Bildirim Sepeti](https://kpssportal.ozunekmekci.workers.dev), Worker surumu `bbeeb8ca-7dc3-4094-b62c-909232fe765e`, Cron `*/5 * * * *`.
- **Database (D1):** `kamu_bildirim_sepeti` (`37ec183a-11be-4a6c-b0fd-caa2039677f7`, `0001..0008`).
- **Verified Commands:**
  - `npx vitest run --no-file-parallelism`: 43 dosya, 434 test gecti. Lint, TypeScript, Next.js (54 rota), Worker derlemesi ve Chromium denetimi gecti.
  - Canli ve onizleme API: 401, kayitli olmayan ilan 404, kaydet, `preparing`, `applied`, `saved` oku/yaz, kaydi kaldir ve gecici test hesabini sil akislari gecti.
  - [iOS `0.4.1 (6)` yayini](https://github.com/ozunekmekci/Kamu-Bildirim-Sepeti/actions/runs/47515374003) basarili. SideStore ve indirilen IPA eslesiyor. SHA-256 `06305ef784366f9b5bf2cbe4c3d15f768f4ce142cc3db60958b7666f553361a6`.
  - 14:40 TSİ üretim Cron: ilan.gov.tr ve Yerel Yönetimler 12'şer kayıt okudu ve ikisi de D1'e yazıldı. 23 yeni birincil kayıt, Selçuk Üniversitesi için mevcut Kariyer Kapısı kaydına bir ilan.gov.tr bağlantısı (21.12.2026). Altı kaynak [canlı durumda](https://kpssportal.ozunekmekci.workers.dev/api/sync/status) görüldü.
  - iOS takip degisiklikleriyle `npx vitest run --no-file-parallelism` (42 dosya, 429 test), `npm run lint`, `npx tsc --noEmit`, `npm run build`, `CIRCLE_NODE_TOTAL=1 npm run build:worker` ve `node scripts/browser-audit.mjs` gecti.
  - Swift 6.2 ile tarih mantigi Istanbul, Los Angeles ve Auckland saat dilimlerinde dogrulandi. Yedi gun siniri, ayni tarih sirasi, gecersiz ve iptal tarihleri, yerel tam gun etkinligi gecti.
  - macOS arm64 derlemesi [dalda](https://github.com/ozunekmekci/Kamu-Bildirim-Sepeti/actions/runs/47512985667) ve [main'de](https://github.com/ozunekmekci/Kamu-Bildirim-Sepeti/actions/runs/47513132036) gecti. SideStore kaynagi ve indirilen IPA surum, build, paket kimligi, boyut ve SHA-256 acisindan eslesiyor. SHA-256 `4544d555c3f53fe18521721650307c730015fa5ee4005e965959e07b111f65fd`.
  - `npx vitest run --no-file-parallelism`: 42/42 dosya, 429/429 test gecti (`39.27s`, `EXIT=0`)
  - `npm run lint`, `npx tsc --noEmit`, `npm run build` (52 rota, `--webpack`), `CIRCLE_NODE_TOTAL=1 npm run build:worker`: `EXIT=0`
  - Canli Worker (`865b1c3e-c7bb-4f05-b201-6ba073f5c859`): 18/18 `IST` & `FRA` probu 2xx/401 (0 HTTP 500), `kbs-priority-source.service` 0 hata (140 kayit guncellendi), `wrangler tail` 21 olayda 0 hata/istisna.
  - Canli E2E (oturum acik): `POST /api/auth/login` 200 -> `GET /api/announcements` 200 (141 acik ilan) -> `POST /api/saved` 201 -> `DELETE /api/saved` 200 -> `DELETE /api/account` 200 (test hesabi `repro-saved-1796424799@example.test` silindi).
  - GitHub Actions `iOS kisisel test paketi` ([Run 47498455275](https://github.com/ozunekmekci/Kamu-Bildirim-Sepeti/actions/runs/47498455275), `macos-26`, commit `9bdebde`): `success`, `sidestore-source.json` `v0.3.1 (4)` yayinda, SHA-256 `9625c480bffef38848f30525dfa0023e7bfdb80095f8afecd14f9d5b522a9f0a`.

## Current Goal

Kullanıcı kaynak sağlığı, ilan değişiklikleri, kadro kanıtı, başvuru hazırlığı, çoklu profil ve Android paketini onayladı. Başlangıç `bd7ece7`, temiz dal. 434 test ve lint geçti. [Uygulama planı](docs/ROADMAP.md#aday-takibi-ve-android-uygulama-planı)

Kullanici SideStore uzerinden kablosuz guncellemeyi onceki surumde dogruladi. Ilk iOS basvuru takibi paketi yayinda. Simdiki kapsam basvuru durumu, ilan.gov.tr ve Yerel Yonetimler kaynaklari, tekilleme ve mevcut kisisel bildirim hattinin dogrulanmasi. [Mobil Yayin plani](docs/ROADMAP.md#mobil-yayın)

## Completed Since Last Handoff

- Yayinda: iOS/Web basvuru durumlari, `0007_application_tracking.sql`, iki yeni resmi kaynak ve dogrulanmis kopyalar icin kaynak baglantisi birlestirme. Fiziksel iPhone dogrulamasi bekliyor.
- Cloudflare onizlemesi Yerel Yonetimler listesini (12) ve Browser Run ile ilan.gov.tr personel listesini (12) dogruladi. Selcuk Universitesi ilan metninde `04.12.2026` ile `21.12.2026` araligi okundu. Yerel Yonetimler belge alan adinin TLS yaniti `526`; kesin tarihi okunmayan duyurular acik ilana ya da bildirime donusturulmuyor.
- **iOS basvuru takibi `v0.4.0 (5)`:** `Portal.swift` ve `AnnouncementsView.swift` kayitli ilanlari aktif son tarihe gore grupluyor. `CalendarDeadlineEditor.swift` iOS takvim duzenleyicisinde yerel tam gun etkinligi aciyor.

- **IST 10ms CPU Asimi & Webpack Modul Zehirlenmesi Duzeltmesi (`src/modules/announcements/filters.ts`, `src/modules/db/{d1,memory}-adapter.ts`, `src/app/api/{announcements,cron/ingest}/route.ts`):** `filters.ts` ayristirilarak auth/ilan API rotalarindan `connectors`/`parsers` yuklenmesi kaldirildi; `listAnnouncements` icinde `includePositions: false` hafif sayac yolu, paralel 50'li kadro sorgusu, `listEnrichedAnnouncementIds()`, hedefli `upsertAnnouncements` sorgusu ve `pruneNoisyAndDemoProductionRows` projektiyonu eklendi.
- **iOS v0.3.1 (build 4) (`ios/KamuBildirimSepeti/{ProfileView,SettingsView,Portal,AnnouncementsView}.swift`, `ios/RELEASE_NOTES.txt`):** KPSS puani alanina kalici etiket, tek dokunusla temizleme, klavye ustu `Bitti`/`Temizle` araci, `Kaydet` ve kaydirmada klavye kapatma, dinamik surum numarasi ve `Portal.read` 500-504 tek seferlik yeniden denemesi eklendi.
- **Yol Haritasi (`docs/ROADMAP.md`):** `Sifre sifirlama`, `E-posta onayi` ve `Premium'a ozel 2. ve 3. profil + profil adlandirmasi` planlanan ozellikler listesine eklendi.

## Decisions & Constraints (Do Not Re-litigate)

- Once Faz 9 Sprint 2 ve yeni hesap/coklu profil ozellikleri, sonra Faz 10, ardindan Faz 8. Odeme ve e-posta demo.
- Workflow dosyalarina (`.github/workflows/**`) dokunan push'lar SSH (`git@github.com:ozunekmekci/Kamu-Bildirim-Sepeti.git`) uzerinden yapilir.
- Marka ve baglayici resmi metin kurallari `AGENTS.md` icindedir; gizli degerler Git'e girmez.

## Known Risks / Open Blockers

- Son zamanlanmis bagimsiz GitHub aktarimi (`47499542654`) SBB'de HTTP 403 aldi, Kariyer Kapisi API istegi RSS'e dustu. Iki kaynagin tam aktarimi icin bilgisayardan bagimsiz calisma henuz dogrulanmadi.
- Ucretsiz Apple ID SideStore uygulamasi 7 gunde bir Wi-Fi + LocalDevVPN uzerinden kablosuz yenilenir.
- `gh` CLI varsayilan deposu SSH remote icin `-R ozunekmekci/Kamu-Bildirim-Sepeti` bayragi gerektirir.

## Next Atomic Steps

Aktif adım: üretim Worker ve iOS yayınını doğrula. D1 0008 üretime uygulandı. Yerel D1 HTTP provasında tarih ve iptal tekrarları, belge işaretlerinin hesap izolasyonu, Premium ve ayrı profil eşleşmesi geçti. Chromium taraması ve Android APK/AAB derlemesi geçti. [Bağımsız GitHub aktarımı](https://github.com/ozunekmekci/Kamu-Bildirim-Sepeti/actions/runs/47542817952) SBB 403 ve Kariyer Kapısı RSS ile sonuçlandı. Fiziksel telefon ve Play imzası açık.

1. Fiziksel iPhone uzerinde `0.4.1 (6)` basvuru durumu ve takvim akislarini dogrula. Kisisel Web Push'ta uygun kadro, il ve unvan tercihlerine gore gercek cihaz teslimini test et.
2. Yerel Yonetimler ek belgesinin HTTPS zinciri duzeldikten sonra resmi son tarih alimini dogrula. SBB ve Kariyer Kapisi tam taramasinin bilgisayardan bagimsizligi acik.

## Copy-Paste Resume Prompt

> Read `AGENTS.md`, `HANDOFF.md`, `.agents/skills/github-handoff/SKILL.md`, `docs/PROGRESS.md`, and `docs/ROADMAP.md`. Run `git status --short && git log -n 5 --oneline` and execute Next Atomic Step #1.
