# OceanStudy

Ruang belajar kolaboratif untuk mahasiswa: **materi kurasi dosen**, **kuis adaptif**, dan **partner belajar** dengan ruang diskusi realtime. Dibangun sebagai aplikasi Node.js + Express + MySQL, dirender di server dengan EJS dan Tailwind CSS.

Demo resmi berjalan di **http://localhost:3000** (panel admin di **/admin**).

---

## Fitur utama

**Untuk mahasiswa**

- Identitas singkat tanpa registrasi: nama, fakultas, prodi, semester.
- Perpustakaan materi dengan filter bertingkat (fakultas → prodi → semester → mata kuliah → pertemuan) dan pencarian.
- Halaman materi: cheat sheet 5 menit, modul lengkap ber-Markdown, unduhan lampiran.
- Kuis adaptif 3/5/10 soal sesuai level (pemula, menengah, lanjut) dan fokus belajar.
- Hasil kuis dengan skor, pembahasan, dan rekomendasi bagian yang perlu dibaca ulang.
- Partner belajar: pencarian berbasis mata kuliah/materi, tawaran partner, lalu ruang chat realtime.
- Halaman sesi: lanjutkan kuis yang belum selesai dan ruang belajar yang masih aktif.

**Untuk admin**

- Login dengan satu kata sandi (`ADMIN_PASSWORD`) + rate limit + CSRF + sesi berbatas waktu.
- Dashboard ringkas: jumlah materi, mata kuliah, mahasiswa, ruang aktif, kuis berjalan/hari ini.
- CRUD materi: pencarian, filter mata kuliah, paginasi, validasi, konfirmasi hapus.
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
| Utilitas | marked + sanitize-html, pdfkit (seeding), compression, helmet |

---

## Menjalankan aplikasi

### 1. Prasyarat

- Node.js 20 atau lebih baru.
- MySQL dari XAMPP sudah berjalan.
- Port **3000** bebas.

### 2. Pasang dependensi

```bash
npm install
```

### 3. Siapkan konfigurasi

Salin `.env.example` menjadi `.env`, lalu sesuaikan:

```ini
PORT=3000
APP_URL=http://localhost:3000
NODE_ENV=development

DB_HOST=127.0.0.1
DB_PORT=3306
DB_NAME=oceanstudy_app
DB_USER=root
DB_PASS=

SESSION_SECRET=ganti-dengan-string-acak-panjang

ADMIN_PASSWORD=ganti-dengan-sandi-kuat
ADMIN_SESSION_TTL_MINUTES=120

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

Buka **http://localhost:3000**. Panel admin: **http://localhost:3000/admin**.

> `http://localhost/ocean/` akan mengarahkan ke `http://localhost:3000` melalui `.htaccess`. Jika port demo diubah, sesuaikan juga berkas itu.

---

## Akun demo

- **Mahasiswa**: tidak perlu akun. Isi identitas di halaman awal.
- **Admin**: `ADMIN_PASSWORD` dari `.env` (sandi yang Anda tetapkan sendiri; nilai di `.env.example` hanya placeholder).

Ganti kata sandi sebelum menampilkan aplikasi ke publik.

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
| `npm test` | Smoke test end-to-end (server harus sudah hidup). |
| `npm run visual` | Screenshot alur utama desktop/mobile dengan Chrome. |
| `npm run publish` | Salin folder `ocean/` ke repo archive lalu commit dan push. |

**Penting:** setiap kali menambah atau mengubah class Tailwind di `views/` atau `public/js/`, jalankan `npm run build`. Tanpa itu class baru tidak ada di `public/css/app.css`.

---

## Publikasi ke repo archive

Repo `archive` menyimpan proyek ini sebagai satu folder. Push hanya menyentuh folder `ocean/` — berkas di luar folder itu tidak pernah ikut.

```powershell
npm run publish
npm run publish -- "pesan commit kustom"
```

Cara kerjanya:

1. Menyalin folder proyek ini ke `~/archive-repo/ocean` (dibuat otomatis dengan `git clone` pada pemakaian pertama).
2. Menyalin **tanpa** `.env`, `node_modules/`, `backups/`, berkas `.log`, dan PDF hasil generate.
3. Melakukan commit dan push ke branch `main` di `https://github.com/rayysss/archive.git`.

Lokasi salinan bisa diubah lewat variabel `OCEAN_ARCHIVE_DIR`, dan branch lewat `OCEAN_ARCHIVE_BRANCH`. Jika push ditolak karena riwayat remote berubah, jalankan `git -C ~/archive-repo pull --rebase` lalu ulangi.

---

## Struktur proyek

```text
ocean/
├─ src/
│  ├─ server.js              # HTTP + Socket.IO + startup checks
│  ├─ app.js                 # wiring Express (route, session, error handler)
│  ├─ config.js              # env, konstanta kuis, peringatan konfigurasi
│  ├─ db.js                  # pool MySQL + helper query/transaction
│  ├─ socket.js              # event ruang belajar & chat
│  ├─ routes/                # pages.js, api.js, admin.js
│  ├─ controllers/           # pages.js, api.js, admin.js
│  ├─ services/              # catalog, quiz, quizzes, matching, rooms, materials, courses
│  ├─ middleware/            # context, auth (admin), errors
│  ├─ validators/            # material, course
│  ├─ lib/                   # errors, format, logger, markdown, parse, render, session
│  ├─ scripts/               # initDb.js, seedData.js
│  └─ styles/tailwind.css    # sumber CSS
├─ views/
│  ├─ layout.ejs             # layout mahasiswa
│  ├─ layout-admin.ejs       # layout panel admin
│  ├─ partials/              # header, flash, mobile-nav
│  ├─ pages/                 # welcome, menu, materials, material, kuis, partner, room, sesi, error
│  └─ admin/                 # login, dashboard, materials/, courses/
├─ public/
│  ├─ css/app.css            # hasil build Tailwind
│  ├─ js/                    # app.js, identity, materials, quiz, partner, room, admin
│  └─ files/                 # lampiran PDF hasil seeding
├─ db/schema.sql             # satu sumber skema database
├─ tests/smoke.mjs           # smoke test end-to-end
├─ tools/visual-check.mjs    # pemeriksaan visual dengan Playwright
├─ backups/                  # dump database lokal (tidak masuk git)
├─ .env.example
└─ package.json
```

Aplikasi PHP lama dan demo HTML lama **diarsipkan di luar proyek** pada `C:\xampp\htdocs\_ocean_legacy\php-app`. Tidak ada bagian Node yang bergantung padanya.

---

## Alur demo yang disarankan (5 menit)

1. Buka `/` — isi identitas singkat, perhatikan dropdown fakultas/prodi saling terhubung.
2. Masuk ke `/materials` — coba filter dan pencarian, lalu buka satu materi.
3. Dari materi, mulai kuis 3 soal, jawab semua, dan tunjukkan halaman hasil.
4. Buka `/partner` — cari partner untuk materi yang sama, setujui tawaran, lalu kirim satu pesan chat.
5. Buka `/sessions` — tunjukkan sesi yang bisa dilanjutkan.
6. Buka `/admin` — login, tambah mata kuliah, tambah materi, edit, lalu coba hapus data yang masih dipakai untuk menunjukkan pesan error yang manusiawi.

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
- Semua POST memakai CSRF token (form admin dan fetch API).
- Markdown disanitasi sebelum dirender; tautan eksternal memakai `rel="noopener noreferrer"`.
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
| `Port 3000 sudah dipakai` | Proses Node lain masih hidup | Hentikan proses lama atau ubah `PORT`. |
| Tampilan polos tanpa style | CSS belum dibuild | Jalankan `npm run build`. |
| Login admin menolak | `ADMIN_PASSWORD` kosong/salah | Isi di `.env`, lalu restart server. |
| `http://localhost/ocean/` tidak redirect | `mod_rewrite` nonaktif | Buka langsung `http://localhost:3000`. |
| Class Tailwind baru tidak muncul | Build CSS belum dijalankan | `npm run build` atau `npm run css:watch`. |

---

## Lisensi

MIT.