# Kamu Bildirim Sepeti güvenilirlik incelemesi ve çözüm planı

İncelenen uygulama revizyonu `3b67375`, başlangıç devir kaydı `831128c`. Canlı gözlem 6 Aralık 2026, yaklaşık 22.54–22.57 TSİ. İnceleme, resmî kaynak → aktarım → kadro doğrulama → aday takibi → telefon zincirini kapsar. Canlı kontroller salt okunurdu. Yerel provalar sentetik ilanlar ve sahte kaynak yanıtları kullandı.

## Bulgular

### G1 · P0 · Üretim veritabanı kaybedildiğinde geçici belleğe yazılabilir

D1 bağlamı alınamazsa veya ilk şema sorgusu hata verirse `getDb()` bellek adaptörü döndürüyor. Yerel başlangıç için yazılan davranış, dağıtılmış Worker ile sınırlandırılmamış. Hesap, profil ve aktarım tamamlama gibi yazılar aynı adaptörü kullanıyor. Geçici belleğe kabul edilen işlemler kalıcı olmaz. Sağlık uç noktası bellek modunda da HTTP 200 ve `ok` döndürüyor. Canlı kontrolde D1 çalışıyordu. Mevcut test eksik şema durumunda belleğe düşüşü doğruluyor. Üretim koşulundaki hata davranışı açık. [Adaptör seçimi](../src/modules/db/index.ts#L27) · [Sağlık uç noktası](../src/app/api/health/route.ts#L25) · [Mevcut test](../tests/phase5-db-fallback.test.ts)

### G2 · P1 · Kaynak erişimi, tam çekim ve başarılı tur birbirine karışıyor

- Canlıda genel tur `success` iken İlan.gov.tr yaklaşık 17 saattir güncellenmemişti. Son hata HTTP 429, tekrar beklemesi 60 dakika. Genel tur yalnızca o turda biriken hatalardan hesaplanıyor. Beklemedeki kaynağın kesintisi kaynak durumunda görülebiliyor. 429'un kaynak tarafındaki nedeni bilinmiyor. [Canlı durum](https://kpssportal.ozunekmekci.workers.dev/api/sync/status) · [Bekleme](../src/modules/announcements/supplemental-sources.ts#L169) · [Tur sonucu](../src/app/api/cron/sync/route.ts#L105)
- Kariyer Kapısı JSON API hata verince HTTP 200 dönen boş RSS bile başarılı çekim zamanını ilerletiyor. Yerel provada 20 dakika önceki tam çekimin üzerindeki saat ilerledi, çalıştırıcı adı eski tam çekimden kaldı. D1 yazımı da saatleri ve çalıştırıcıyı farklı koşullarla güncelliyor. Sağlık hesabı güncel hata metnini ayrıca değerlendiriyor. Tek zaman alanı, son tam çekimin ve gerçek kapsamın kanıtı olarak kullanılamıyor. [RSS yolu](../src/modules/announcements/connectors.ts#L430) · [Saatlerin yazımı](../src/modules/announcements/filters.ts#L365) · [D1](../src/modules/db/d1-adapter.ts#L1512)
- Yerel prob Kariyer Kapısı 33, SBB 115, İŞKUR 35 ve Yerel Yönetimler 12 satır ayrıştırdı. Canlı öncelikli aktarım ilk iki kaynağın çekimini aynı çalıştırıcıya bağlı gösterdi. Handoff'taki GitHub çalıştırmasında SBB 403 ve Kariyer Kapısı RSS'e dönüş kayıtlı. GitHub ayrıca zamanlanmış işleri geciktirebileceğini belirtiyor. Yerel probdaki satır sayıları kapsama yüzdesi vermez. Resmî Gazete'nin sıfır satırı da tek başına hata kanıtı sayılmaz. [Çalıştırma kaydı](https://github.com/ozunekmekci/Kamu-Bildirim-Sepeti/actions/runs/47547798968) · [GitHub zamanlama davranışı](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule)

### G3 · P1 · Tek ilan, diğer ilanların kadro doğrulamasını durdurabiliyor

Worker, bekleyen Kariyer Kapısı ilanlarını en yeniden başa sıralıyor ve ilk detay başarısızsa turu kesiyor. Tekrarlı provada ilk ilanın detay ucu 503 döndü. İki turda da sadece ilk ilan istendi. İkinci ilan ilk kayıt çıkarıldığında aynı kodla zenginleşti. Dış çalıştırıcı ilk başarısız kayıtta bütün listeyi kesmiyor, ancak detay hatasını yutuyor ve adayları o turun kaynak listesinden seçiyor. Ayrıca ana seçim yeni yaklaşan ilanı dışarıda bırakırken bildirim adaylığı yaklaşan ilanı kabul ediyor. Sonuç olarak liste güncel görünse bile kadro ve uyarı gecikebilir. Üretimde birikmiş kayıtların sayısı bu incelemede ölçülmedi. [Worker seçimi](../src/modules/announcements/service.ts#L230) · [Dış çalıştırıcı](../scripts/sync-remote.ts#L209) · [Aday seçimi](../scripts/sync-remote.ts#L465) · [Uyarı koşulu](../src/modules/tracking/announcement-alerts.ts#L11)

### G4 · P1 · Türkiye'de gün değişirken ilan durumları ayrışıyor

İki adaptörde kapanış işlemi UTC tarihini kullanıyor. Uyarı uygunluğu İstanbul gününü kullanıyor. İlan durumu, önceden açık kayıtta geçmiş son tarihi yeniden değerlendirmiyor. Yerel provada 7 Aralık 00.15 TSİ'de 6 Aralık son tarihli kayıt ekranda açık hesaplandı ve uyarı adayı olamadı. Resmî saat verisi bulunan ilanlarda saat duyarlılığı ayrıca tasarlanmalı. [İlan durumu](../src/modules/announcements/application-status.ts#L22) · [D1 kapanışı](../src/modules/db/d1-adapter.ts#L1554) · [Uyarı uygunluğu](../src/modules/tracking/announcement-alerts.ts#L11)

### G5 · P1 · Bildirim durumunu telefon teslimine kadar izleyemiyoruz

Canlı sağlık bilgisi Web Push yapılandırmasını, e-posta kanalında `noop` değerini gösterdi. Yeni ilan ve kayıtlı ilan değişikliği Web Push kullanıyor. Son tarih hatırlatıcısı e-posta yolunda ve `noop` durumunda da gönderim kaydı ve sayacı artırabiliyor. Her iki aktarım ucu da bildirim taraması başlatabiliyor. Yeni ilan yolu kullanıcı ve cihazlar üzerinde seri dolaşıyor. D1 teslim anahtarı eşzamanlı normal denemelerde tekrarları azaltıyor. Sağlayıcı kabulünden hemen sonra D1 yazımı kesilirse tekrar gönderim ihtimali sürüyor. Sabit bildirim etiketi ve Topic bu ihtimalin etkisini azaltabilir. Fiziksel cihazdan teslim kanıtı ve gerçek yük altında gecikme ölçümü açık. [Hatırlatıcı](../src/modules/tracking/service.ts#L173) · [Push gönderimi](../src/modules/push/service.ts#L349) · [Teslim kaydı](../src/modules/tracking/announcement-alerts.ts#L76) · [Service Worker](../public/sw.js#L40) · [Canlı sağlık](https://kpssportal.ozunekmekci.workers.dev/api/health)

### G6 · P1 · Resmî düzeltme bağlantıları ve kadro kanıtının kapsaması ölçülmüyor

Düzeltme ve iptal ilişkilendirmesi metindeki HTTPS bağlantısına, normalize kurum adına ve tek eşleşmeye bağlı. Resmî duyuru sadece eski ilan numarasını veya tarihini veriyorsa bu yol otomatik ilişki kuramaz. Mevcut dar kural yanlış iptallerin önüne geçiyor. PDF işleme, ilan ayrıntıları doğru ayrıştırıldığında aday eşleşmesine veri sağlıyor, ancak çok kadrolu örneklerde doğrulanmış saha seti yok. Üretimde yanlış eşleşme veya kaçırılan iptal oranı bilinmiyor. [İlişkilendirme](../src/modules/announcements/followup.ts#L15) · [PDF değerlendirmesi](../src/modules/announcements/pdf-criteria.ts#L362) · [Kadro eşleştirmesi](../src/modules/matching/engine.ts#L588)

### G7 · P2 · Kaynak sayıları ve mobil yayın durumu farklı anlamlar taşıyor

Canlı kaynak durumu SBB için birincil kaynaklı 76 açık kayıt saydı. SBB filtresi doğrulanmış çapraz kaynak bağlarını da içerdiği için 86 açık sonuç verdi. Dönen örnekte Kariyer Kapısı birincil kaynaklı ilanlar vardı. Bu iki sayı ayrı tanımlarla yararlı. Panelin sayılara açık ad vermesi gerekiyor. Mobilde fiziksel iPhone'a erişilemedi. Android'in alan adı eşleşme ucu 404 döndü ve devir kaydında Play imzası bekliyor. Bunlar ayrı yayın kabul maddeleri. [Kaynak sayacı](../src/app/api/sync/status/route.ts#L20) · [Canlı filtre örneği](https://kpssportal.ozunekmekci.workers.dev/api/announcements?source=sbb&status=acik) · [Mobil devir](../HANDOFF.md)

## Ortak nedenler

- **Başarı sınırları karışıyor.** HTTP yanıtı, ayrıştırılmış liste, D1 kaydı, doğrulanmış kadro ve telefon teslimi farklı adımlar. Her adımın çıktısı ve başarısızlık nedeni ayrı tutulduğunda yanlış yeşil durumlar yakalanabilir.
- **Yeniden deneme sırası işe göre tutulmuyor.** Kaynak kontrolü, ilan ayrıntısı ve uyarı için gereken zaman ve hata bilgileri farklı. Önce mevcut kontrol kayıtları ve teslim tabloları üzerinden iş sınırlarını belirlemek yeterli.
- **Zaman ve doğrulama kuralları birden çok yolda yaşıyor.** Worker, dış çalıştırıcı, D1, bellek ve istemci için aynı girdilerle sözleşme testleri gerekiyor.

## Uygulama sırası ve kabul ölçütleri

| Sıra | Değişiklik | Tamamlanma ölçütü |
| --- | --- | --- |
| 1 | **G1 · Kalıcı yazı sınırı.** Worker'da D1 gerekli olsun. Bellek geliştirme, test ve derleme için açıkça seçilsin. Sağlık yanıtı gerekli D1 yokken bozulmayı göstersin. | Eksik bağlama ve şema hatasında Worker sağlık ucu 503, hesap/profil ve cron yazıları 5xx döndürür. Geçici yazı oluşmaz. Geçerli D1'de normal akışlar, yerel derlemede bellek senaryosu geçer. |
| 2 | **G2 + G7 · Kaynak durum sözleşmesi.** Tam çekim, RSS ve 429 beklemesini açıkça göster. Tam çekim, onu yapan çalıştırıcı ve D1 yazımını aynı olayla güncelle. Tarama sayısı ile açık ilan sayısına ayrı ad ver. Mevcut eşiğe göre kalıcı kesintide uyarı, toparlanmada kapanış üret. | D1 ve bellek provasında tam çekim → boş RSS → 429 → tam çekim dizisi çalışır. Sırası ters gelen eski paket daha yeni başarıyı ezmez. Bekleme sırasındaki genel başarılı tur, gecikmiş kaynağı yeşile taşımaz. |
| 3 | **G3 + G6 · Kadro ve düzeltme kuyruğu.** İlan başına deneme zamanını ve hata tipini izle. Sınırlı bütçede çalışan kayıtların ilerlemesini sürdür. Yaklaşan kayıtları değerlendirmeye al. Altı kaynaktan açık ilanlar, çok kadrolu PDF, iptal ve düzeltme için elle doğrulanmış küçük örnek seti çıkar. | İlk detay kalıcı 503 verince sonraki sağlıklı ilan aynı veya bir sonraki turda tamamlanır. Kaynak listeden düşse bile bekleyen iş yeniden denenir. Eksik kanıt kesin eşleşme üretmez. Yalnızca adı/tarihi benzer iki aday varsa iptal bağlanmaz. |
| 4 | **G4 · Ortak başvuru günü.** Sunucudaki açık/kapalı, hatırlatıcı ve uyarı hesabına aynı İstanbul tarihini ver. Resmî saat biliniyorsa ayrı koru. | 23.59, 00.00 ve 00.15 TSİ, son gün, başlangıç günü, uzatma ve iptal vakalarında akış, detay, kayıtlı ilan, cron ve uyarı aynı sonucu verir. Eski tarih alanlarıyla kayıtlar okunur. |
| 5 | **G5 · Bildirim kabulü.** Kaynak turu ile gönderim başarısını ayrı ölç. Sağlayıcı kabulü, yeniden deneme ve cihaz açılışını tek test olayıyla izle. E-posta demoda kalırken demo çalışması gerçek gönderim sayacına yazmasın ve ilerideki teslimi tüketmesin. | Bir eşleşme, bir son tarih değişikliği, bir geçici gönderim hatası ve bir iptal senaryosu. D1 çakışma provası ve iPhone/Android'de arka plan → tek görünür uyarı → doğru ilan. Başvuruldu durumunun son tarih hatırlatmasını elediği bir kanal provası. Native iOS takvim düzenleme ayrı cihaz kontrolü. |
| 6 | **G2 · Bağımsız işletim.** Mevcut çalıştırıcıyı resmî erişim koşullarına uyan sürekli açık ortamda salt okunur gölge ölçümle karşılaştır. Kapsama ve gecikme sonucu yeterliyse üretim sahipliğini taşı. | Önerilen pilot yedi gün. Kaynak bazında başarı ve iki tam çekim arası, resmî örneğe göre bulunan/eksik kayıt, kadro ve iptal farkı, aktarım gecikmesi raporlanır. Yayın saati yoksa dakika gecikmesi çıkarılmaz. Geliştirici bilgisayarı kapalıyken bağımsız tam çekim ve D1 aktarımı gözlenir. |

İlk uygulama adımı G1. Aynı sırada G2 için saha ölçümü başlatılabilir. G3 ve G4, yayın öncesi küçük bağımsız düzeltmeler olarak ilerleyebilir. Android Play imzası ve fiziksel iPhone doğrulaması kendi erişim ve yayın koşullarıyla paralel yürür.

### Uygulama sınırı

Var olan D1 kontrol kayıtlarını, ilan olaylarını, teslim tablosunu ve sistem zamanlayıcısını kullanmak ilk tercih. Yeni kuyruk altyapısı kararı, sınırlı yeniden denemenin gecikme veya Worker bütçesi açısından yetersiz kaldığı ölçülürse açılır. Canlı ödeme ve e-posta Faz 8'e kadar demo kalır. Her değişiklik için önce tek bir regresyon provası, sonra proje doğrulamaları ve ilgili saha kabulü yürütülür.

### Doğrulama kaydı

- `npx vitest run --no-file-parallelism` 44 dosyada 439 test geçti. `npm run lint`, `npx tsc --noEmit`, `npm run build` ve `CIRCLE_NODE_TOTAL=1 npm run build:worker` geçti.
- `npm run probe:sources -- --json` altı kaynağı kontrol etti. İlan.gov.tr yerel probu Worker tarayıcı bağlamı istedi. Yerel erişim ve canlı Worker erişimi ayrı gözlemler.
- Yerel mini provalar RSS/tam çekim saati, ilk detay 503 ve İstanbul gece yarısı ayrışmasını yeniden üretti. RSS saatinin ilerlemesi ve eski çalıştırıcının kalması, 0001–0008 migrasyonlarıyla gerçek D1 UPSERT sorgusunun çalıştırıldığı yerel SQLite provasında da doğrulandı. Canlıda 429 sırasında yeşil genel tur ve farklı SBB sayaçları gözlendi.
- Saha çalışmasıyla ölçülecekler kaynak kapsaması, bekleyen kadro sayısı, cihaz teslimi ve Android Play dağıtımı.

## Uygulama kaydı ve saha başlangıcı

- D1 kaybı Worker'da isteği kesiyor. Sağlık ucu HTTP 503 veriyor. Yerel geliştirme ve derleme bellek seçeneğini kullanabiliyor.
- Tam çekim zamanları RSS veya 429 ile ilerlemiyor. Genel kapsama durumu, kaynak modu ve 429 yeniden deneme saati API'de ayrı alanlar. Kaynak uyarısı ile toparlanma Worker loglarında izlenebiliyor. Tam çekim, bağlayıcının planlanan tarama kapsamını ifade eder.
- D1 `0009_detail_retry.sql` ile başarısız ilan ayrıntısı denemeleri 15 dakika bekliyor. Dış çalıştırıcı, ilan kaynak listesinden ayrılsa da D1'de bekleyen işi alıyor. Yaklaşan ilanlar sıraya dahil. Türkiye gün sınırı ve demo e-posta sayaç düzeltmesi devrede.
- Bir canlı SBB çapraz bağlantısında 435 dönüşümlü URL gözlendi. Aynı ilanın dönüşümlü SBB bağlantısı tek kayda indirildi. Kararlı diğer kaynak referansları tutuluyor.
- İlk saha örneklerinde Kariyer Kapısı (Doğu Karadeniz Kalkınma Ajansı), İŞKUR (Gelir İdaresi Başkanlığı avukat alımı) ve Yerel Yönetimler (Safranbolu Belediyesi) resmî liste bağlantıları üretimdeki karşılıklarıyla eşleşti. Ankara Yıldırım Beyazıt Üniversitesi ilanı, SBB bağlantısıyla birleşmiş Kariyer Kapısı kaydında bulundu. Safranbolu başvuru son tarihi doğrulanamadı. Resmî Gazete probunda alım kaydı çıkmadı. İlan.gov.tr canlı Worker kontrolünde 429 görüldü. Bu ilk gözlem kaynak başına kapsama veya kadro doğruluk yüzdesi vermez.
- Bağımsız [GitHub çalıştırması](https://github.com/ozunekmekci/Kamu-Bildirim-Sepeti/actions/runs/47653545140) 6 Aralıkta SBB HTTP 403 ve Kariyer Kapısı RSS yedeği gösterdi. Pilotun bağımsız tam çekim kabulü açık. Cihaz teslimi, yerel takvim düzenleme ve Play imzalı Android dağıtımı fiziksel kabul bekliyor.

- İŞKUR'daki Karayolları Genel Müdürlüğü PDF'sinde lisans P3, ön lisans P93, en az 70 puan ve 17 Aralık 23.59 kapanışı doğrulandı. Uygulama 70 puan ve 17 Aralık gününü saklıyor. Kapanış saati ayrı bir alan olarak tutulmuyor ve kadro ayrıntısı inceleme bekliyor. [Resmî PDF](https://www.iskur.gov.tr/medya/lkepsqps/karayollar%C4%B1-genel-mueduerlue%C4%9Fue-soezle%C5%9Fmeli-personel-al%C4%B1m-ilan%C4%B1-17122026.pdf)
- Üretim Worker `42243a8b-de3a-4adf-8c98-8bc913984d25` ve D1 0009 canlıda. Uygulama revizyonu `0ac6a8b`. Yerel D1 bağlantısı olmadan sağlık 503, profil ve cron yazıları 5xx döndü. Canlı sağlık 200 ve D1 doğrulandı. Güncellenen öncelikli çalıştırıcı SBB ve Kariyer Kapısı için 138 kaydı güncelledi. Chrome tarayıcı denetimi geçti.
