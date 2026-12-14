# GünDüzen v2.0

> **Yapmadıklarını gizleme, nedenini gör.**

**GünDüzen**, sıradan bir yapılacaklar (To-Do) listesi yerine **sıfır yazma sürtünmesi, esnek odak akışı ve dürüst sebep aynası** üzerine kurulmuş, tamamen çevrimdışı (offline-first) çalışan kişisel bir Android disiplin uygulamasıdır.

## İndir (Android APK)

En güncel `.apk` dosyasını doğrudan **Releases** sayfasından indirip Android telefonuna kurabilirsin:

- [Son Sürüm (Latest Release)](https://github.com/Ahmetzkn/gunduzen/releases/latest) üzerinden `GunDuzen-vX.X.X.apk` dosyasını indir.
- Play Store dışı kaynak uyarısı çıkarsa **"Yine de yükle"** seçeneğiyle devam edebilirsin.
- Tüm veriler yalnızca telefonunda (SQLite) kalır; hesap gerekmez, reklam yoktur.

## v2.0 Yenilikleri & Temel Özellikler

- **Zero-Typing (Sıfır Yazma) Görev Girişi:**
  - **Akıllı Türkçe Doğal Dil Ayrıştırıcı:** `"Yarın 14:00 Siber Vatan 50dk"` yazdığında tarih, saat, süre ve efor seviyesini otomatik parçalar.
  - **1-Tık Mikro-Şablon Hapları:** En sık yaptığın görevler yatay şeritte tek dokunuşla eklenir.
- **Sağa/Sola Kaydırma (Swipe) & 4 İkonlu Görsel Bahane Matrisi:**
  - Sağa kaydır → **`Yaptım`**, sola kaydır → klavye açmadan 4 büyük görsel kart (`🔋 Enerjim Bitti`, `⏳ Zaman Yetmedi`, `🌀 Odaklanamadım`, `⚡ Acil Durum`).
  - Yapmadığın görevin sebebini dürüstçe girdiğinde **+10 Öz-Farkındalık XP** kazanırsın.
- **Zen Odak Sayacı & Derin Odak Koruması:**
  - Göreve dokununca açılan tam siyah (`#000000`) Zen geri sayımı.
  - Süre dolunca **`[Bitirdim]`** veya **`[Akıştayım, +20 dk Uzat]`** → uzayan süre **Derin Odak Bonusu** olarak kaydedilir; günlük odak kotan dolduğunda kalan bir işi suçluluk duymadan yarına kaydırma teklifi sunar.
- **Enerji Etiketleri & Yorgun Mod Filtresi:**
  - Görevleri `⚡ Yüksek Efor` / `🌿 Düşük Efor` olarak ayır; yorgun akşamlarda tek dokunuşla sadece düşük eforlu görevleri filtrele.
- **Haftalık Ayna Hikaye Kartları (Wrapped Tarzı) & Zincir Dondurma:**
  - Kaydırılabilir haftalık özet kartları, %70+ gerçekçi seri, **haftada 1 Zincir Dondurma (Freeze)** hakkı ve **30 Günlük Isı Haritası (Heatmap)**.
- **Çift Tema & Veri Özgürlüğü:**
  - **Obsidian Focus** (OLED dostu antrasit) ve **Warm Paper** (sıcak defter gündüz teması) arasında anında geçiş.
  - Tek tuşla **JSON tam yedekleme/geri yükleme** ve Excel/Python analizi için **CSV dışa aktarım**.
- **OTA Güncelleme (`expo-updates`):** v2.0 APK'sı kurulduktan sonra gelecek ekran ve akış güncellemeleri yeni APK beklemeden havadan alınır.

## Teknoloji Yığını

- **React Native + Expo (SDK 58, TypeScript, Expo Router)**
- **Veritabanı:** `expo-sqlite` (100% offline-first, sürüm geçiş destekli)
- **Bildirimler, Haptics & OTA:** `expo-notifications`, `expo-haptics`, `expo-updates`
- **Derleme:** Expo EAS Build

## Yerel Geliştirme

```bash
npm install
npx expo start --tunnel
```

APK derlemek veya OTA güncelleme göndermek için:

```bash
npx eas-cli build -p android --profile preview
npx eas-cli update --branch preview --message "güncelleme notu"
```
