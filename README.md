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

1. Salin `.env.example` menjadi `.env`. Kredensial cloud hanya diatur pada environment backend, jangan gunakan prefix `VITE_`.
2. Pilih provider dengan `STORAGE_PROVIDER=local|nextcloud|google_drive|webdav`. Bila tidak diatur, Nextcloud dipilih jika kredensial Nextcloud lengkap; jika tidak, penyimpanan lokal dipakai.
3. Untuk Nextcloud, atur `NEXTCLOUD_URL`, `NEXTCLOUD_USERNAME`, `NEXTCLOUD_PASSWORD`, dan opsional `NEXTCLOUD_BASE_DIR`.
4. Untuk WebDAV umum, atur `WEBDAV_URL`, `WEBDAV_USERNAME`, `WEBDAV_PASSWORD`, dan opsional `WEBDAV_BASE_DIR`.
5. Untuk Google Drive, aktifkan Drive API dan atur `GOOGLE_DRIVE_CLIENT_ID`, `GOOGLE_DRIVE_CLIENT_SECRET`, serta `GOOGLE_DRIVE_REFRESH_TOKEN`. Refresh token harus memiliki akses `drive.file`. `GOOGLE_DRIVE_FOLDER_ID` opsional; tanpa itu, aplikasi membuat folder di root Drive yang diotorisasi.
6. Jalankan server dengan `npm run server` (Node.js 22+). Gunakan persistent storage dan, untuk penyimpanan lokal, set `PHOTOQC_STORAGE_DIR` ke direktori tersebut.
7. Pilih **Setting → Penyimpanan**, tes koneksi, lalu pilih **Gunakan Tujuan Ini**.

Mengganti provider tidak memindahkan atau menghapus file yang sudah tersimpan di provider sebelumnya. Konfigurasi Nextcloud lama dan file yang sudah ada tetap dibiarkan.

### Deploy frontend di Vercel dan backend terpisah

`vercel.json` hanya men-deploy frontend statis. Backend Express harus dijalankan pada host Node.js terpisah. Pasang persistent disk dan set `PHOTOQC_STORAGE_DIR`; filesystem ephemeral dapat menghilangkan dokumen lokal backend setelah restart/deploy.

1. Deploy repository di host Node.js dan jalankan `npm run server`.
2. Atur variabel provider yang dibutuhkan pada environment backend, lalu restart/redeploy backend.
3. Di Vercel, atur `VITE_API_URL` ke URL publik backend, misalnya `https://photo-qc-api.example.com` (tanpa `/` di akhir), lalu redeploy frontend.
4. Pilih dan tes tujuan penyimpanan di **Setting → Penyimpanan**.

---

## Fitur Utama
1. **Mode Kamera Beruntun di HP**: Sekali buka kamera langsung memandu jepret urut dari Kotak #1 sampai selesai beserta indikator akurasi GPS live.
2. **Watermark Non-Destruktif**: Watermark otomatis untuk kamera dan upload nonaktif secara default dan dapat diaktifkan manual. Tersedia pembaca EXIF serta fitur edit manual jam, koordinat, dan alamat untuk 1 foto maupun seluruh foto se-halaman.
3. **Upload Massal & Auto-Buat Halaman**: Tarik puluhan foto sekaligus untuk otomatis dipecah menjadi halaman-halaman baru sesuai template.
4. **3 Pilihan Kualitas PDF**: *Ringan*, *Standar Jernih* (angka layar OPM tajam saat di-zoom), dan *Kualitas Tinggi*.
5. **Backup & Pindah Perangkat (`.photoqc.zip`)**: Ekspor dan impor paket proyek utuh antara HP dan Laptop tanpa butuh akun cloud.
