# Deploy ke Railway

Panduan ini menghubungkan repository GitHub ke Railway sehingga setiap `git push`
memicu build dan deploy otomatis. Konfigurasi build dan healthcheck sudah
tersedia di `railway.json` pada root proyek.

## 1. Kenapa butuh repository baru

Repository `archive` menyimpan proyek di dalam folder `ocean/`. Railway membaca
`package.json` dari root repository, sehingga struktur itu tidak bisa langsung
dipakai. Buat repository khusus dengan isi folder proyek sebagai root.

Langkah di folder `C:\xampp\htdocs\ocean`:

```powershell
git remote add origin https://github.com/<username>/oceanstudy.git
git branch -M main
git push -u origin main
```

Repository harus memuat `package.json`, `package-lock.json`, `src/`, `views/`,
`public/`, `db/`, dan `railway.json` di root. Berkas `.env`, `node_modules/`,
`backups/`, dan PDF upload tidak ikut karena sudah masuk `.gitignore`.

## 2. Membuat project Railway

1. Buka https://railway.com dan pilih **New Project**.
2. Pilih **Deploy from GitHub repo**, lalu pilih repository `oceanstudy`.
3. Railway membuat satu service aplikasi dan langsung menjalankan build pertama.
   Build boleh gagal dulu karena database belum ada.
4. Pada project yang sama pilih **+ New** lalu **Database** lalu **MySQL**.
   Tunggu hingga status MySQL aktif.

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

Setiap perubahan mengikuti alur yang sama:

```powershell
git add .
git commit -m "feat: deskripsi perubahan"
git push
```

Railway mendeteksi push, menjalankan `npm ci`, `npm run build` (Tailwind),
lalu `node src/server.js`. Healthcheck `/healthz` harus lulus agar deploy
dianggap sukses.

## 9. Batasan yang perlu diingat

- **Satu instance** disarankan karena Socket.IO memakai adaptor memori. Bila
  menaikkan jumlah replika, tambahkan sticky session dan adaptor Redis.
- **Ukuran PDF** dibatasi `UPLOAD_MAX_MB`, default 5 MB. Volume Railway
  berkapasitas sesuai paket.
- **Build CSS** wajib ikut ter-build. `railway.json` sudah menjalankan
  `npm run build`; jangan hapus perintah itu.
- **Rollback** dilakukan dari tab **Deployments**, pilih deploy sebelumnya lalu
  **Redeploy**.