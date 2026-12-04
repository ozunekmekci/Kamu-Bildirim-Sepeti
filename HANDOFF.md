# Project Handoff: Kamu Bildirim Sepeti

- **Updated:** 2026-12-05 02:02 +03:00
- **Status:** READY (iOS SwiftUI v0.2.0 IPA derlendi ve Masaustune kondu; canli D1 gunluk yazma kotasi 03:00 TSI sifirlanacak)
- **Branch / Checkpoint:** `main` @ `ea8d86a` uzerine `HANDOFF.md` guncellemesi; `origin/main` ile esitlenecek.
- **Live URL:** [Kamu Bildirim Sepeti](https://kpssportal.ozunekmekci.workers.dev), Worker surumu `f1601b59-b35f-49b8-ba33-ab088d1abc6c`, Cron `*/5 * * * *`.
- **Database (D1):** `kamu_bildirim_sepeti` (`37ec183a-11be-4a6c-b0fd-caa2039677f7`, `0001..0006`).
- **Verified Commands:**
  - GitHub Actions `iOS kisisel test paketi` ([Run 47440860135](https://github.com/ozunekmekci/Kamu-Bildirim-Sepeti/actions/runs/47440860135), `macos-26`, Xcode 26.6, commit `ea8d86a`): `success` (`arm64`, `CFBundleIdentifier: dev.ozunekmekci.kamubildirimsepeti`)
  - iOS v0.2.0 IPA (`build/ios/Kamu-Bildirim-Sepeti-iOS-imzasiz.ipa` & `~/Masaüstü/Kamu-Bildirim-Sepeti-iOS-imzasiz.ipa`, `415K`): SHA-256 `8ab52817d24f48eaa64cd20d11f36fcbf639c49255c41ff17f87db0193474598`
  - Yerel `wrangler dev --local`: `POST /api/saved` (201), `DELETE /api/saved` (govde + sorgu, 200), `DELETE /api/account` (200) gecti.

## Current Goal

Kullanicinin iOS v0.2.0 paketini iPhone'da dogrulamasi ve `D1Adapter.upsertAnnouncements` yazma butcesini optimize ederek Cloudflare D1 ucretsiz katman (100 bin satir/gun) limitinin asilmasini kalici olarak onlemek. [Mobil yayin plani](docs/ROADMAP.md#mobil-yayın).

## Completed Since Last Handoff

- **iOS v0.2.0 UI/UX & Liquid Glass Duzeltmeleri (`ea8d86a`, Run `47440860135`):** `FeedView` icindeki `.safeAreaInset(edge: .top)` kaldirilarak iOS 26 buyuk baslik ve arama cubugu duzeltildi; kalici `List` + segmente durum secici + kategori/mulakatsiz filtre menusu + Turkce tarih/kadro etiketleri + `ShareLink` + SBB kurum adi kopyalama + `SavedView` saga kaydirarak silme ve Hesap sekmesi kisayolu + OLED Koyu Tema `AccentColor` (`#FF453A`) eklendi. Yeni IPA Masaustune kopyalandi.
- **Kayitli Ilan Kaldirma 500 Kok Nedeni Tespiti:** Canli D1 uzerinde `DELETE /api/saved` ve `DELETE /api/account` 500 hatasinin Cloudflare D1 ucretsiz katman gunluk satir yazma kotasi asimindan kaynaklandigi dogrulandi (`code: 7500`, `rows_written_24h: 112.011 > 100.000/gun`; 00:00 UTC / 03:00 TSI sifirlanir). Yerel Worker (`wrangler dev --local`) uzerinde tum `DELETE` uc noktalari `200 OK` dondu.

## Decisions & Constraints (Do Not Re-litigate)

- Once Faz 9 Sprint 2, sonra Faz 10, ardindan Faz 8. Odeme ve e-posta demo. Web Push mevcut Premium tercih ve aboneliklerini kullanir.
- Workflow dosyalarina (`.github/workflows/**`) dokunan push'lar SSH (`git@github.com:ozunekmekci/Kamu-Bildirim-Sepeti.git`) uzerinden yapilir.
- Marka ve baglayici resmi metin kurallari `AGENTS.md` icindedir; gizli degerler Git'e girmez.

## Known Risks / Open Blockers

- **D1 Ucretsiz Katman Yazma Limiti (`code: 7500`):** 5 dakikalik senkronizasyon (`kbs-priority-source.timer` + Worker cron `*/5` + GitHub Actions) degismeyen satirlari da D1'e tekrar yazdigi icin `rows_written_24h = 112.011` ile gunluk 100 bin yazma sinirini asti; saat 03:00 TSI (00:00 UTC) itibariyla sifirlanir.
- Uzak D1'de test icin olusturulan `repro-saved-1796424799@example.test` kullanicisi D1 yazma kotasi sifirlandiktan sonra silinmeli.
- Ucretsiz Apple ID ile imzalanan iPhone uygulamasi 7 gunde bir iLoader uzerinden yenilenir.

## Next Atomic Steps

1. D1 yazma tasarrufu yap: `D1Adapter.upsertAnnouncements` ve senkronizasyon betiklerinde `content_hash` / degisiklik kontrolu ile degismeyen ilan ve kadrolari D1'e yeniden yazmayi atla; `kbs-priority-source.timer` ile Worker/Actions cakismasini azalt ve `repro-saved-1796424799@example.test` kaydini temizle (03:00 TSI sonrasi canlida `DELETE /api/saved` dogrula).
2. Kullanici Masaustundeki v0.2.0 `.ipa` dosyasini iLoader ile iPhone'a yukleyip Liquid Glass gorunumunu test ettikten sonra sonraki kapsami sec (iOS `watchPreferences` vs Android TWA).

## Copy-Paste Resume Prompt

> Read `AGENTS.md`, `HANDOFF.md`, `.agents/skills/github-handoff/SKILL.md`, `docs/PROGRESS.md`, and `docs/ROADMAP.md`. Run `git status --short && git log -n 5 --oneline` and execute Next Atomic Step #1.
