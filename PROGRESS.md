# İlerleme durumu

Son güncelleme: ilk geliştirme oturumu.

## Tamamlanan ve doğrulanan
- [x] Expo SDK 58 + React Native + TypeScript proje iskeleti, sürümler sabitlendi
- [x] `npx tsc --noEmit` hatasız
- [x] `npx expo export --platform android` ile JS paketi başarıyla derlendi (792 modül)
- [x] `npx expo prebuild --platform android` ile native yapılandırma ve eklentiler doğrulandı (izinler, minSdk 26, llama.rn eklentisi)
- [x] Donanım analizi, model önerisi, uyumluluk kontrolü (kod yazıldı)
- [x] Model yönetimi: indirme, duraklat/devam, boyut ve GGUF başlık doğrulaması, silme
- [x] Yerel LLM motoru (llama.rn): akışlı yanıt, durdurma, GPU→CPU ve küçük bağlam yedeği, `<think>` temizleme
- [x] SQLite hafıza: sohbetler, notlar, görevler, hatırlatıcılar, hafıza, ayarlar
- [x] Doğrulanmış araç çağrıları + hassas işlemlerde onay
- [x] Ses tanıma (whisper.rn + mikrofon akışı) ve seslendirme (Sherpa-ONNX) kodu
- [x] 7 ekranlı arayüz, animasyonlu çekirdek, ses dalgaları, dikey/yatay yerleşim

## HENÜZ TEST EDİLMEDİ (gerçek telefon gerekir)
Bu ortamda telefon, Android SDK ve EAS hesabı yok. Aşağıdakiler yazıldı ama çalıştırılıp denenmedi:
- [ ] EAS ile APK/IPA derlemesi (Expo hesabı gerekir; native derleme hatası çıkabilir)
- [ ] Model indirme ve gerçek bağlantılar. 2B ve 4B GGUF dosya adları 0.8B'deki düzene göre varsayıldı; uygulama indirmeden önce bağlantıyı doğrular, 404 olursa `src/services/catalog.ts` içindeki adres düzeltilmelidir
- [ ] Qwen 3.5 modelinin llama.rn 0.12.9 ile yüklenmesi ve Türkçe sohbet kalitesi
- [ ] Whisper Türkçe tanıma, mikrofon izinleri
- [ ] Türkçe Piper sesi: Sherpa kayıt defterinde `tr_TR` modelinin bulunması ve çalınması
- [ ] Bildirim, takvim, alarm (Android) gerçek cihaz testi
- [ ] Uçak modunda temel işlevler
- [ ] Bellek yetersizliğinde küçük modele geçiş davranışı

## Bilinen sınırlamalar
- iOS uygulamaların alarm kurmasına izin vermez; bunun yerine hatırlatıcı önerilir.
- Anlık boş RAM okunamaz; kullanılabilir bellek tahmini toplam RAM'den hesaplanır.
- Cihaz sıcaklığı okunamadığı için aşırı ısınmada otomatik yavaşlatma yok; pil tasarrufu modunda yanıt uzunluğu kısalır. Ayarlardan iş parçacığı sayısı düşürülebilir.
- Yeni uygulama ikonu ve açılış ekranı henüz özgün olarak tasarlanmadı.
- Yatay mod yalnızca Panel ekranında özel yerleşime sahip.
- Otomatik birim testleri henüz yok.

## Sıradaki adımlar
1. EAS ile Android preview APK derleyip gerçek telefonda test etmek
2. Hatalara göre model adreslerini ve sürümleri düzeltmek
3. Birim testleri (araç doğrulama, metin temizleme)
4. Uygulama ikonu, açılış ekranı
5. Sürekli dinleme (isteğe bağlı), model yüklemede hız iyileştirmeleri
