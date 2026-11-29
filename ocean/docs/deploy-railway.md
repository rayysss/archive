# Deploy ke Railway dari repo archive

Panduan ini menghubungkan repository `rayysss/archive` ke Railway dengan
**Root Directory** diarahkan ke `ocean`. Tidak perlu repository tambahan.
Setiap `npm run publish` memicu build dan deploy otomatis.

Konfigurasi build dan healthcheck sudah tersedia di `railway.json` pada folder
proyek, sehingga ikut terbaca setelah root directory diarahkan ke `ocean`.

## 1. Cara archive dipakai sebagai sumber deploy

Repository `archive` menyimpan proyek di dalam folder `ocean/`, sedangkan
`package.json` dan `railway.json` berada di dalam folder itu. Railway mendukung
pengaturan Root Directory per service, jadi folder `ocean` bisa dijadikan akar
build tanpa memindahkan berkas.

Konsekuensi yang perlu diketahui:

- Setiap commit ke branch `main` archive memicu redeploy, termasuk perubahan
  pada proyek lain di repository yang sama.
- Folder `ocean` harus tetap memuat `package.json`, `package-lock.json`,
  `railway.json`, `src/`, `views/`, `public/`, dan `db/`.
- `.env`, `node_modules/`, `backups/`, dan PDF upload tidak pernah ada di
  repository karena sudah masuk `.gitignore` dan filter `npm run publish`.

## 2. Membuat project Railway

1. Buka https://railway.com dan pilih **New Project**.
2. Pilih **Deploy from GitHub repo**, lalu pilih `rayysss/archive`.
3. Buka service yang terbentuk, masuk **Settings**, bagian **Source**, isi
   **Root Directory** dengan `ocean`, lalu simpan. Railway akan memulai build
   ulang dengan folder itu sebagai akar.
4. Pada project yang sama pilih **+ New**, **Database**, **MySQL**. Tunggu
   hingga MySQL aktif.

Build pertama boleh gagal karena database dan variabel belum siap.

## 3. Mengisi variabel service aplikasi

Buka service aplikasi, tab **Variables**, lalu tambahkan:

| Variabel | Nilai | Catatan |
|---|---|---|
| `DATABASE_URL` | `${{MySQL.MYSQL_URL}}` | Referensi variabel MySQL. Bisa juga memakai `MYSQL_URL`. |
| `NODE_ENV` | `production` | Mengaktifkan cookie secure dan cache statis. |
| `SESSION_SECRET` | hasil `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` | Minimal 32 karakter. Tanpa ini sesi hilang setiap restart. |
| `ADMIN_PASSWORD` | sandi panel admin | Kosong berarti `/admin` nonaktif. |
| `DEMO_SEED_TOKEN` | `123456` | Token awal akun hasil seed. |
| `UPLOAD_DIR` | `/data/uploads` | Harus sama dengan mount volume pada langkah 4. |
| `TZ` | `Asia/Jakarta` | Zona waktu log dan tanggal. |
| `LOG_LEVEL` | `info` | `debug` hanya untuk investigasi. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | sesuai penyedia email | Bila kosong, tautan reset token dicetak ke log deploy. |
| `APP_URL` | `https://${{RAILWAY_PUBLIC_DOMAIN}}` | Boleh dikosongkan karena `RAILWAY_PUBLIC_DOMAIN` dibaca otomatis. |

Catatan koneksi: `MYSQL_URL` memakai jaringan internal Railway sehingga tidak
butuh SSL. Bila memakai `MYSQL_PUBLIC_URL`, tambahkan `DB_SSL=true`.

## 4. Menambahkan volume untuk PDF

1. Buka service aplikasi, tab **Settings**, bagian **Volumes**.
2. Pilih **Add Volume**, mount path `/data`, lalu simpan.
3. Pastikan `UPLOAD_DIR=/data/uploads` sudah diisi. Aplikasi membuat subfolder
   itu otomatis saat upload pertama.

Tanpa volume, PDF yang diunggah akan hilang setiap kali redeploy karena
filesystem container bersifat sementara.

## 5. Domain dan port

1. Tab **Settings**, bagian **Networking**, pilih **Generate Domain**.
2. Pastikan service listen pada `PORT` yang diberikan Railway. `src/server.js`
   sudah membaca `process.env.PORT` sehingga tidak perlu diubah.

## 6. Menjalankan skema database

Skema harus dibuat sekali sebelum aplikasi bisa dipakai. Pilih salah satu cara.

**Cara A: pre-deploy command (disarankan)**

Pada tab **Settings**, bagian **Deploy**, isi **Pre-deploy Command** dengan:

```bash
npm run db:deploy
```

Perintah ini berjalan setiap deploy, hanya membuat tabel yang belum ada, dan
tidak pernah menghapus data. Untuk mengisi data demo pada deploy pertama,
pakai `npm run db:deploy -- --seed` lalu kembalikan ke `npm run db:deploy`
setelah data masuk.

**Cara B: dari komputer lokal dengan Railway CLI**

```powershell
npm i -g @railway/cli
railway login
railway link
railway run npm run db:deploy -- --seed
```

`railway run` menjalankan perintah lokal memakai variabel environment service di
Railway, sehingga koneksi langsung ke MySQL Railway.

Perintah yang tidak boleh dipakai di produksi: `npm run db:reset`, karena
menghapus seluruh database.

## 7. Verifikasi

1. Buka `https://<domain>/healthz`. Respons yang benar:
   `{"ok":true,"service":"oceanstudy"}` dengan status 200.
2. Buka halaman utama, login dengan akun demo dan token `123456`.
3. Unggah satu PDF dari panel admin, lalu lakukan **Redeploy**. Buka kembali
   PDF tersebut. Bila masih bisa dibuka, volume sudah benar.
4. Cek log deploy: tidak boleh ada peringatan `UPLOAD_DIR belum diset` atau
   `SESSION_SECRET tidak diset`.

## 8. Alur kerja setelah aktif

Satu perintah menjadi jalur publikasi, dari lokal sampai hosting:

```powershell
git add .
git commit -m "feat: deskripsi perubahan"
npm run publish
```

`npm run publish` menyalin proyek ke `archive/ocean`, melakukan commit, lalu
push. Railway mendeteksi push tersebut, menjalankan `npm ci`,
`npm run build` (Tailwind), lalu `node src/server.js`. Healthcheck `/healthz`
harus lulus agar deploy dianggap sukses.

Folder lokal tidak memiliki remote langsung ke archive. Jangan tambahkan remote
`origin` yang menunjuk ke archive, karena riwayat lokal dan struktur
repository berbeda.

## 9. Batasan yang perlu diingat

- **Kredit uji terbatas**. Railway memberi kredit percobaan dengan masa pakai
  terbatas. Pantau pemakaian di tab **Usage**; bila kredit habis, service
  berhenti sampai ditingkatkan atau dipindahkan.
- **Satu instance** disarankan karena Socket.IO memakai adaptor memori. Bila
  menaikkan jumlah replika, tambahkan sticky session dan adaptor Redis.
- **Repository bersama**. Commit apa pun di `archive` memicu redeploy. Bila
  mulai mengganggu, pindahkan proyek ke repository khusus dan ubah sumber
  service di Railway.
- **Ukuran PDF** dibatasi `UPLOAD_MAX_MB`, default 5 MB.
- **Build CSS** wajib ikut ter-build. `railway.json` sudah menjalankan
  `npm run build`; jangan hapus perintah itu.
- **Rollback** dilakukan dari tab **Deployments**, pilih deploy sebelumnya lalu
  **Redeploy**.