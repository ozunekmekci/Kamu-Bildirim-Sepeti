# Project Handoff: Kamu Bildirim Sepeti

- **Updated:** 2026-12-05 00:39 +03:00
- **Status:** WIP (kullanıcının ilk cihazı için yerel iOS uygulaması)
- **Branch / Checkpoint:** `codex/kaynak-tazeligi`, oturum tabanı ve `origin/main` `38d9264`, üretim Worker sürümü bu devirde doğrulandı.
- **Live URL:** [Kamu Bildirim Sepeti](https://kpssportal.ozunekmekci.workers.dev), Worker sürümü `f1601b59-b35f-49b8-ba33-ab088d1abc6c`, Cron `*/5 * * * *`.
- **Database (D1):** `kamu_bildirim_sepeti` (`37ec183a-11be-4a6c-b0fd-caa2039677f7`, `0001..0006`).
- **Verified Commands:** `npm test -- --no-file-parallelism` (42 dosya, 426 test), `npm run lint`, `npx tsc --noEmit`, `npm run build`, `CIRCLE_NODE_TOTAL=1 npm run build:worker`, Wrangler paket provası (gzip 2.208,11 KiB), `node scripts/browser-audit.mjs`, `git diff --check`. Canlı 390×844 Chromium kurulum denetimi geçti.
- **Uçtan uca:** Yerel Worker ve D1'de aday tercihlerini kaydetme, inceleme bekleyen ilanın bildirime alınmaması, aynı ilan kimliğinde kadro kaydı ve Ege eşleşmesi doğrulandı. Mobil Chromium 390×844'te üç unvan ve Ege kaydedildi. İki tarayıcılı teslim provasında bir hedef tekrar ileti almadı, başarısız hedef sonraki turda iletildi. D1 bağdaştırıcısının teslim SQL'i SQLite üzerinde eşzamanlı 12 istem, yeniden deneme ve hesap silme ile ayrıca doğrulandı.

## Current Goal

İlk cihaz iPhone. SwiftUI ile yerel uygulamayı derle ve bir deneme IPA paketi üret. Kullanıcının Apple Developer Program üyeliği ve Mac erişimi yok. Android hazırlığı yerelde ayrı tutuldu. Başlangıçta 426 test ve lint geçti. [Mobil yayın planı](docs/ROADMAP.md#mobil-yayın).

Resmî ilanları zamanında al, adayın kadro ve yer tercihlerini ispatlanabilen şartlarla değerlendir ve gerekçeli Web Push bildirimi ilet. [Adayın takip akışı ve sonraki doğrulamalar](docs/ROADMAP.md#adayın-takip-akışı).

Android ve iPhone'da kurulum ve bildirim teslimiyle mağaza hazırlığını doğrula. [Mobil yayın planı](docs/ROADMAP.md#mobil-yayın).

## Completed Since Last Handoff

- Üretim Webpack ile derleniyor. Durum API’leri ilan ve alt kadro içeriği yerine gerekli alanları okuyor. Üretim ana sayfası, sağlık, aktarım durumu ve ilan detayı HTTP 200 döndü. D1’de 251 ilan ve 164 açık ilan görüldü. 00:00 ve 00:05 TSİ zamanlanmış turlarında, ayrıca son Worker yayını sonrası 00:06 elle başlatılan turda 139 öncelikli liste kaydı işlendi. `wrangler tail` son sürümde aktarım POST, ana sayfa ve durum API’leri için başarılı çağrıları kaydetti.

- Mobil kurulum hazırlığının web değişiklikleri doğrulandı. Statik Android/PWA ve iPhone simgeleri, `/icon` yönlendirmesi ve `/gizlilik-politikasi#hesap-silme` eklendi. Next.js ve paketlenmiş yerel Worker'da Chromium manifesti hatasız okudu ve beş PNG boyutunu doğruladı. Yerel D1 ile `/`, `/api/health` ve `/api/sync/status` HTTP 200 döndü. Canlı web kurulumu doğrulandı. Mağaza gönderimi açık.
- `scripts/sync-remote.ts --priority-only` ve `scripts/systemd/kbs-priority-source.{service,timer}`: SBB ve Kariyer Kapısı için beş dakikalık öncelikli aktarım. İlan listesi PDF/OCR öncesi yazılıyor. Bu makinede servis etkin. Dağıtım kopyası `~/.local/share/kamu-bildirim-sepeti/collector` (`06c52cb`).
- `0006_candidate_watch.sql`: Profilden çoklu unvan, görev ili, bölge ve isteğe bağlı kurum. Alt kadro şartı ve ana kayıt atomik yazılır. Belirsiz şartlı kadro uygunluk bildirimi üretmez. Unvan ve görev konumu aynı kadroda aranır.
- `src/modules/tracking/announcement-alerts.ts`: D1'deki ilanlar her tur yeniden değerlendirilir. Tarayıcı hedefi başına kalıcı teslim kaydı ve geçici hataya beş dakika sonra tekrar. Bildirimde başvuru tarihi, eşleşme gerekçesi ve resmî kaynak bağlantısı.
- **Canlı gözlem:** 18:59 ilk canlı turda 157 tekil ilan işlendi ve 56 kayıt eklendi. 19:00:15 ve 19:05:15 TSİ zamanlanmış turlar iki kaynakta da başarılı oldu. 19:05'te tam çekim aralığı her iki kaynak için 299,7 sn. Son çekimden D1 aktarım sonuna Kariyer Kapısı 1,471 sn, SBB 1,515 sn. Önceden eksik [Batman Üniversitesi ilanı](https://kpssportal.ozunekmekci.workers.dev/ilan/sbb-8775de1ea7c6e92d) 18:59'da aktarıldı. Worker 19:05 turu da başarılı oldu. [Kaynak durumu](https://kpssportal.ozunekmekci.workers.dev/analiz#kaynak-durumu).

## Decisions & Constraints (Do Not Re-litigate)

- Önce Faz 9 Sprint 2, sonra Faz 10, ardından Faz 8. Ödeme ve e-posta demo. Web Push mevcut Premium tercih ve aboneliklerini kullanır.
- Cloudflare Cron ve GitHub Actions mevcut yedek yollar. SBB Worker çıkışı 403 verebildiği için öncelikli çalıştırıcının kaynak erişimine dayanır. Worker, sağlıklı öncelikli aktarım 12 dakikadan yeniyse SBB ve Kariyer Kapısı çekimini yinemez.
- Marka ve bağlayıcı resmî metin kuralları `AGENTS.md` içindedir. SBB ayrıntı bağlantıları için mevcut portal geri dönüşü sürer. Gizli değerler Git'e girmez.

## Known Risks / Open Blockers

- 4 Aralık 23:45 ve 23:50 TSİ 500/503 olayı son sürümde yeniden görülmedi. 5 Aralık 00:05 Worker turunda İŞKUR 4 sn zaman aşımı kaydetti. Öncelikli SBB ve Kariyer Kapısı turları başarılıydı.
- Öncelikli çalıştırıcı geliştirici makinesinde. Makine kapalı, uykuda veya çevrimdışı olduğunda beş dakikalık süreklilik garanti edilemez. GitHub Actions geçmişi bu aralığı karşılamıyor.
- Kaynak yayın saati doğrulanamadı. SBB listeleme günü ve ilk aktarım saati ayrı ölçülüyor. Kariyer Kapısı başvuru tarihleri yayın saati olarak kullanılmıyor.
- Çok kadrolu PDF tabloları, otomatik değerlendirilemeyen özel şartlar ve kaynaklar arası kesin iptal/düzeltme bağlantıları açık. Bozköy doğrulanmış iptal istisnası korunuyor.
- Canlı kullanıcı cihazında bildirim teslimi gözlemlenmedi. Gönderici, eşzamanlı deneme, kısmi hata ve tekrar davranışı yerelde doğrulandı.

## Next Atomic Steps

1. Gerçek Android ve iPhone’da kurulum, arka plan bildirimi ve bildirimin doğru ilanı açmasını doğrula. [Mobil yayın planı](docs/ROADMAP.md#mobil-yayın).
2. Kaynak erişimi olan sürekli açık bir Linux çalıştırıcıda `scripts/systemd/` şablonlarını devreye al. Tam çekim aralıklarını ve İŞKUR zaman aşımı tekrarını `/api/sync/status` üzerinden izle.
3. Birden çok kadrolu PDF şartlarını satır bazında kanıtla. Resmî iptal ve düzeltmeleri güvenilir ilan kimlikleriyle ilişkilendir.

## Copy-Paste Resume Prompt

> AGENTS.md, HANDOFF.md ve bağlı yol haritasını oku. Git durumu ile kaynak durumunu doğrula ve ilk açık adımı uygula.
