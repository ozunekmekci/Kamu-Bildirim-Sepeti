# Project Handoff: Kamu Bildirim Sepeti

- **Updated:** 2026-12-04 18:59 +03:00
- **Status:** WIP (canlı yayın tamamlandı, zamanlanmış turlar izleniyor)
- **Başlangıç:** Temiz `codex/kaynak-tazeligi` @ `36fa1be` (`origin/main` ile aynı). 424 test ve lint geçti. 4 Aralık 18:40 TSİ yerel yazmasız provada 131 SBB ve 34 Kariyer Kapısı kaydı çekildi. Canlı Worker SBB HTTP 403 döndürüyor, geçmiş GitHub Actions çalışmaları yaklaşık günlük sıklık gösteriyor.
- **Ara kontrol:** 425 test, lint, tip kontrolü, Next.js ve Worker derlemesi, Wrangler paket provası ve Chromium denetimi geçti. Yerel Worker ve D1 `0006` üzerinde tercih kaydı ile inceleme bekleyen ilanın aynı kimlikle uygun kadroya dönmesi doğrulandı. 390×844 tarayıcıda üç unvan ve Ege kaydedildi. Canlı yayın tamamlandı, otomatik çalışma aralıkları izleniyor.
- **Aktif değişiklik:** `0005_source_freshness.sql`, `/api/cron/ingest`, kaynak bağlayıcıları, D1 ve bellek adaptörleri ile `/analiz#kaynak-durumu`. Yerel D1 Worker testinde kısmi başarı ve sırası bozulmuş aktarım doğrulandı. 424 test, lint, tip kontrolü, Next.js ve Worker derlemesi, paket provası ve Chromium denetimi geçti.
- **İlk canlı tur:** 4 Aralık 15:55 TSİ, `partial`, 43 kayıt işlendi. İŞKUR 15:55:40 ve Resmî Gazete 15:55:36 başarılı çekim, ikisi de 15:55:44 D1 aktarımı gösterdi. SBB HTTP 403 ve Kariyer Kapısı zaman aşımı başarı zamanlarını ilerletmedi. Mobil Chromium ana akış ve kaynak panelini doğruladı.
- **Branch / Checkpoint:** `main` @ `4d47ac3` (yayındaki kod), yerel dal `codex/kaynak-tazeligi`
- **Live URL:** `https://kpssportal.ozunekmekci.workers.dev` (Version `e2d6ad27-52c1-4f07-b696-38df9337c05b`, Cron `*/5 * * * *`)
- **Database (D1):** `kamu_bildirim_sepeti` (`37ec183a-11be-4a6c-b0fd-caa2039677f7`, `EEUR`, `0001..0006`)
- **Verified Baseline Commands:**
  - `npx vitest run --no-file-parallelism`: 42/42 dosya, 421/421 test gecti (`43.76s`, `EXIT=0`)
  - `npm run lint`, `npx tsc --noEmit`, `npm run build` (53 rota), `npm run build:worker`: `EXIT=0`
  - Hijyen kontrolu (`AGENTS.md` 10+, `CLAUDE.md`, `GEMINI.md`, `.github/copilot-instructions.md`, `.cursor/rules/project.mdc`, `.windsurfrules`, `.clinerules`, `HANDOFF.md`, `.agents/skills/github-handoff/SKILL.md`): `0` em-dash (`\u2014`)
- **Bu değişiklik:** `npm test -- --no-file-parallelism` (42 dosya, 424 test), `npm run lint`, `npx tsc --noEmit`, `npm run build` (53 rota), `CIRCLE_NODE_TOTAL=1 npm run build:worker`, Wrangler paket provası, `node scripts/browser-audit.mjs` (14 rota, 20 yerleşim, 5 etkileşim) ve `git diff --check` geçti. Canlı API sağlığı, açık/yaklaşan/kapalı filtreleri ve 390×844 Chromium'da yaklaşan sekmesi ile Bozköy iptal detayı doğrulandı.

- **Öncelikli çalıştırıcı ilk canlı tur:** 18:59 TSİ, 157 tekil ilan, 56 ekleme ve 101 liste güncellemesi. Kariyer Kapısı 3,381 ms, SBB 3,433 ms çekimden aktarım sonuna. `kbs-priority-source.timer` etkin, ilk zamanlanmış tur 19:00:15 TSİ. Ana makine açık ve bağlı olmalı.

## Current Goal
Resmî ilanları aday adına takip et, kadro koşullarını KPSS profiliyle eşleştir ve uygun ilanları bildirimle ulaştır. Aktif geliştirme, SBB ve Kariyer Kapısı için öncelikli aktarım, doğrulanmış şartlarla aday eşleştirmesi ve tekrar denenebilir Web Push teslimi. [Faz 9 Sprint 2 planı](docs/ROADMAP.md#öncelik-sırası-sonraki-fazlar).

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
- Yerel örnek: şartları boş, `enrichmentStatus: pending` bir Türkiye geneli ilanı `evaluateAnnouncementMatch` içinde `eligible: true` ve `KPSS puan şartı aranmıyor` sonucu verdi. Worker bildirim adayları ayrıntıları kaydetmiş olsa bile ham `fetchResult.items` listesinden geliyor. Aday bildirimi öncesi kalıcı eşleşme ve tekrar değerlendirme gerektiren doğruluk açığı.

## Next Atomic Steps
1. SBB için resmî kaynağa erişebilen bir çalıştırıcıdan düzenli aktarımı doğrula. `/api/sync/status` çekim/aktarım zamanlarını ve örnek ilanları karşılaştırarak yayın gecikmesini ölç.
2. `src/modules/matching/engine.ts` içindeki okunmamış kriterleri inceleme durumuna al. Bildirim adaylarını D1'deki kadro detayları okunduktan sonra değerlendir ve bekleyen adayları yeniden işle. Mevcut tercihleri ve tekilleştirmeyi koru.
3. Resmî iptal duyurularını asıl ilanın kurum, tarih/sayı ve kadro bilgileriyle eşleştir. Aynı ilanın farklı kaynak kimliklerini koruyarak akışta tekilleştir.

## Copy-Paste Resume Prompt
> Read `AGENTS.md`, `HANDOFF.md`, `.agents/skills/github-handoff/SKILL.md`, `docs/PROGRESS.md`, and `docs/ROADMAP.md`. Run `git status --short && git log -n 5 --oneline` and `npm test && npm run lint` to confirm baseline, follow all Decisions & Constraints without re-litigating (priority: Phase 9/10 before Phase 8), and execute Next Atomic Step #1.
