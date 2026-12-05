# Project Handoff: Kamu Bildirim Sepeti

- **Updated:** 2026-12-05 14:12 +03:00
- **Status:** WIP (basvuru durumu, alti resmi kaynak ve kisisel bildirimler)
- **Branch / Checkpoint:** `codex/kaynaklar-ve-aday-takibi` @ `76640da`. Baslangicta 429 test ve lint gecti.
- **Live URL:** [Kamu Bildirim Sepeti](https://kpssportal.ozunekmekci.workers.dev), Worker surumu `865b1c3e-c7bb-4f05-b201-6ba073f5c859`, Cron `*/5 * * * *`.
- **Database (D1):** `kamu_bildirim_sepeti` (`37ec183a-11be-4a6c-b0fd-caa2039677f7`, `0001..0006`).
- **Verified Commands:**
  - iOS takip degisiklikleriyle `npx vitest run --no-file-parallelism` (42 dosya, 429 test), `npm run lint`, `npx tsc --noEmit`, `npm run build`, `CIRCLE_NODE_TOTAL=1 npm run build:worker` ve `node scripts/browser-audit.mjs` gecti.
  - Swift 6.2 ile tarih mantigi Istanbul, Los Angeles ve Auckland saat dilimlerinde dogrulandi. Yedi gun siniri, ayni tarih sirasi, gecersiz ve iptal tarihleri, yerel tam gun etkinligi gecti.
  - macOS arm64 derlemesi [dalda](https://github.com/ozunekmekci/Kamu-Bildirim-Sepeti/actions/runs/47512985667) ve [main'de](https://github.com/ozunekmekci/Kamu-Bildirim-Sepeti/actions/runs/47513132036) gecti. SideStore kaynagi ve indirilen IPA surum, build, paket kimligi, boyut ve SHA-256 acisindan eslesiyor. SHA-256 `4544d555c3f53fe18521721650307c730015fa5ee4005e965959e07b111f65fd`.
  - `npx vitest run --no-file-parallelism`: 42/42 dosya, 429/429 test gecti (`39.27s`, `EXIT=0`)
  - `npm run lint`, `npx tsc --noEmit`, `npm run build` (52 rota, `--webpack`), `CIRCLE_NODE_TOTAL=1 npm run build:worker`: `EXIT=0`
  - Canli Worker (`865b1c3e-c7bb-4f05-b201-6ba073f5c859`): 18/18 `IST` & `FRA` probu 2xx/401 (0 HTTP 500), `kbs-priority-source.service` 0 hata (140 kayit guncellendi), `wrangler tail` 21 olayda 0 hata/istisna.
  - Canli E2E (oturum acik): `POST /api/auth/login` 200 -> `GET /api/announcements` 200 (141 acik ilan) -> `POST /api/saved` 201 -> `DELETE /api/saved` 200 -> `DELETE /api/account` 200 (test hesabi `repro-saved-1796424799@example.test` silindi).
  - GitHub Actions `iOS kisisel test paketi` ([Run 47498455275](https://github.com/ozunekmekci/Kamu-Bildirim-Sepeti/actions/runs/47498455275), `macos-26`, commit `9bdebde`): `success`, `sidestore-source.json` `v0.3.1 (4)` yayinda, SHA-256 `9625c480bffef38848f30525dfa0023e7bfdb80095f8afecd14f9d5b522a9f0a`.

## Current Goal

Kullanici SideStore uzerinden kablosuz guncellemeyi onceki surumde dogruladi. Ilk iOS basvuru takibi paketi yayinda. Simdiki kapsam basvuru durumu, ilan.gov.tr ve Yerel Yonetimler kaynaklari, tekilleme ve mevcut kisisel bildirim hattinin dogrulanmasi. [Mobil Yayin plani](docs/ROADMAP.md#mobil-yayın)

## Completed Since Last Handoff

- Yerelde: iOS/Web basvuru durumlari, `0007_application_tracking.sql`, iki yeni resmi kaynak ve dogrulanmis kopyalar icin kaynak baglantisi birlestirme. Fiziksel iPhone, canli Worker ve SideStore dogrulamasi bekliyor.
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

1. Tum kapilari calistir, D1 `0007` ve Cloudflare uretim yayini sonrasi iki kaynagin checkpoint ve ilanlarini dogrula. iOS `0.4.1 (6)` SideStore paketini kontrol et.
2. Fiziksel iPhone uzerinde basvuru durumu ve takvim akislarini dogrula. SBB ve Kariyer Kapisi tam taramasinin bilgisayardan bagimsizligi ve bildirim cihaz teslimi acik.

## Copy-Paste Resume Prompt

> Read `AGENTS.md`, `HANDOFF.md`, `.agents/skills/github-handoff/SKILL.md`, `docs/PROGRESS.md`, and `docs/ROADMAP.md`. Run `git status --short && git log -n 5 --oneline` and execute Next Atomic Step #1.
