# FTTH Photo QC — Aplikasi Dokumentasi Foto Proyek (PWA)

Aplikasi web progresif (**Offline-First PWA**) untuk memudahkan pengambilan foto di lapangan serta penyusunan laporan PDF dokumentasi proyek FTTH. Watermark timestamp & geolokasi bersifat opsional dan nonaktif secara default:

- **FOTO CW** (halaman `Implementasi` 10 kotak, `FDT` 6 kotak, & `FAT` 6 kotak dalam satu dokumen)
- **FOTO CW SF** (Implementasi 10 kotak, FDT 6 kotak, & Pole SF 4 kotak sesuai contoh)
- **FOTO EL** (`Input Splitter` 4 kotak, `Output Splitter` 8 kotak, & `OPM FAT` 8 kotak untuk 1310nm & 1550nm)
- Halaman `Implementasi` berisi 10 kotak tahapan `Digging Pole`, `Instal Pole`, `Pulling Cable`, `Instal Accessories`, dan `Concrete Pole` (Grid 2x5), menjadi halaman pertama dokumen FOTO CW.

---

## Cara Menjalankan di Laptop / PC (Lokal)

1. Buka terminal di folder proyek ini, lalu jalankan:
   ```bash
   npm run dev
   ```
2. Buka alamat `http://localhost:5173` di browser (Chrome / Edge).

---

## Cara Pakai di HP saat di Lapangan (Gratis dengan HTTPS & Offline Mode)

Browser HP mewajibkan koneksi **HTTPS** untuk mengizinkan akses **Kamera** dan **GPS**. Karena seluruh data foto disimpan 100% lokal di memori perangkat Anda (**IndexedDB**) tanpa server database, Anda bisa memasang aplikasi ini secara **gratis selamanya** melalui salah satu cara berikut:

### Opsi 1: Cloudflare Pages / Netlify Drop (Paling Cepat — Tanpa Coding, 1 Menit)
1. Jalankan perintah build di Laptop:
   ```bash
   npm run build
   ```
2. Akan muncul folder `dist/`.
3. Buka **Cloudflare Pages** atau **app.netlify.com/drop**, lalu tarik (*drag & drop*) folder `dist/` ke halaman tersebut.
4. Anda langsung mendapatkan link `https://...` yang bisa dibuka di HP, di-**Install ke Layar Utama HP (Add to Home Screen)**, dan tetap berjalan **Offline** meskipun sinyal hilang di lapangan!

### Opsi 2: Vercel / GitHub Pages (Oomatis dari Git)
- Push proyek ini ke repository GitHub Anda:
  - Hubungkan ke **Vercel** (`vercel.json` sudah tersedia), **atau**
  - Aktifkan menu **Settings -> Pages -> Source: GitHub Actions** (`.github/workflows/deploy-pages.yml` sudah tersedia).

## Aplikasi Android (APK)

Aplikasi Android menggunakan UI React yang sama melalui Capacitor. Dokumen dan foto kerja tetap tersimpan lokal di IndexedDB pada perangkat; unggahan foto/PDF ke provider tetap memerlukan backend yang dapat dijangkau.

1. Pastikan Node.js 24+, Android Studio, Android SDK, dan JDK 21 tersedia.
2. Buat `.env.local` di root proyek dan isi URL backend publik menggunakan HTTPS:
   ```env
   VITE_SERVER_URL=https://alamat-backend-anda.example.com
   ```
   Nilai ini disertakan ke dalam bundle APK saat build. Jangan masukkan kredensial provider penyimpanan ke variabel `VITE_*`.
3. Jika ikon/splash diubah, generate ulang aset Android:
   ```bash
   npm run android:assets
   ```
4. Build APK debug (otomatis menjalankan web build dan Capacitor sync):
   ```bash
   npm run android:debug
   ```
5. APK debug tersedia di `android/app/build/outputs/apk/debug/app-debug.apk`. Untuk membuka project di Android Studio, jalankan `npm run android:open`.

Kamera native dan lokasi meminta izin Android saat digunakan. Jika URL backend tidak disetel, fitur lokal tetap dapat dipakai. Jika URL backend disetel, aplikasi meminta login sebelum memakai API; sesi login berakhir setelah 12 jam. Build ulang APK setelah mengubah URL.

---

## Penyimpanan Data

Dokumen, metadata, dan foto kerja disimpan di IndexedDB pada browser/perangkat yang membuatnya. Sinkronisasi antarperangkat, antrean offline, resolusi konflik, presence, dan kolaborasi realtime tidak tersedia. Perangkat lain tidak otomatis menerima dokumen.

Foto hasil kamera/upload disimpan langsung ke satu tujuan aktif, dan PDF disimpan saat dibuat. Tujuannya dapat dipilih melalui **Setting → Penyimpanan**:

- **Lokal**: folder storage persisten backend.
- **Nextcloud**: unggah melalui WebDAV.
- **Google Drive**: unggah melalui Google Drive API.
- **WebDAV**: server WebDAV lain.

Saat perangkat offline, dokumen/foto tetap ada di browser lokal, tetapi foto/PDF tidak dikirim dan tidak akan masuk antrean untuk diunggah otomatis kemudian. Gunakan ekspor ZIP untuk membawa salinan dokumen lokal ke perangkat lain.

### Konfigurasi Penyimpanan Backend

1. Salin `.env.example` menjadi `.env`, lalu set `API_USERNAME` dan `API_PASSWORD` lokal. Jangan gunakan prefix `VITE_` untuk kredensial login/provider; `.env.example` membiarkan `VITE_SERVER_URL` kosong agar web lokal memakai `localhost:3001`.
2. Pilih provider dengan `STORAGE_PROVIDER=local|nextcloud|google_drive|webdav`. Bila tidak diatur, Nextcloud dipilih jika kredensial Nextcloud lengkap; jika tidak, penyimpanan lokal dipakai.
3. Untuk Nextcloud, atur `NEXTCLOUD_URL`, `NEXTCLOUD_USERNAME`, `NEXTCLOUD_PASSWORD`, dan opsional `NEXTCLOUD_BASE_DIR`.
4. Untuk WebDAV umum, atur `WEBDAV_URL`, `WEBDAV_USERNAME`, `WEBDAV_PASSWORD`, dan opsional `WEBDAV_BASE_DIR`.
5. Untuk Google Drive, aktifkan Drive API dan atur `GOOGLE_DRIVE_CLIENT_ID`, `GOOGLE_DRIVE_CLIENT_SECRET`, serta `GOOGLE_DRIVE_REFRESH_TOKEN`. Refresh token harus memiliki akses `drive.file`. `GOOGLE_DRIVE_FOLDER_ID` opsional; tanpa itu, aplikasi membuat folder di root Drive yang diotorisasi.
6. Jalankan server dengan `npm run server` (Node.js 22+). Untuk penyimpanan `local`, host harus menyediakan filesystem persisten dan `PHOTOQC_STORAGE_DIR`; jangan gunakan provider `local` pada Render Free.
7. Pilih **Setting → Penyimpanan**, tes koneksi, lalu pilih **Gunakan Tujuan Ini**.

Mengganti provider tidak memindahkan atau menghapus file yang sudah tersimpan di provider sebelumnya. Konfigurasi Nextcloud lama dan file yang sudah ada tetap dibiarkan.

### Deploy frontend di Vercel dan backend terpisah

`vercel.json` hanya men-deploy frontend statis; semua path yang tidak dikenal diarahkan ke `index.html`, bukan ke Express API. `render.yaml` menyiapkan backend pada service Render yang sudah ada.

1. Di Render, buka Blueprint backend yang sudah ada dan tinjau perubahan pada `render.yaml`. Blueprint memakai paket `free` tanpa persistent disk. Render Free tidur setelah 15 menit tanpa trafik dan permintaan berikutnya dapat menunggu sekitar satu menit; kuota bulanan tetap berlaku.
2. Isi `API_USERNAME` dan `API_PASSWORD` di environment service. Gunakan kata sandi panjang yang unik. Server production menolak startup jika kredensial ini atau `CORS_ORIGINS` belum diatur.
3. Sinkronkan Blueprint dan deploy. Periksa `https://<host-render>/api/health`; hasilnya harus `{"status":"ok"}`. Login dibatasi lima percobaan gagal per alamat IP dalam 15 menit; sesi bearer berakhir setelah 12 jam dan tersimpan di memori satu instance.
4. Foto/PDF harus disimpan ke Nextcloud atau provider cloud lain, bukan `local`. Render Free tidak menyediakan persistent disk; file lokal dan SQLite dapat hilang saat service tidur, restart, atau redeploy. Blueprint memilih Nextcloud sebagai provider default dari environment. Jika SQLite di-reset, pemetaan file lama dapat hilang dan file tersebut perlu dikelola langsung dari Nextcloud.
5. Atur `VITE_API_URL` di Vercel ke URL HTTPS service Render, lalu redeploy frontend. CORS dibatasi ke domain frontend, origin Android `https://localhost`, dan Vite lokal. Blueprint mengaktifkan login pada UI yang disajikan langsung oleh service Render.
6. Untuk APK Android, set `VITE_SERVER_URL` di `.env.local` ke URL HTTPS Render lalu jalankan `npm run android:debug`. Jangan masukkan kredensial login atau provider ke variabel `VITE_*`; pengguna login dari aplikasi.
7. Atur kredensial provider penyimpanan hanya di environment backend. Perubahan provider tidak memindahkan file yang sudah tersimpan.

---

## Fitur Utama
1. **Mode Kamera Beruntun di HP**: Sekali buka kamera langsung memandu jepret urut dari Kotak #1 sampai selesai beserta indikator akurasi GPS live.
2. **Watermark Non-Destruktif**: Watermark otomatis untuk kamera dan upload nonaktif secara default dan dapat diaktifkan manual. Tersedia pembaca EXIF serta fitur edit manual jam, koordinat, dan alamat untuk 1 foto maupun seluruh foto se-halaman.
3. **Upload Massal & Auto-Buat Halaman**: Tarik puluhan foto sekaligus untuk otomatis dipecah menjadi halaman-halaman baru sesuai template.
4. **3 Pilihan Kualitas PDF**: *Ringan*, *Standar Jernih* (angka layar OPM tajam saat di-zoom), dan *Kualitas Tinggi*.
5. **Backup & Pindah Perangkat (`.photoqc.zip`)**: Ekspor dan impor paket proyek utuh antara HP dan Laptop tanpa butuh akun cloud.
