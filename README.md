# Simulasi TKA SD/MI

Simulasi TKA & TKAD untuk jenjang SD/MI berbasis web statis. Aplikasi menyediakan latihan, simulasi ujian, latihan adaptif, kuis harian, pembahasan, riwayat hasil, peta hasil belajar, dan laporan perkembangan.

> Kumpulan soal disusun mandiri sebagai bahan latihan dan **bukan soal resmi** TKA/TKAD.

## Fitur

- Latihan Matematika, Bahasa Indonesia, dan IPAS.
- Mode Latihan, Simulasi Ujian, dan Latihan Adaptif.
- Kuis Harian dengan 15 soal berdasarkan tingkat kesulitan dan proporsi kisi-kisi.
- Soal pilihan ganda, pilihan ganda kompleks, dan soal kategorisasi.
- Stimulus teks dan soal bergambar.
- Timer, navigasi nomor soal, penanda ragu-ragu, dan pembahasan.
- Peta penguasaan berdasarkan indikator dan elemen kompetensi.
- Riwayat, dashboard, profil siswa, dan laporan perkembangan.
- Rekap laporan sementara/final serta tautan berbagi WhatsApp.
- Penyimpanan lokal di browser tanpa server atau akun.

## Teknologi

- HTML5, CSS3, dan JavaScript vanilla.
- Tanpa framework dan tanpa dependensi npm; `package.json` menyediakan skrip validasi dan tes.
- `localStorage` untuk profil, pengerjaan aktif, riwayat, dan laporan.
- Node.js untuk validator dan uji logika pada lingkungan GitHub Actions.
- GitHub Actions untuk validasi otomatis.

## Menjalankan Secara Lokal

Karena aplikasi menggunakan modul dan berkas JavaScript terpisah, jalankan melalui server HTTP lokal:

```bash
python3 -m http.server 8080
```

Buka `http://localhost:8080/index.html`.

Pemeriksaan proyek menggunakan Node.js 26 atau lebih baru. Tidak perlu menjalankan `npm install` karena tidak ada dependensi:

```bash
npm run check
```

Setelah mengubah berkas CSS/JavaScript yang dirujuk `index.html` atau `latihan.html`, perbarui query cache-busting berbasis hash dengan:

```bash
npm run versions:update
```

Pastikan hash URL cocok dengan isi berkas melalui `npm run versions:check` atau `npm run check`. Versi gambar immutable tetap dikelola terpisah oleh `node alat/versi-aset.js`. Workflow GitHub Actions belum menjalankan pemeriksaan hash CSS/JavaScript.

## Struktur Direktori

```text
.
├── index.html                 # Halaman utama dan dashboard
├── latihan.html               # Halaman sesi latihan lama
├── css/style.css              # Gaya utama halaman modern
├── style.css                  # Gaya umum halaman latihan lama
├── latihan.css                # Gaya khusus latihan lama
├── js/                        # Modul aplikasi utama, bank soal, dan laporan
├── assets/images/             # Stimulus, kisi-kisi, dan aset soal
├── alat/                      # Validator, generator versi aset, dan pengujian Node.js
├── *.js                       # Modul halaman latihan lama
├── validasi-bank.js           # Validator bank soal latihan lama
└── .github/workflows/         # Workflow validasi GitHub Actions
```

## Alur Penggunaan

1. Pilih mata pelajaran dari halaman utama.
2. Pilih mode Latihan, Simulasi Ujian, atau Latihan Adaptif.
3. Kerjakan soal, tandai ragu-ragu, atau berpindah melalui navigasi nomor soal.
4. Akhiri sesi untuk melihat nilai, pembahasan, dan peta penguasaan.
5. Riwayat tersimpan pada browser yang digunakan dan dapat dibuka kembali dari dashboard.

## Penyimpanan Data

Data disimpan di `localStorage` perangkat, bukan pada server. Modul utama menggunakan kunci berformat:

- `tkaRiwayat:*` untuk riwayat terstruktur dan salinan versi soal.
- `tka.v1.<mapel>.*` untuk profil, pengerjaan aktif, riwayat lama, dan pemakaian soal.
- `tkaLaporanProfil` untuk profil laporan.

Data tidak sinkron antarperangkat, browser, atau profil. Data dapat hilang bila cache/browser dihapus atau penyimpanan diblokir.

## Validasi dan Pengujian

Jalankan seluruh validator dan tes secara lokal:

```bash
npm run validate
npm test
```

`npm run validate` menjalankan pemeriksaan bank soal, aset, dan hash cache CSS/JavaScript; `npm test` menjalankan tes laporan, profil, dan Kuis Harian. Jalankan `npm run validate:bank`, `npm run test:reports`, `npm run test:profile`, atau `npm run test:daily-quiz` untuk menjalankan satu pemeriksaan tertentu. Workflow GitHub Actions belum menjalankan pemeriksaan hash cache CSS/JavaScript.

Status saat README ini dibuat:

- 957 soal valid pada bank utama:
  - Matematika: 380
  - Bahasa Indonesia: 342
  - IPAS: 235
- 200 soal bergambar dan semua versi aset tetap tervalidasi.
- Uji laporan: 48 pengujian lolos.
- Uji profil laporan: 13 pengujian lolos.
- Uji kuis harian: 15 pengujian lolos.
- Validator bank utama masih melaporkan 23 soal yang belum memiliki indikator kisi-kisi. Lima soal yang selaras langsung dengan indikator yang tersedia sudah dipetakan; soal lainnya perlu ditinjau terhadap cakupan kisi-kisi sebelum dipetakan.

## Analisa Proyek Saat Ini

### Kekuatan

- Berjalan sepenuhnya sebagai aplikasi statis sehingga mudah dipasang pada GitHub Pages atau hosting statis lain.
- Memiliki data soal dan aset yang relatif besar.
- Memisahkan bank soal, pemilihan soal, penilaian, riwayat, dan laporan ke modul yang dapat diuji.
- Memiliki validator untuk integritas bank soal, sinkronisasi soal lama/baru, aset, dan algoritma kuis harian.
- Dukungan pembaca layar, navigasi keyboard, responsif, serta penyimpanan aman sudah dipertimbangkan.

### Risiko dan Kebutuhan Perbaikan

#### Prioritas tinggi

1. **Tinjau kelengkapan indikator kisi-kisi.**
   Saat ini 23 soal pada bank utama belum terhubung ke indikator yang tersedia. Sebagian topiknya belum diwakili kisi-kisi saat ini; jangan memetakan secara paksa karena dapat membuat peta hasil belajar menyesatkan. Tinjau kesesuaian kurikulum, lalu tambahkan indikator bila memang dibutuhkan.
2. **Hilangkan duplikasi arsitektur lama dan baru.**
   Repository memiliki `index.html`/`js/` modern serta `latihan.html`/modul akar lama. Integrasikan kembali atau tetapkan satu implementasi utama untuk mengurangi biaya pemeliharaan.
3. **Tambahkan pengujian browser otomatis.**
   Validator saat ini banyak menguji logika Node.js, tetapi belum ada Playwright/Cypress untuk alur buka halaman, mulai sesi, menjawab soal, menyelesaikan sesi, dan memuat riwayat.
4. **Tambahkan layanan cadangan impor/ekspor riwayat.**
   Riwayat `localStorage` mudah hilang. Sediakan ekspor JSON, impor, dan pembersihan data dengan komunikasi yang jelas.
5. **Audit privasi dan keamanan profil.**
   Walaupun data pribadi tidak disimpan ke JavaScript publik, tautan WhatsApp dan profil masih perlu dokumentasi retensi, persetujuan, serta pencantuman cara menghapus data.

#### Prioritas menengah

1. **Pisahkan konfigurasi build/development.**
   Skrip validasi dan tes sekarang distandarkan melalui `package.json`. Belum ada proses build atau linter karena proyek tidak menggunakan bundler/framework dan belum menetapkan aturan lint; server lokal tetap dapat dijalankan dengan Python.
2. **Sederhanakan versi aset dan cache busting.**
   Query versi CSS/JavaScript kini diperbarui otomatis berdasarkan hash berkas dan dapat divalidasi dengan `npm run versions:check`. Hubungkan pemeriksaan tersebut ke GitHub Actions pada perubahan workflow berikutnya.
3. **Tambahkan test terhadap kerusakan penyimpanan.**
   Perlu cakupan browser untuk `localStorage` penuh, diblokir, berubah manual, dan migrasi skema riwayat.
4. **Perbaiki konsistensi data dan bank soal.**
   Gunakan satu sumber schema untuk memeriksa kunci jawaban, pembahasan, stimulus, indikator, bacaan, dan aset.
5. **Tambahkan dokumentasi bank soal.**
   Jelaskan format objek soal, aturan tipe `pg`/`pgk`/`pgk_kategori`, sidik soal, dan cara menambah soal baru.
6. **Perbaiki workflow CI saat branch berubah.**
   Pemicu push saat ini hanya mencakup satu branch fitur; evaluasi kembali agar jalur pengujian otomatis mencakup seluruh branch fitur yang relevan.

#### Arah lanjutan

1. Sinkronisasi akun dan riwayat lintasperangkat.
2. Dashboard orang tua/guru dengan laporan kelas.
3. Adaptivitas yang lebih baik berdasarkan waktu menjawab dan pola jawaban.
4. PWA/offline mode agar soal dapat dipelajari tanpa koneksi internet.
5. Panel pengelola soal untuk validasi, revisi, publikasi, dan riwayat perubahan konten.
6. Telemetri penggunaan yang anonim dan persetujuan pengguna.
7. Penandaan kualitas konten: peninjau, tahun revisi, referensi kisi-kisi, dan status publikasi.

## Kontribusi

1. Buat branch fitur dari `main`.
2. Tambahkan atau perbarui soal beserta aset yang diperlukan.
3. Jalankan seluruh validator dan pengujian sebelum membuat pull request.
4. Pastikan perubahan bank soal tidak menambah ID ganda atau merusak kunci jawaban.
5. Sertakan langkah reproduksi dan hasil pengujian pada deskripsi perubahan.
