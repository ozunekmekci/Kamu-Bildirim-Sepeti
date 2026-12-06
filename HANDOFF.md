# Project Handoff: Kamu Bildirim Sepeti

- **Updated:** 2026-12-06 23:16 +03:00
- **Status:** WIP (güvenilirlik paketi doğrulandı, üretim yayını sürüyor)
- **Branch / HEAD:** Uygulama revizyonu `3b67375`, `main` ve `codex/kaynaklar-ve-aday-takibi` dallarında. Bu kayıt ayrı bir belge commit'idir.
- **Live URL:** [Kamu Bildirim Sepeti](https://kpssportal.ozunekmekci.workers.dev), Worker `33e2d7ea-4d7c-4d4c-99ea-81606cd16b10`, Cron `*/5 * * * *`.
- **Database:** `kamu_bildirim_sepeti`, üretimde `0001..0008`.
- **Verified Commands:** 445/445 Vitest, lint, TypeScript, Next.js/Worker derlemeleri, Chromium, Wrangler dry-run ve yerel workerd D1 hata/yazı/yeniden deneme provası geçti.

## Current Goal

Kalıcı yazı, kaynak kapsaması, kadro doğrulaması ve gerçek cihaz teslimini güvenilir hâle getirmek. [Güvenilirlik planı](docs/RELIABILITY_PLAN.md#uygulama-sırası-ve-kabul-ölçütleri) · [Aday takibi ve mobil yayın](docs/ROADMAP.md#aday-takibi-ve-android-uygulama-planı)

## Completed Since Last Handoff

- D1 hata davranışı, tam çekim ölçümü, detay yeniden denemesi, İstanbul gün sınırı, demo e-posta ve SBB bağlantı birikimi düzeltildi. `0009_detail_retry.sql` yerel D1 üzerinde doğrulandı. [Uygulama ve saha kaydı](docs/RELIABILITY_PLAN.md#uygulama-kaydı-ve-saha-başlangıcı)

- Canlı durum ve yerel hata provalarıyla yedi bulgu kaydedildi. D1 geçici bellek riski kod ve mevcut testle, RSS saati bellek ve migrasyonlu SQLite provasıyla, detay kuyruğu ve İstanbul gece yarısı yerel provalarla doğrulandı. İlan.gov.tr genel tur başarılıyken yaklaşık 17 saattir güncellenmemişti. Bu inceleme uygulama veya üretim verisinde değişiklik yapmadı. [Bulgular ve kabul ölçütleri](docs/RELIABILITY_PLAN.md)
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

1. Üretimde `0009` migrasyonunu uygula, Worker paketini yayınla ve canlı sağlık, kaynak durumu ile öncelikli çalıştırıcıyı doğrula.
2. Tam çekim ile RSS/429 durumlarını ayır, bağımsız SBB ve Kariyer Kapısı çalıştırıcısını salt okunur saha ölçümüyle doğrula.
3. SideStore 0.5.0 (7) ile iPhone'da kayıt, belge ve takvim düzenleme akışını doğrula. Kurulu web uygulamasında tek Web Push teslimini ve ilana dönüşü dene. Play App Signing sağlandığında Android eşleştirmesini ve Play kurulumunu doğrula.

## Copy-Paste Resume Prompt

> HANDOFF.md, AGENTS.md ve docs/RELIABILITY_PLAN.md dosyalarını oku. Dalı ve son commit'i doğrula, ardından G1 kalıcı yazı regresyon provasıyla devam et.
