# Archive

Kumpulan proyek dalam satu repositori, masing-masing disimpan pada foldernya sendiri.

| Folder | Proyek | Stack |
|---|---|---|
| [`ocean/`](./ocean) | OceanStudy — materi dosen, kuis adaptif, dan partner belajar | Node.js, Express, EJS, MySQL, Socket.IO, Tailwind CSS |

## Menjalankan proyek `ocean`

```bash
cd ocean
npm install
cp .env.example .env      # lalu isi DB_* dan ADMIN_PASSWORD
npm run db:init
npm run demo
```

Buka `http://localhost:3000`. Detail lengkap ada di [`ocean/README.md`](./ocean/README.md).

## Catatan

- Berkas `.env`, `node_modules/`, `backups/`, dan lampiran PDF hasil generate tidak disimpan di repositori.
- Setiap proyek berdiri sendiri; dependensi dipasang di dalam foldernya masing-masing.