# Kamu Bildirim Sepeti Android

Trusted Web Activity, uygulamanın web sürümünü tarayıcı altyapısıyla açar. Paket kimliği `com.ozunekmekci.kamubildirimsepeti`, test sürümünde `com.ozunekmekci.kamubildirimsepeti.test`. Android 7 veya üzeri gerekir. Hedef SDK 36.

JDK 17, Gradle 8.13 ve Android SDK 36 yüklüyken depo kökünde çalıştırın.

```sh
gradle -p android assembleDebug bundleRelease
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
```

Dağıtım paketi `android/app/build/outputs/bundle/release/app-release.aab` yolunda oluşur. Play yüklemesinden önce bu paketi yükleme anahtarıyla imzalayın. Play Console'daki uygulama imzalama sertifikasının SHA-256 parmak izini Worker'da `ANDROID_PLAY_CERT_SHA256` olarak ayarlayın. `/.well-known/assetlinks.json` uygulama kimliğini ve bu parmak izini yayınlar.

Play test kanalından kurulan uygulamada tam ekran açılışı, Web Push iznini, arka plandaki bildirimin doğru ilanı açmasını ve haricî resmî kaynak bağlantısını doğrulayın. Web gizlilik politikası [hesap silme adımlarını](https://kpssportal.ozunekmekci.workers.dev/gizlilik-politikasi#hesap-silme) içerir. Mağaza kaydı uygulamanın bağımsız olduğunu ve izlenen altı resmî kaynağın adresini belirtmelidir.

[Trusted Web Activity kılavuzu](https://developer.chrome.com/docs/android/trusted-web-activity/quick-start) · [Digital Asset Links](https://developer.android.com/training/app-links/configure-assetlinks)
