# Project Handoff: Kamu Bildirim Sepeti

- **Updated:** 2026-12-05 02:43 +03:00
- **Status:** READY (D1 yazma optimizasyonu canli Worker'da; iOS v0.3.0 SideStore yayinda)
- **Branch / Checkpoint:** `main` @ `4707ac5` uzerine `HANDOFF.md` guncellemesi; `origin/main` ile esitlenecek.
- **Live URL:** [Kamu Bildirim Sepeti](https://kpssportal.ozunekmekci.workers.dev), Worker surumu `0e867626-cab1-48dd-a27e-525ec532a640`, Cron `*/5 * * * *`.
- **Database (D1):** `kamu_bildirim_sepeti` (`37ec183a-11be-4a6c-b0fd-caa2039677f7`, `0001..0006`).
- **Verified Commands:**
  - `npx vitest run --no-file-parallelism`: 42/42 dosya, 427/427 test gecti (`37.43s`, `EXIT=0`)
  - `npm run lint`, `npx tsc --noEmit`, `npm run build` (52 rota, `--webpack`), `CIRCLE_NODE_TOTAL=1 npm run build:worker`: `EXIT=0`
  - Canli Worker (`0e867626-cab1-48dd-a27e-525ec532a640`): `/api/health` 200, `DELETE /api/saved` kota altinda net `503 DB_QUOTA_EXCEEDED` donuyor (`03:00 TSI` sifirlamasi bekleniyor).
  - GitHub Actions `iOS kisisel test paketi` ([Run 47448446726](https://github.com/ozunekmekci/Kamu-Bildirim-Sepeti/actions/runs/47448446726), `macos-26`, commit `4707ac5`): `success`, `sidestore-source.json` `v0.3.0 (3)` yayinda, SHA-256 `9b48303e89c961544fda8e4c8973ad8b092c8ad04a57c4a564aa08e0b7c26d83`.

## Current Goal

03:00 TSI D1 kota sifirlamasi sonrasinda canlida `DELETE /api/saved` / `sync:remote` yazma davranisini dogrulamak ve kullanicinin iOS v0.3.0 surumunu SideStore uzerinden kablosuz guncelleyip test etmesini desteklemek.

## Completed Since Last Handoff

- **D1 Yazma Tasarrufu & 503 Kota Yaniti (`src/modules/db/d1-adapter.ts`, `src/app/api/{saved,account}/route.ts`, `tests/phase7-db-sync-matching.test.ts`):** `upsertAnnouncements` degismeyen ilan ve `announcement_positions` satirlarini atlayacak sekilde guncellendi; `saved` ve `account` uc noktalarina guvenli hata kaydi ve D1 `code: 7500` kota asiminda `503 DB_QUOTA_EXCEEDED` yaniti eklendi. Canli Worker (`0e867626`) yayinlandi.
- **iOS v0.3.0 (build 3) & SideStore Turkce Guncelleme Notlari (`ios/`, `ios/RELEASE_NOTES.txt`, `.github/workflows/build-ios.yml`):** Acik/Koyu/Sistem tema secici, 4 sekmeli yapi (`Ilanlar`, `Kayitli` badge, `Profil`, `Ayarlar`), `watchPreferences` + `Bana Uygun Ilanlar`, 81 il sehir filtresi + siralama + temizlenebilir filtre etiketleri + kaydirarak kaydetme, bildirim tercihleri + kaynak sagligi ekranlari ve sorgu parametreli `DELETE /api/saved?announcementId=` eklendi.

## Decisions & Constraints (Do Not Re-litigate)

- Once Faz 9 Sprint 2, sonra Faz 10, ardindan Faz 8. Odeme ve e-posta demo.
- Workflow dosyalarina (`.github/workflows/**`) dokunan push'lar SSH (`git@github.com:ozunekmekci/Kamu-Bildirim-Sepeti.git`) uzerinden yapilir.
- Marka ve baglayici resmi metin kurallari `AGENTS.md` icindedir; gizli degerler Git'e girmez.

## Known Risks / Open Blockers

- D1 gunluk 100k yazma kotasi 00:00 UTC (03:00 TSI) itibariyla sifirlanir; sifirlandiktan sonra test hesabi `repro-saved-1796424799@example.test` temizlenmeli.
- Ucretsiz Apple ID SideStore uygulamasi 7 gunde bir Wi-Fi + LocalDevVPN uzerinden kablosuz yenilenir.

## Next Atomic Steps

1. Saat 03:00 TSI (00:00 UTC) sonrasi canli D1 uzerinde `DELETE /api/saved` (`200 OK`) ile `kbs-priority-source.service` yazma tasarrufunu dogrula ve `repro-saved-1796424799@example.test` kaydini sil.
2. Kullanicinin SideStore uzerinden `v0.3.0` kablosuz guncellemesi sonrasi verecegi geri bildirimlere gore iOS iyilestirmelerine veya Faz 9 Sprint 2 / Faz 10'a devam et.

## Copy-Paste Resume Prompt

> Read `AGENTS.md`, `HANDOFF.md`, `.agents/skills/github-handoff/SKILL.md`, `docs/PROGRESS.md`, and `docs/ROADMAP.md`. Run `git status --short && git log -n 5 --oneline` and execute Next Atomic Step #1.
