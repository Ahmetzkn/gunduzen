# GünDüzen

> **Yapmadıklarını gizleme, nedenini gör.**

**GünDüzen**, sıradan bir yapılacaklar (To-Do) listesi yerine **hesap verebilirlik ve farkındalık** odaklı, tamamen çevrimdışı (offline-first) çalışan kişisel bir Android disiplin uygulamasıdır.

## İndir (Android APK)

En güncel `.apk` dosyasını doğrudan **Releases** sayfasından indirip Android telefonuna kurabilirsin:

- Sağdaki **Releases** bölümüne (veya `/releases/latest` adresine) gir ve en güncel sürümdeki `GunDuzen-vX.X.X.apk` dosyasını indir.
- Kurulum sırasında Android Play Store dışı kaynak uyarısı verirse **"Yine de yükle"** seçeneğiyle devam edebilirsin.
- Tüm verilerin yalnızca kendi telefonunda (SQLite) saklanır; hesap gerekmez, reklam yoktur.

## Temel Özellikler

- **Tek Dokunuşta Sebep Kaydı (10 Saniye Kuralı):** `Yapmadım` dediğinde açılan alt pencerede hazır sebep çiplerine tek dokunuşla nedenini kaydet, istersen kısa not ekle veya yeni sebep çipi oluştur.
- **Ya Hep Ya Hiç Tuzağını Kıran Sistem:** `Yaptım`, `Kısmen Yaptım (%50)`, `Yapmadım` ve `Yarına Aktar (→)` seçenekleri. Aynı görevi 3. kez ertelersen uygulama seni durdurup sebebini sorgular.
- **Gün Sonu Muhasebesi (Günü Mühürle):** Her akşam günün özetini, ruh halini ve tek cümlelik notunu kaydedip günü mühürle.
- **Gün-Bazlı Akıllı Rutin Şablonları:** Kendi gün tiplerini oluştur, haftanın günlerine ata ve Bugün ekranından tek dokunuşla aktar.
- **Karne & Ayna Analizi:**
  - %70+ hedefe dayalı **Gerçekçi Seri (Streak)** takibi
  - **30 Günlük Etkileşimli Isı Haritası (Heatmap)**
  - En sık tekrar eden bahane/sebep dağılımı ve en çok aksayan zaman dilimleri
  - Sık ertelenen görevlerin tespiti
- **Bağlam Bazlı Hatırlatıcılar:** Sabah başlangıç, akşam geçiş saati ve gün kapanışı için özelleştirilebilir yerel bildirimler.
- **JSON Yedekleme & Geri Yükleme:** Offline verilerini tek tuşla JSON olarak dışa aktar ve geri yükle.

## Teknoloji Yığını

- **React Native + Expo (SDK 58, TypeScript, Expo Router)**
- **Veritabanı:** `expo-sqlite` (100% offline-first)
- **Bildirimler & Etkileşim:** `expo-notifications`, `expo-haptics`
- **Derleme:** Expo EAS Build

## Yerel Geliştirme

```bash
npm install
npx expo start
```

APK derlemek için:

```bash
npx eas-cli build -p android --profile preview
```
