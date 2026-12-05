# JARVIS Mobile

Telefonun kendi işlemcisinde çalışan, internetsiz (çevrimdışı) kişisel yapay zekâ asistanı.
Android ve iOS için React Native + Expo ile yazılmıştır.

> Bu belge kodlama bilmeyen biri için yazıldı. Komutları olduğu gibi kopyalayıp yapıştırmanız yeterli.

## Ne yapar?

- Türkçe yazılı ve sesli sohbet (yanıtlar akarak gelir, istediğiniz an durdurabilirsiniz)
- Çevrimdışı ses tanıma (Whisper) ve çevrimdışı seslendirme (Piper / Sherpa-ONNX)
- Cihaza göre model önerisi (Qwen 3.5: 0.8B, 2B, 4B)
- Kalıcı hafıza (SQLite): konuşmalar, notlar, görevler, hatırlatıcılar, tercihler
- Telefonda işlem: not, görev, hatırlatıcı, takvim, alarm (Android), pil/depolama bilgisi, güvenli bağlantı açma
- Tüm veriler yalnızca cihazda kalır. İnternet **sadece model dosyalarını indirirken** kullanılır.

## Güvenlik

Yapay zekânın yazdığı hiçbir metin doğrudan çalıştırılmaz. Model yalnızca önceden tanımlı araçlardan birini isteyebilir;
istek doğrulanır, hassas işlemlerde (takvim, alarm, bağlantı açma) size onay sorulur. Geçersiz istekler reddedilir.

## Kurulum (adım adım)

Bu uygulama **Expo Go ile çalışmaz**; çünkü yerel yapay zekâ kütüphaneleri özel (native) derleme ister.
Derlemeyi Expo'nun bulut servisi (EAS) yapar, bilgisayarınızda Android Studio gerekmez.

### 1) Bir kez yapılacak hazırlıklar
1. https://nodejs.org adresinden **LTS** sürümünü kurun.
2. https://expo.dev adresinde ücretsiz bir hesap açın.
3. Bu projeyi bilgisayarınıza indirin ve klasörü terminalde (Windows: PowerShell, Mac: Terminal) açın.

### 2) Bağımlılıkları kurun
```
npm install
```

### 3) Expo hesabınıza giriş yapın ve projeyi bağlayın
```
npx eas-cli login
npx eas-cli init
```
`login` sizden e-posta ve şifrenizi **kendi terminalinizde** ister. Bu bilgileri hiçbir yere yapıştırmayın.

### 4) Android için APK üretin
```
npx eas-cli build --platform android --profile preview
```
Bitince terminalde bir indirme bağlantısı çıkar. Bağlantıyı telefonda açıp APK'yı kurun
(Android "bilinmeyen kaynaklardan kurulum" izni isteyebilir).

### 5) iOS için (isteğe bağlı)
iOS, ücretli **Apple Developer** hesabı gerektirir.
```
npx eas-cli device:create
npx eas-cli build --platform ios --profile preview
```
`device:create` komutu, iPhone'unuzu kaydetmeniz için bir bağlantı/QR verir. Sonra derleme kurulabilir hâle gelir.

## Telefonda ilk kullanım
1. Uygulamayı açın. **Modeller** ekranında cihazınıza önerilen modeli göreceksiniz.
2. Wi‑Fi'ye bağlıyken önerilen yapay zekâ modelini indirin (yüzlerce MB – birkaç GB olabilir).
3. Sesli kullanım için bir **Whisper** modeli (Small önerilir) ve **Türkçe ses modelini** indirin.
4. **Panel** ekranından *Konuş* düğmesine basın, konuşun, tekrar basarak bitirin.
5. İndirmeden sonra uçak moduna alsanız bile çalışır.

## Model kaynakları
| Amaç | Kaynak |
|---|---|
| Yapay zekâ (GGUF, Q4_K_M) | Hugging Face: `lmstudio-community/Qwen3.5-0.8B-GGUF`, `…-2B-GGUF`, `…-4B-GGUF` |
| Ses tanıma | Hugging Face: `ggerganov/whisper.cpp` (`ggml-base-q5_1.bin`, `ggml-small-q5_1.bin`) |
| Türkçe seslendirme | Sherpa-ONNX model kayıt defteri (Piper `tr_TR` sesi) |

Uygulama her indirmeden önce bağlantıyı sunucuda doğrular, dosya boyutunu kontrol eder ve GGUF dosyasının başlığına bakar.
Model ve ses dosyalarının kendi kullanım şartları vardır; dağıtmadan önce ilgili model sayfasını okuyun.

## Sabitlenen sürümler
Expo SDK 58.1.1 • React Native 0.88.1 • React 19.3.0 • llama.rn 0.12.9 • whisper.rn 0.7.4 • react-native-sherpa-onnx 0.4.4 • expo-sqlite 58.
`llama.rn` için son kararlı sürüm seçildi (0.13 henüz aday sürüm).

## Proje yapısı
```
App.tsx                 Uygulama kabuğu ve sekmeler
src/state/jarvis.tsx    Ana kontrol katmanı (durumlar, sohbet akışı, indirme)
src/services/           hardware, catalog, downloads, llm, stt, tts, db, tools, prompt
src/screens/            Panel, Sohbet, Modeller, Sistem, Notlar, Hafıza, Ayarlar
src/components/         Animasyonlu çekirdek, ses dalgaları, ortak bileşenler
```

## Kontrol komutları
```
npm run typecheck       TypeScript denetimi
```

Ayrıntılı durum için **PROGRESS.md** dosyasına bakın.
