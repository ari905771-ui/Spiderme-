# Login Google Firebase untuk Spiderme

Spiderme menyediakan dua cara masuk:
- **Tamu**: langsung bermain; progres tersimpan lokal di perangkat.
- **Google**: masuk melalui Firebase Authentication agar progres dapat disinkronkan ke cloud.

## Pengaturan Firebase yang wajib dilakukan pemilik proyek

1. Buka Firebase Console → Authentication → Sign-in method.
2. Aktifkan **Google** dan pilih email dukungan proyek.
3. Buka Authentication → Settings → Authorized domains.
4. Tambahkan domain tempat Spiderme di-host (misalnya domain GitHub Pages/hosting sendiri). Jangan tambahkan domain yang tidak kamu kendalikan.
5. Pastikan konfigurasi Firebase pada `firebase-applet-config.json` menunjuk ke proyek yang benar.
6. Deploy `firestore.rules` yang sudah ada. Rules tersebut menolak akses anonim, mewajibkan email terverifikasi untuk menulis cloud save, dan membatasi dokumen pemain ke UID pemilik.

Login Google tidak dapat diaktifkan hanya dari kode aplikasi: provider dan domain resmi harus diizinkan di Firebase Console. Jangan pernah memasukkan service-account private key ke aplikasi browser.

## Rilis Android

Workflow `.github/workflows/build-android-apk.yml`:
- membangun dan mengunggah artifact APK saat Pull Request untuk pemeriksaan;
- hanya membuat GitHub Release saat build berjalan dari push ke `main`/`master` atau saat workflow dijalankan manual;
- tidak menerbitkan APK dari Pull Request yang belum digabungkan.

## Pemeriksaan sebelum rilis
Jalankan `npm run lint` dan `npm run build` sebelum menggabungkan perubahan. Pull Request juga menjalankan pemeriksaan TypeScript dan build APK melalui GitHub Actions.
