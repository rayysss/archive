# OceanStudy

Ruang belajar kolaboratif untuk mahasiswa: **materi kurasi dosen**, **kuis adaptif**, dan **partner belajar** dengan ruang diskusi realtime. Dibangun sebagai aplikasi Node.js + Express + MySQL, dirender di server dengan EJS dan Tailwind CSS.

Demo resmi berjalan di **http://localhost:3001** (panel admin di **/admin**).

---

## Fitur utama

**Untuk mahasiswa**

- Mahasiswa langsung masuk dengan **nama saja** melalui sesi sementara tanpa akun atau kata sandi.
- Nama disimpan sebagai kunci huruf kecil dengan tanda hubung (contoh `Naufal Rais` menjadi `naufal-rais`). Masukkan nama yang sama untuk memulihkan riwayat kuis dan ruang belajar setelah logout atau sesi kedaluwarsa.
- Perpustakaan materi dengan filter bertingkat (prodi → semester → mata kuliah → pertemuan) dan pencarian.
- Halaman materi: cheat sheet 5 menit, modul lengkap ber-Markdown, dan unduhan lampiran PDF asli.
- Kuis adaptif 3/5/10 soal sesuai level (pemula, menengah, lanjut) dan fokus belajar.
- Hasil kuis dengan skor, pembahasan, dan rekomendasi bagian yang perlu dibaca ulang.
- Partner belajar: mode 1-on-1 atau grup 3 sampai 5 orang, dengan tawaran partner, join room bila ada grup aktif, dan chat realtime.
- Halaman sesi: lanjutkan kuis yang belum selesai dan ruang belajar yang masih aktif.

**Untuk admin**

- Login panel admin tetap memakai satu kata sandi (`ADMIN_PASSWORD`) di `/admin`, plus rate limit per IP, CSRF, dan sesi berbatas waktu.

**Akses mahasiswa dan admin**

- Mahasiswa masuk dengan sesi sementara; panel admin dibuka terpisah dari tautan di halaman awal.
- Dashboard ringkas: jumlah materi, mata kuliah, mahasiswa, ruang aktif, kuis berjalan/hari ini.
- CRUD materi: pencarian, filter mata kuliah, paginasi, validasi, konfirmasi hapus, dan **upload PDF langsung** (maksimal 5 MB, hanya `application/pdf`, magic bytes diperiksa).
- File lampiran disimpan di `public/uploads/pdfs/` dengan nama unik. Mengganti atau menghapus materi ikut membersihkan file lama.
- CRUD mata kuliah: pencarian, jumlah materi per mata kuliah, validasi duplikat.
- Penghapusan aman: data yang masih dipakai kuis, permintaan partner, atau ruang belajar tidak bisa dihapus dan alasannya ditampilkan.

---

## Tech stack

| Lapisan | Teknologi |
|---|---|
| Runtime | Node.js 20+ |
| Web | Express 4, EJS, express-session (MySQL store) |
| Realtime | Socket.IO |
| Database | MySQL/MariaDB (XAMPP) |
| Styling | Tailwind CSS 3 |
| Utilitas | marked + sanitize-html, pdfkit (seeding), compression, helmet, multer, nodemailer, scrypt (`node:crypto`) |

---

## Menjalankan aplikasi

### 1. Prasyarat

- Node.js 20 atau lebih baru.
- MySQL dari XAMPP sudah berjalan.
- Port **3001** bebas.

### 2. Pasang dependensi

```bash
npm install
```

### 3. Siapkan konfigurasi

Salin `.env.example` menjadi `.env`, lalu sesuaikan:

```ini
PORT=3001
APP_URL=http://localhost:3001
NODE_ENV=development

DB_HOST=127.0.0.1
DB_PORT=3306
DB_NAME=oceanstudy_app
DB_USER=root
DB_PASS=

SESSION_SECRET=ganti-dengan-string-acak-panjang

ADMIN_PASSWORD=ganti-dengan-sandi-kuat
ADMIN_SESSION_TTL_MINUTES=120

UPLOAD_MAX_MB=5


TZ=Asia/Jakarta
LOG_LEVEL=debug
```

`SESSION_SECRET` wajib diisi string acak panjang untuk produksi. `ADMIN_PASSWORD` kosong akan menonaktifkan panel admin (halaman login menampilkan petunjuk).

### 4. Siapkan database

```bash
npm run db:init      # membuat skema + data demo + lampiran PDF
npm run db:reset     # HATI-HATI: menghapus lalu membuat ulang semua tabel
```

### 5. Jalankan

```bash
npm run demo         # build CSS + jalankan server
# atau
npm start            # server saja
npm run dev          # server dengan auto-reload
```

Buka **http://localhost:3001**. Panel admin: **http://localhost:3001/admin**.

> `http://localhost/ocean/` akan mengarahkan ke `http://localhost:3001` melalui `.htaccess`. Jika port demo diubah, sesuaikan juga berkas itu.

---

## Akses demo

Mahasiswa masuk dengan nama saja dan memakai sesi tamu sementara. Panel admin memakai `ADMIN_PASSWORD` dari `.env`.

- **Mahasiswa**: masuk dengan nama, tanpa akun atau kata sandi.
- **Admin**: `ADMIN_PASSWORD` dari `.env` (sandi yang Anda tetapkan sendiri; nilai di `.env.example` hanya placeholder).

Ganti kata sandi admin sebelum menampilkan aplikasi ke publik.

---

## Perintah npm

| Perintah | Kegunaan |
|---|---|
| `npm start` | Menjalankan server. |
| `npm run dev` | Menjalankan server dengan watch mode. |
| `npm run demo` | Build CSS lalu menjalankan server (disarankan saat demo). |
| `npm run build` | Build CSS produksi. |
| `npm run css:watch` | Build CSS otomatis saat mengembangkan tampilan. |
| `npm run db:init` | Membuat skema dan mengisi data demo. |
| `npm run db:reset` | Menghapus dan membuat ulang seluruh tabel. |
| `npm run db:deploy` | Membuat tabel yang belum ada di database produksi tanpa menghapus data. Tambah `-- --seed` untuk data demo pada database kosong. |
| `npm run uploads:prune` | Menghapus PDF yatim yang tidak dirujuk `materials.file_url`. Tambah `-- --dry` untuk pratinjau. |
| `npm test` | Smoke test end-to-end (server harus sudah hidup). |
| `npm run visual` | Screenshot alur utama desktop/mobile dengan Chrome. |
| `npm run tunnel` | Membuat tunnel cloudflared, memverifikasi, lalu mencetak link publik. |
| `npm run tunnel:stop` | Menghentikan tunnel cloudflared. |
| `npm run publish` | Salin folder `ocean/` ke repo archive lalu commit dan push. |

**Penting:** setiap kali menambah atau mengubah class Tailwind di `views/` atau `public/js/`, jalankan `npm run build`. Tanpa itu class baru tidak ada di `public/css/app.css`.

---

## Database: migrasi dan pembersihan

**Instalasi baru** cukup memakai `npm run db:init` atau `npm run db:reset`.

**Database lama** jalankan `npm run db:deploy` untuk menerapkan skema sesi tamu tanpa menghapus data lama.

**Membersihkan data uji** tanpa menghapus tabel:

```bash
mysqldump -u root oceanstudy_app > backups/oceanstudy_sebelum_cleanup.sql
```

Lalu buka `db/cleanup.sql` di phpMyAdmin dan jalankan per blok. Script menyediakan pratinjau jumlah baris, menghapus akun berpola uji (`Smoke %`, `Grup %`, `Logout %`, `Visual %`, `Mobile %`) dengan urutan foreign key yang aman, menghapus sesi kedaluwarsa saja (`expires < UNIX_TIMESTAMP()*1000`), dan menyediakan bagian reset total yang dikomentari. Semua 10 tabel tetap dipakai aplikasi, jadi tidak ada `DROP TABLE` pada jalur default.

---

## Publikasi ke repo archive

Repo `archive` menyimpan proyek ini sebagai satu folder. Push hanya menyentuh folder `ocean/`. Berkas di luar folder itu tidak pernah ikut.

```powershell
npm run publish
npm run publish -- "pesan commit kustom"
```

Cara kerjanya:

1. Menyalin folder proyek ini ke `~/archive-repo/ocean` (dibuat otomatis dengan `git clone` pada pemakaian pertama).
2. Menyalin **tanpa** `.env`, `node_modules/`, `backups/`, berkas `.log`, dan PDF hasil generate.
3. Melakukan commit dan push ke branch `main` di `https://github.com/rayysss/archive.git`.

Lokasi salinan bisa diubah lewat variabel `OCEAN_ARCHIVE_DIR`, dan branch lewat `OCEAN_ARCHIVE_BRANCH`. Jika push ditolak karena riwayat remote berubah, jalankan `git -C ~/archive-repo pull --rebase` lalu ulangi.

`archive` adalah satu-satunya repository tujuan. Folder lokal ini tidak punya remote, sehingga `git push` biasa tidak mengirim apa pun dan semua publikasi melewati `npm run publish`.

Berkas yang tidak pernah dikirim: `.env`, `node_modules/`, `backups/`, `*.log`, dan PDF hasil upload di `public/files/` maupun `public/uploads/pdfs/`.

---

## Deploy ke Railway (git-based)

Deploy memakai repository `archive` dengan **Root Directory** diarahkan ke `ocean`. Tidak perlu repository tambahan. Setiap `npm run publish` memicu build dan deploy otomatis di Railway. Berkas `railway.json` di dalam folder proyek sudah mengatur build, start command, dan healthcheck `/healthz`.

Ringkasan langkah:

1. Buat project Railway dari repository `rayysss/archive`, lalu set Root Directory ke `ocean`.
2. Tambahkan database MySQL.
3. Isi variabel: `DATABASE_URL=${{MySQL.MYSQL_URL}}`, `NODE_ENV=production`, `SESSION_SECRET`, `ADMIN_PASSWORD`, dan `UPLOAD_DIR=/data/uploads`.
4. Tambahkan volume dengan mount path `/data` agar PDF bertahan saat redeploy.
5. Jalankan `npm run db:deploy` sebagai pre-deploy command untuk membuat tabel tanpa menghapus data.

Panduan lengkap, termasuk cara verifikasi dan rollback, ada di [`docs/deploy-railway.md`](docs/deploy-railway.md).

---

## Demo publik sementara (tunnel)

Untuk membagikan aplikasi tanpa hosting, jalankan server lalu buat tunnel:

```powershell
npm start
npm run tunnel
```

`npm run tunnel` memeriksa port 3001, menghentikan tunnel lama, menjalankan `cloudflared`, menunggu link muncul, lalu memverifikasi `/healthz` sebelum mencetak URL `https://xxx.trycloudflare.com`. Link terakhir disimpan di `.tunnel-url.txt` dan log di `.tunnel.log` (keduanya diabaikan Git).

Menghentikan tunnel:

```powershell
npm run tunnel:stop
```

Syarat: `cloudflared` terpasang, server aplikasi berjalan, dan MySQL aktif. Setiap kali dijalankan, alamatnya berbeda. Proses tunnel berjalan terpisah dari terminal, tetapi bila laptop restart atau prosesnya dihentikan, link langsung mati.

---

## Struktur proyek

```text
ocean/
├─ src/
│  ├─ server.js              # HTTP + Socket.IO + startup checks
│  ├─ app.js                 # wiring Express (route, session, error handler)
│  ├─ config/
│  │  ├─ index.js            # env, konstanta kuis, auth/upload/mail
│  │  └─ database.js         # pool MySQL + helper query/transaction
│  ├─ sockets/index.js       # event ruang belajar & chat
│  ├─ routes/                # pages.js, api.js, admin.js
│  ├─ controllers/           # pages.js, api.js, admin.js
│  ├─ services/              # auth, mail, uploads, catalog, quiz, matching, rooms, materials, courses
│  ├─ middlewares/           # context, auth (admin), errors, uploadPdf
│  ├─ validators/            # material, course
│  ├─ utils/                 # errors, format, icons, logger, markdown, parse, render, session, token
│  ├─ scripts/               # initDb.js, seedData.js, pruneUploads.js
│  └─ styles/tailwind.css    # sumber CSS
├─ views/
│  ├─ layout.ejs             # layout mahasiswa
│  ├─ layout-admin.ejs       # layout panel admin
│  ├─ partials/              # header, flash, mobile-nav
│  ├─ pages/                 # welcome, register, forgot-token, reset-token, menu, materials, dst.
│  └─ admin/                 # login, dashboard, materials/, courses/
├─ public/
│  ├─ css/app.css            # hasil build Tailwind
│  ├─ js/                    # app.js, identity, materials, quiz, partner, room, admin
│  ├─ uploads/pdfs/          # lampiran PDF hasil upload (hanya .gitkeep di repo)
│  └─ files/                 # folder lampiran lama, dipertahankan untuk kompatibilitas
├─ db/
│  ├─ schema.sql             # sumber skema untuk instalasi baru
│  ├─ migrations/            # 001_token_auth_pdf.sql untuk database lama
│  └─ cleanup.sql            # pembersihan data uji di phpMyAdmin
├─ tests/smoke.mjs           # smoke test end-to-end
├─ tools/visual-check.mjs    # pemeriksaan visual dengan Playwright
├─ backups/                  # dump database lokal (tidak masuk git)
├─ .env.example
└─ package.json
```

Aplikasi PHP lama dan demo HTML lama **diarsipkan di luar proyek** pada `C:\xampp\htdocs\_ocean_legacy\php-app`. Tidak ada bagian Node yang bergantung padanya.

---

## Alur demo yang disarankan (5 menit)

1. Buka `/` dan masuk dengan nama.
2. Masuk ke `/materials`. Coba filter dan pencarian, lalu buka satu materi dan unduh lampiran PDF.
3. Dari materi, mulai kuis 3 soal, jawab semua, dan tunjukkan halaman hasil.
4. Buka `/partner`. Cari partner untuk materi yang sama, pilih mode grup 3 sampai 5 orang, lalu setujui tawaran atau gabung room yang sudah aktif.
5. Buka `/sessions`. Tunjukkan sesi yang bisa dilanjutkan.
6. Buka `/admin`, login, tambah mata kuliah, lalu tambah materi dengan **upload PDF**. Coba unggah file bukan PDF untuk menunjukkan pesan validasi, lalu hapus materi untuk menunjukkan file ikut terhapus.

Checklist sebelum tampil:

- [ ] `npm run demo` berjalan tanpa peringatan kritis di terminal.
- [ ] `npm test` lulus semua pemeriksaan.
- [ ] Tidak ada error console di browser pada alur di atas.
- [ ] Layout nyaman pada 1440 px dan 360 px.
- [ ] `npm run build` sudah dijalankan setelah perubahan terakhir pada view.
- [ ] `ADMIN_PASSWORD` sudah diganti dari nilai contoh.

---

## Keamanan dan ketahanan

- Semua query memakai parameter (`mysql2`), sehingga aman dari SQL injection.
- Semua POST memakai CSRF token (form dan fetch API).
- Markdown disanitasi sebelum dirender; tautan eksternal memakai `rel="noopener noreferrer"`.
- Sesi browser memakai cookie sementara dan heartbeat; profil tanpa kuis atau ruang belajar dibersihkan setelah tidak aktif.
- Upload PDF divalidasi berlapis: ekstensi, MIME, ukuran maksimal 5 MB, dan magic bytes `%PDF-`. File ditahan di memori sampai CSRF lolos, disimpan dengan nama acak, dan dihapus bila penyimpanan database gagal.
- Login admin memakai perbandingan `timingSafeEqual`, rate limit 12 percobaan / 10 menit, dan sesi yang di-regenerate saat login.
- Halaman error tidak bergantung pada data middleware; jika render gagal, tersedia fallback HTML statis.
- Server memeriksa koneksi database sebelum menerima request, dengan pesan troubleshooting yang jelas.
- Data dengan relasi aktif tidak dapat dihapus dari panel admin.

Catatan produksi: set `NODE_ENV=production`, isi `SESSION_SECRET` acak, dan batasi akses ke panel admin (misalnya VPN atau basic auth tambahan di reverse proxy).

---

## Troubleshooting

| Gejala | Penyebab umum | Solusi |
|---|---|---|
| `Koneksi MySQL gagal` | MySQL XAMPP belum jalan / `DB_*` salah | Nyalakan MySQL, cek `.env`, lalu `npm run db:init`. |
| `Port 3001 sudah dipakai` | Proses Node lain masih hidup | Hentikan proses lama atau ubah `PORT`. |
| Tampilan polos tanpa style | CSS belum dibuild | Jalankan `npm run build`. |
| Login admin menolak | `ADMIN_PASSWORD` kosong/salah | Isi di `.env`, lalu restart server. |
| Upload PDF ditolak | File bukan PDF, ekstensi palsu, atau lebih dari 5 MB | Periksa format dan ukuran; batas dapat diubah lewat `UPLOAD_MAX_MB`. |
| PDF hilang setelah materi dihapus | Normal: file fisik ikut dibersihkan | Gunakan `npm run uploads:prune -- --dry` untuk memeriksa file yatim. |
| `http://localhost/ocean/` tidak redirect | `mod_rewrite` nonaktif | Buka langsung `http://localhost:3001`. |
| Class Tailwind baru tidak muncul | Build CSS belum dijalankan | `npm run build` atau `npm run css:watch`. |

---

## Lisensi

MIT.
