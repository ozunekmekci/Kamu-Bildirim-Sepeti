# Project Handoff: Kamu Bildirim Sepeti

- **Updated:** 2026-12-05 00:59 +03:00
- **Status:** READY (iOS SwiftUI beta `.ipa` paketi macOS CI uzerinde derlendi, indirildi ve dogrulandi)
- **Branch / Checkpoint:** `main` @ `fb9fa60` (`fix(ios): lipo -verify_arch arguman sirasini duzelt`) uzerine `HANDOFF.md` guncellemesi; Codex `38430d8` dahil tum mobil degisiklikler `origin/main` uzerinde.
- **Live URL:** [Kamu Bildirim Sepeti](https://kpssportal.ozunekmekci.workers.dev), Worker surumu `f1601b59-b35f-49b8-ba33-ab088d1abc6c`, Cron `*/5 * * * *`.
- **Database (D1):** `kamu_bildirim_sepeti` (`37ec183a-11be-4a6c-b0fd-caa2039677f7`, `0001..0006`).
- **Verified Commands:**
  - `npx vitest run --no-file-parallelism`: 42/42 dosya, 426/426 test gecti (`45.68s`, `EXIT=0`)
  - `npm run lint`, `npx tsc --noEmit`, `npm run build` (52 rota, `--webpack`), `CIRCLE_NODE_TOTAL=1 npm run build:worker`: `EXIT=0`
  - GitHub Actions `iOS kisisel test paketi` ([Run 47433143862](https://github.com/ozunekmekci/Kamu-Bildirim-Sepeti/actions/runs/47433143862), `macos-26`, Xcode 26.6): `success` (`arm64`, `CFBundleIdentifier: dev.ozunekmekci.kamubildirimsepeti`)
  - Yerel IPA dogrulamasi (`build/ios/Kamu-Bildirim-Sepeti-iOS-imzasiz.ipa`, `320K`): SHA-256 `8e991338c57a9b3b33482df8332acd8a61c5f447bcb642729bbc19da9efe0ced` (runner ciktisiyla birebir eslesti)

## Current Goal

Ilk cihaz iPhone. SwiftUI ile yazilan yerel iOS uygulamasini ucretsiz Apple ID kisisel imzalama ile kullanicinin iPhone'unda test etmek ve canli akislari dogrulamak (Apple Developer Program uyeligi ve Mac erisimi yok; Android TWA taslagi `/tmp/kbs-android-deferred.hixg8B` altinda ayri tutuldu). [Mobil yayin plani](docs/ROADMAP.md#mobil-yayın).

## Completed Since Last Handoff

- **iOS CI & IPA Paketi (`.github/workflows/build-ios.yml`, `fb9fa60`):** Codex'in `codex/kaynak-tazeligi` (`38430d8`) dalindaki SwiftUI `ios/` projesi `origin/main` uzerine alindi. Ilk kosudaki (`47432882016`) `lipo -verify_arch` arguman sirasi hatasi duzeltildi ve `macos-26` uzerinde [47433143862](https://github.com/ozunekmekci/Kamu-Bildirim-Sepeti/actions/runs/47433143862) basariyla tamamlandi.
- **Imzasiz `arm64` IPA Indirme & Dogrulama:** `build/ios/Kamu-Bildirim-Sepeti-iOS-imzasiz.ipa` indirildi; iceriginde `Payload/KamuBildirimSepeti.app/KamuBildirimSepeti`, `Info.plist`, `Assets.car` ve simge dosyalari dogrulandi (`build/` gitignored).
- **Tam Depo Dogrulama:** 426 Vitest testi, ESLint, TypeScript, Next.js build ve OpenNext Cloudflare Worker build hatasiz tamamlandi.

## Decisions & Constraints (Do Not Re-litigate)

- Once Faz 9 Sprint 2, sonra Faz 10, ardindan Faz 8. Odeme ve e-posta demo. Web Push mevcut Premium tercih ve aboneliklerini kullanir.
- Workflow dosyalarina (`.github/workflows/**`) dokunan push'lar SSH (`git@github.com:ozunekmekci/Kamu-Bildirim-Sepeti.git`) uzerinden yapilir (`gh` OAuth belirtecinde `workflow` kapsamı yok).
- Marka ve baglayici resmi metin kurallari `AGENTS.md` icindedir; SBB ayrinti baglantilari icin `official-link.ts` ve iOS `Portal.swift` portal geri donusu surer. Gizli degerler Git'e girmez.

## Known Risks / Open Blockers

- Imzasiz `.ipa`, ucretsiz Apple ID kisisel sertifikasiyla 7 gunluk imzalanir; Apple Developer Program uyeligi olmadan TestFlight / App Store / APNs push bildirimleri acilamaz.
- iOS uygulamasinda su an temel profil (`educationLevel`, `kpssScoreType`, `kpssScore`, `residenceCity`) var; webdeki coklu unvan/bolge/kurum izleme tercihleri (`watchPreferences`) ve iOS push henüz yok.
- Canli kullanici cihazinda iOS IPA calisma testi ve Web Push arka plan teslimi henuz gercek cihazda gozlemlenmedi.

## Next Atomic Steps

1. `build/ios/Kamu-Bildirim-Sepeti-iOS-imzasiz.ipa` paketini Windows/Linux uzerinden ucretsiz Apple ID ile imzalayip (Sideloadly veya SideStore/AltServer + iPhone Gelistirici Modu) iPhone'da ac; canli ilan akisi, detay, giris/kayit, kayitli ilanlar, profil ve hesap silme akislarini dogrula.
2. Cihaz dogrulamasi sonrasi siradaki mobil kapsami belirle: iOS izleme tercihleri (`watchPreferences`) / bildirim genisletmesi veya Android TWA (`APK`/`AAB`) derlemesi.
3. Kaynak erisimi olan surekli acik Linux calistiricida `scripts/systemd/` sablonlarini devreye al ve `/api/sync/status` uzerinden izle.

## Copy-Paste Resume Prompt

> Read `AGENTS.md`, `HANDOFF.md`, `.agents/skills/github-handoff/SKILL.md`, `docs/PROGRESS.md`, and `docs/ROADMAP.md`. Run `git status --short && git log -n 5 --oneline` and `npx vitest run --no-file-parallelism && npm run lint` to confirm baseline, and execute Next Atomic Step #1.
