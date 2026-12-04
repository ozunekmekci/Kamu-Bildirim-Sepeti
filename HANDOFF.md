# Project Handoff: Kamu Bildirim Sepeti

- **Updated:** 2026-12-05 01:25 +03:00
- **Status:** READY (iOS SwiftUI beta `.ipa` kullanicinin iPhone cihazina kuruldu; siradaki mobil ozellik veya Android adimina hazir)
- **Branch / Checkpoint:** `main` @ `2b456bb` uzerine `HANDOFF.md` guncellemesi; `origin/main` ile esitlenecek.
- **Live URL:** [Kamu Bildirim Sepeti](https://kpssportal.ozunekmekci.workers.dev), Worker surumu `f1601b59-b35f-49b8-ba33-ab088d1abc6c`, Cron `*/5 * * * *`.
- **Database (D1):** `kamu_bildirim_sepeti` (`37ec183a-11be-4a6c-b0fd-caa2039677f7`, `0001..0006`).
- **Verified Commands:**
  - `npx vitest run --no-file-parallelism`: 42/42 dosya, 426/426 test gecti (`45.68s`, `EXIT=0`)
  - `npm run lint`, `npx tsc --noEmit`, `npm run build` (52 rota, `--webpack`), `CIRCLE_NODE_TOTAL=1 npm run build:worker`: `EXIT=0`
  - GitHub Actions `iOS kisisel test paketi` ([Run 47433143862](https://github.com/ozunekmekci/Kamu-Bildirim-Sepeti/actions/runs/47433143862), `macos-26`, Xcode 26.6): `success` (`arm64`, `CFBundleIdentifier: dev.ozunekmekci.kamubildirimsepeti`)
  - Yerel IPA (`build/ios/Kamu-Bildirim-Sepeti-iOS-imzasiz.ipa` & `~/Masaüstü/Kamu-Bildirim-Sepeti-iOS-imzasiz.ipa`, `320K`): SHA-256 `8e991338c57a9b3b33482df8332acd8a61c5f447bcb642729bbc19da9efe0ced`

## Current Goal

iPhone'da kurulu SwiftUI beta uzerinde canli deneyimi gelistirmek (or. coklu unvan/bolge izleme tercihleri `watchPreferences`, bildirim/eslesme iyilestirmeleri) veya Android TWA (`APK`/`AAB`) dagitimina gecmek. [Mobil yayin plani](docs/ROADMAP.md#mobil-yayın).

## Completed Since Last Handoff

- **iOS CI & IPA Paketi (`.github/workflows/build-ios.yml`, `fb9fa60`):** `ios/` SwiftUI beta `origin/main` uzerine alindi, `lipo -verify_arch` duzeltildi, macOS CI `47433143862` basariyla tamamlandi ve `arm64` IPA indirildi.
- **CachyOS USB + iPhone Kurulumu (`usbmuxd`, `iloader 2.4.3-1`):** `usbmuxd` ve yerel `cachyos/iloader` kuruldu; `idevicepair` ile cihaz (`00008140-001430CA227B001C`) eslestirildi ve kullanici `.ipa` paketini fiziksel iPhone'una yukledi.

## Decisions & Constraints (Do Not Re-litigate)

- Once Faz 9 Sprint 2, sonra Faz 10, ardindan Faz 8. Odeme ve e-posta demo. Web Push mevcut Premium tercih ve aboneliklerini kullanir.
- Workflow dosyalarina (`.github/workflows/**`) dokunan push'lar SSH (`git@github.com:ozunekmekci/Kamu-Bildirim-Sepeti.git`) uzerinden yapilir.
- Marka ve baglayici resmi metin kurallari `AGENTS.md` icindedir; SBB ayrinti baglantilari icin `official-link.ts` ve iOS `Portal.swift` portal geri donusu surer. Gizli degerler Git'e girmez.

## Known Risks / Open Blockers

- Ucretsiz Apple ID ile imzalanan iPhone uygulamasi 7 gunde bir iLoader uzerinden yenilenir; Apple Developer Program uyeligi olmadan TestFlight / App Store / APNs push acilamaz.
- iOS uygulamasinda su an temel profil alanlari var; webdeki coklu unvan/bolge/kurum izleme tercihleri (`watchPreferences`) ve iOS push henuz eklenmedi.

## Next Atomic Steps

1. Kullanicinin iPhone cihaz testinden gelen geri bildirimlere gore iOS uygulamasini genislet (or. `watchPreferences` coklu unvan/bolge/kurum secimi, filtreler, UI cilasi) veya ertelenmis Android TWA (`APK`/`AAB`) paketini hazirla.
2. Kaynak erisimi olan surekli acik Linux calistiricida `scripts/systemd/` sablonlarini devreye al ve `/api/sync/status` uzerinden izle.

## Copy-Paste Resume Prompt

> Read `AGENTS.md`, `HANDOFF.md`, `.agents/skills/github-handoff/SKILL.md`, `docs/PROGRESS.md`, and `docs/ROADMAP.md`. Run `git status --short && git log -n 5 --oneline` and `npx vitest run --no-file-parallelism && npm run lint` to confirm baseline, and execute Next Atomic Step #1.
