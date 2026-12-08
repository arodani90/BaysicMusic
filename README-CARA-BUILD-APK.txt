PANDUAN MEMBUAT FILE .APK UNTUK BAYSICMUSIC
====================================================

Paket ini berisi proyek Android (Capacitor) lengkap dengan nama aplikasi "BaysicMusic" dan ikon yang sudah disiapkan.

CARA 1 — TANPA LAPTOP / TANPA ANDROID STUDIO (PAKAI GITHUB ACTIONS GRATIS):
1. Ekstrak seluruh isi file ZIP ini.
2. Buat repository baru (gratis) di https://github.com dan unggah semua file hasil ekstrak (termasuk folder .github).
3. Buka tab "Actions" di repository GitHub Anda, pilih workflow "Build BaysicMusic APK", lalu klik "Run workflow".
4. Tunggu sekitar 2 menit sampai selesai (centang hijau).
5. Unduh file "baysicmusic-debug-apk" di bagian Artifacts — di dalamnya terdapat file app-debug.apk siap dipasang ke HP Android!

CARA 2 — PAKAI KOMPUTER / ANDROID STUDIO:
1. Pastikan Node.js dan Android Studio terpasang di komputer.
2. Buka terminal di folder hasil ekstrak ZIP ini, jalankan:
   npm install
   npx cap add android
   npx cap sync android
3. Salin resources/icon.png ke folder android/app/src/main/res/mipmap-* sebagai ic_launcher.png jika ingin mengganti ikon bawaan.
4. Jalankan: npx cap open android
5. Di Android Studio pilih menu: Build -> Build Bundle(s) / APK(s) -> Build APK(s).

CATATAN PENTING TENTANG LINK "ais-pre-...":
Jika URL target masih berupa link preview "ais-pre-..." yang memakai halaman login/cookie Google, sebaiknya gunakan mode "HTML Lokal" (tempel isi file BaysicMusic.html Anda sebelum mengunduh ZIP ini) atau deploy web tersebut ke hosting publik (Vercel / Netlify / Firebase Hosting) agar semua pengguna bisa langsung membukanya tanpa login.
