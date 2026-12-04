# Project Handoff: Kamu Bildirim Sepeti

- **Updated:** 2026-12-04 15:50 +03:00
- **Status:** WIP (kaynak tazeliği ölçümleri geliştiriliyor, SBB erişim engeli sürüyor)
- **Aktif dal / taban:** `codex/kaynak-tazeligi` @ `f9d711a`. Başlangıç doğrulaması 424 test ve lint geçti.
- **Aktif değişiklik:** `0005_source_freshness.sql`, `/api/cron/ingest`, kaynak bağlayıcıları, D1 ve bellek adaptörleri ile `/analiz#kaynak-durumu`. Yerel D1 Worker testinde kısmi başarı ve sırası bozulmuş aktarım doğrulandı. 424 test ve lint geçti. Canlı D1 şema değişikliği ve yayın bekliyor.
- **Branch / Checkpoint:** `main` @ `8a269ac` (yayındaki kod), denetim tabanı `d330c73`, yerel dal `codex/yaklasan-ilanlar`
- **Live URL:** `https://kpssportal.ozunekmekci.workers.dev` (Version `7e5b9e16-0b95-4a11-a905-6deee9ba6788`, Cron `*/5 * * * *`)
- **Database (D1):** `kamu_bildirim_sepeti` (`37ec183a-11be-4a6c-b0fd-caa2039677f7`, `EEUR`, `0001..0004`, canlı API'de 111 açık, 17 yaklaşan, 64 kapalı)
- **Verified Baseline Commands:**
  - `npx vitest run --no-file-parallelism`: 42/42 dosya, 421/421 test gecti (`43.76s`, `EXIT=0`)
  - `npm run lint`, `npx tsc --noEmit`, `npm run build` (53 rota), `npm run build:worker`: `EXIT=0`
  - Hijyen kontrolu (`AGENTS.md` 10+, `CLAUDE.md`, `GEMINI.md`, `.github/copilot-instructions.md`, `.cursor/rules/project.mdc`, `.windsurfrules`, `.clinerules`, `HANDOFF.md`, `.agents/skills/github-handoff/SKILL.md`): `0` em-dash (`\u2014`)
- **Bu değişiklik:** `npm test -- --no-file-parallelism` (42 dosya, 424 test), `npm run lint`, `npx tsc --noEmit`, `npm run build` (53 rota), `CIRCLE_NODE_TOTAL=1 npm run build:worker`, Wrangler paket provası, `node scripts/browser-audit.mjs` (14 rota, 20 yerleşim, 5 etkileşim) ve `git diff --check` geçti. Canlı API sağlığı, açık/yaklaşan/kapalı filtreleri ve 390×844 Chromium'da yaklaşan sekmesi ile Bozköy iptal detayı doğrulandı.

## Current Goal
Resmî ilanları aday adına takip et, kadro koşullarını KPSS profiliyle eşleştir ve uygun ilanları bildirimle ulaştır. Aktif geliştirme, kaynak çekimi ve D1 aktarımını ayrı ölçüp kaynak hatasını görünür kılmak. [Faz 9 Sprint 2 planı](docs/ROADMAP.md#öncelik-sırası-sonraki-fazlar).

## Completed Since Last Handoff (Coklu-Ajan Uyumluluk & Direktif Optimizasyonu)
- **Yaklaşan başvurular:** `src/modules/announcements/application-status.ts`, D1/bellek bağdaştırıcıları, `/api/announcements` ve ilan görünümleri. İlanlar mevcut tarih alanıyla Türkiye takvim gününe göre görünür, açık sayısına başlangıçta girer. Bozköy'ün iki kaydında iptal önceliği ve resmî iptal bağlantısı uygulandı.
- **Kanonik Direktif & Devir Protokolu (`AGENTS.md`, `.agents/skills/github-handoff/SKILL.md`):** `AGENTS.md` tek dogruluk kaynagi olarak guncellendi (SBB Kamu Ilan, `pdf-criteria.ts`, `official-link.ts`, `kpss_archive_summary.json`, `scripts/pdf-extract.ts`, `scripts/sync-remote.ts`, Edge/bundle kurallari, 44px dokunma hedefi, `npx tsc --noEmit` dogrulama kapisi ve Cross-Agent Entrypoints haritasi eklendi; 1-9. satir Next.js blogu korundu). `SKILL.md` icindeki `handoff-snapshot.sh` yolu duzeltildi ve desteklenen ajan listesi genisletildi.
- **Coklu-Ajan Yonlendirici Giris Dosyalari (`CLAUDE.md`, `GEMINI.md`, `.github/copilot-instructions.md`, `.cursor/rules/project.mdc`, `.windsurfrules`, `.clinerules`):** Claude Code, Gemini CLI / Antigravity, GitHub Copilot, Cursor (`alwaysApply: true`), Windsurf ve Cline / Roo Code icin kural tekrari yaratmayan kisa bootstrap dosyalari eklendi/hizalandi; tum ajanlar acilista dogrudan `AGENTS.md` + `HANDOFF.md` + `.agents/skills/github-handoff/SKILL.md` dosyalarina yonlendirilir.

## Decisions & Constraints (Do Not Re-litigate)
- **Tek Kaynak Ajan Mimarisi:** Kalici kurallar yalnizca `AGENTS.md`, canli durum yalnizca `HANDOFF.md` icinde tutulur; diger ajan dosyalari ince yonlendiricidir (drift yok).
- **Oncelik Sirasi:** Faz 7 + Faz 9 Sprint 1 + SBB/ISKUR PDF+OCR + Saha Cilasi tamam -> Faz 9 Sprint 2 veya Faz 10 -> **Faz 8 EN SON** (odeme/e-posta demoda kalir).
- **R2 & Istemci Tam Havuz Karari (YAGNI):** R2 incremental cache ve istemciye tum 160+ ilani indirme yerine debounced `/api/announcements` sunucu filtrelemesi tercih edildi.
- **WAF / Push-Ingest Mimarisi:** `kamuilan.sbb.gov.tr` ve `api.kariyerkapisi.gov.tr` Worker egress kisiti nedeniyle `.github/workflows/sync-official-sources.yml` (`scripts/sync-remote.ts`) `POST /api/cron/ingest` uzerinden basar; `checkpoints.activeCount` canli D1 acik sayisini yansitir.
- **Marka, Hijyen & Dizin:** YALNIZCA **Kamu Bildirim Sepeti**; 0 yasakli rakip adi, 0 em-dash (`\u2014`), `AGENTS.md` 1-9. satirlari koru; gercek repo `/home/znekm/Belgeler/kpssAtama`.

## Known Risks / Open Blockers
- 4 Aralık 15:37 TSİ kaynak tazeliği denetimi: Cloudflare beş dakikada bir çalıştı, son iki turda SBB HTTP 403 ve Kariyer Kapısı zaman aşımı görüldü. Üretim D1'de en yeni `last_seen_at` SBB için 27 Kasım 00:12, Kariyer Kapısı için 4 Aralık 15:25. Son GitHub Actions aktarımı 4 Aralık 12:20'de 77 kaydı güncelledi, 0 yeni satır ekledi ve kaynak hatası bildirdi. Yerel, yazmasız provada 130 SBB ve 34 Kariyer Kapısı kaydı çekildi. Kariyer Kapısı'nın 34 ilan kimliği üretimde vardı. SBB'den tekilleştirme sonrasında kalan 120 kimliğin 54'ü üretimde aynı kimlikle yoktu. [Batman Üniversitesi ilanının](https://batman.edu.tr/Birimler/personel/duyurular/ogretim-uyesi-ilan-metni/20034) sitede bulunmadığı ayrıca doğrulandı.
- Bozköy'ün 21–23 Aralık itfaiye eri alımı [27 Kasım Resmî Gazete duyurusuyla](https://www.resmigazete.gov.tr/ilanlar/eskiilanlar/2026/11/20261127-4-2.pdf) iptal edilmiş. İki canlı kayıt tespit edildi (`sbb-19e513b2ca14a4ca`, `iskur-b727b9192671a043`). Kodda doğrulanmış bu iki kimlik için iptal önceliği eklendi. Yeni iptalleri asıl ilanla otomatik eşleştirme açık.
- Canli D1 icinde daha once yazilmis bazi SBB `summary` satirlarinda cift parantez kalintisi bir sonraki `sync-official-sources.yml` / `sync:remote` calismasinda `parseSbbKamuIlanHtml` temizligiyle yenilenir.

## Next Atomic Steps
1. `scripts/sync-remote.ts`, `/api/cron/ingest` ve `source_checkpoints` üzerinden her kaynak için son başarılı çekim ve D1 yazım zamanlarını kalıcı olarak kaydet. Kaynak hatasını kısmi başarı olarak taşı. SBB için erişebilen bir çalıştırıcıdan düzenli aktarımı doğrula.
2. Resmî iptal duyurularını asıl ilanın kurum, tarih/sayı ve kadro bilgileriyle eşleştir. Aynı ilanın farklı kaynak kimliklerini koruyarak akışta tekilleştir.

## Copy-Paste Resume Prompt
> Read `AGENTS.md`, `HANDOFF.md`, `.agents/skills/github-handoff/SKILL.md`, `docs/PROGRESS.md`, and `docs/ROADMAP.md`. Run `git status --short && git log -n 5 --oneline` and `npm test && npm run lint` to confirm baseline, follow all Decisions & Constraints without re-litigating (priority: Phase 9/10 before Phase 8), and execute Next Atomic Step #1.
