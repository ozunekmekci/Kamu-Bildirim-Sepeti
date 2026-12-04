# Kamu Bildirim Sepeti iOS

SwiftUI tabanlı ilk iPhone sürümü iOS 17 ve üzerini hedefler. İlan akışı, arama ve filtreler, ilana bağlı kadrolar, resmî kaynak, giriş ve kayıt, kayıtlı ilanlar, temel aday profili ve hesap silme mevcut HTTPS API'sini kullanır. Uzaktan iOS bildirimi için APNs imzalama ve sunucu entegrasyonu ayrı bir adımdır.

## Derleme

1. Mac'te Xcode ve XcodeGen ile `xcodegen generate --spec ios/project.yml` komutunu çalıştır.
2. `ios/KamuBildirimSepeti.xcodeproj` dosyasını aç. Apple hesabını Xcode'a ekle ve kişisel test için `Signing & Capabilities` altında `Personal Team` seç.
3. Kendi iPhone'unu hedef olarak seçip **Run** ile çalıştır.

GitHub Actions'taki **iOS kişisel test paketi** işi iPhone için imzasız arm64 `.ipa` üretir. Dosya kişisel Apple hesabıyla cihaza özgü imzalama gerektirir. TestFlight ve App Store dağıtımı Apple Developer Program üyeliği ile App Store Connect erişimi gerektirir.
