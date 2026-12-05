# Project Handoff: Kamu Bildirim Sepeti

- **Updated:** 2026-12-05 21:40 +03:00
- **Status:** READY (web ve iOS yayında, fiziksel cihaz ve Google Play doğrulamaları açık)
- **Branch / HEAD:** Uygulama revizyonu `3b67375`, `main` ve `codex/kaynaklar-ve-aday-takibi` dallarında. Bu kayıt ayrı bir belge commit'idir.
- **Live URL:** [Kamu Bildirim Sepeti](https://kpssportal.ozunekmekci.workers.dev), Worker `33e2d7ea-4d7c-4d4c-99ea-81606cd16b10`, Cron `*/5 * * * *`.
- **Database:** `kamu_bildirim_sepeti`, üretimde `0001..0008`.
- **Verified Commands:** `npx vitest run --no-file-parallelism` 439/439, `npm run lint`, `npx tsc --noEmit`, `npm run build`, `CIRCLE_NODE_TOTAL=1 npm run build:worker`, `wrangler deploy --dry-run` ve `node scripts/browser-audit.mjs` geçti.

## Current Goal

İlan değişikliği, kadro kanıtı, belge hazırlığı, çoklu profil ve Android paketinden sonra gerçek cihazda kayıt, takvim ve Web Push teslimini doğrulamak. [Uygulama planı](docs/ROADMAP.md#aday-takibi-ve-android-uygulama-planı)

## Completed Since Last Handoff

- Web ve iOS'ta doğrulanmış ilan değişiklikleri, iptal, düzeltme ve ilişkilendirilebilen sonraki duyurular; belge hazırlığı ve kadro şartı kanıtı eklendi. D1 `0008` kalıcı olayları, belge işaretlerini ve iki ek Premium profili tutuyor.
- Eşzamanlı bildirim denemeleri tek teslim kaydıyla doğrulandı. Yerel D1 provasında tekrarlı tarih değişikliği ve iptal, canlı D1 provasında hesap izolasyonu ve Premium aday eşleşmesi geçti. Canlı geçici hesaplar silindi.
- Kaynak durumu altı kaynak için son başarılı çekim ve aktarım yaşını raporluyor. İlan.gov.tr HTTP 429 sonrasında 60 dakika bekliyor. Öncelikli yerel çalıştırıcı `3b67375` ile 21.37 TSİ'de 138 kaydı güncelledi. 21.40 TSİ Cloudflare Cron 36 kayıtla başarılı oldu. İlan.gov.tr son başarılı çekimi eski olduğu için panelde gecikmeli kaldı.
- [SideStore iOS 0.5.0 (7)](https://github.com/ozunekmekci/Kamu-Bildirim-Sepeti/actions/runs/47554865260) yayında. İndirilen IPA, SideStore kaydıyla paket kimliği, sürüm, boyut ve SHA-256 açısından eşleşti. SHA-256 `7e9dbac62c66e4fa5dac9d82e4fb16067e5138737180546534778e1e7213064f`.
- [Android TWA](android/README.md) API 36 için test APK ve imzasız yayın AAB'si üretti. APK imzası ve emülatöre kurulumu geçti. Emülatörde sistem arayüzü zaman aşımına uğradığı için tam açılış doğrulaması açık.

## Decisions & Constraints

- Faz 9 Sprint 2 ve hesap/profil işleri Faz 10'dan önce, canlı ödeme ve e-posta Faz 8'e kadar demo.
- Workflow dosyaları değişirse GitHub'a SSH üzerinden gönder. Marka ve resmî metin kuralları `AGENTS.md` içinde. Gizli değerleri Git'e alma.

## Known Risks / Open Blockers

- SBB ve Kariyer Kapısı tam aktarımında yerel çalıştırıcı açık bilgisayara bağlı. [Bağımsız GitHub çalıştırması](https://github.com/ozunekmekci/Kamu-Bildirim-Sepeti/actions/runs/47547798968) SBB HTTP 403 ve Kariyer Kapısı RSS'e dönüş gösterdi.
- Google Play yükleme imzası ve Play App Signing sertifikasının SHA-256 parmak izi bekleniyor. `ANDROID_PLAY_CERT_SHA256` gelene kadar Android alan adı eşleştirmesi yayınlanmaz.
- Fiziksel iPhone, Android ve arka plan Web Push teslimi manuel olarak doğrulanacak. SideStore ücretsiz Apple hesabıyla yedi günde bir yenilenir.

## Next Atomic Steps

1. SideStore 0.5.0 (7) ile iPhone'da kayıt ve belge işaretlerini, bir takvim etkinliğini güncellemeyi, kurulu web uygulamasında tek Web Push teslimini ve ilana dönüşü doğrula.
2. Play App Signing sertifikası sağlandığında alan adı eşleştirmesini doğrula, yükleme imzalı AAB'yi test kanalında dene.
3. SBB ve Kariyer Kapısı için tam çekim yapabilen bilgisayardan bağımsız çalıştırıcıyı ve kaynak kapsamasını doğrula.

## Copy-Paste Resume Prompt

> HANDOFF.md, AGENTS.md ve docs/ROADMAP.md içindeki Aday Takibi ve Android Uygulama Planı'nı oku. Dalı ve son commit'i doğrula, ardından Next Atomic Steps bölümündeki ilk açık adımdan devam et.
