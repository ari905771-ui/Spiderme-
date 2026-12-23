# Cara Build & Download APK Android 17 di GitHub

Proyek ini sudah dilengkapi workflow **GitHub Actions** otomatis menggunakan **Capacitor** untuk membuat file `.apk` yang siap di-install di HP Android (Android 7.0 hingga **Android 17 / API 37**).

## Langkah-langkah:
1. Klik tombol **GitHub** di chat AI Studio untuk push/sync proyek ini ke repository GitHub kamu.
2. Buka repository tersebut di GitHub → klik tab **Actions**.
3. Workflow **Build Android APK (Spiderme)** akan langsung berjalan otomatis (atau klik **Run workflow** jika ingin menjalankan manual).
4. Tunggu sekitar **3–5 menit** hingga muncul tanda centang hijau ✅.
5. Klik run yang sudah selesai → gulir ke bagian **Artifacts** → download **`Spiderme-Android-APK`**.
6. Ekstrak file `.zip` lalu install file `Spiderme-Android-*.apk` di HP Android kamu.

## Fitur APK:
- Target **Android SDK 36 / 35 Stabil** (kompatibel penuh mulai Android 7.0 hingga Android terbaru).
- Mode **Landscape Fullscreen** (`sensorLandscape`, immersive tanpa bar navigasi).
- Akselerasi **WebGL Hardware** untuk grafis 3D lancar.
- Mendukung audio game, dubbing suara, penyimpanan lokal offline, dan mode online.
