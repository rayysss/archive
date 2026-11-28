/**
 * Data awal OceanStudy.
 * Dipakai oleh src/scripts/initDb.js. Materi sengaja ditulis sebagai markdown
 * agar bisa dirender ke mode baca bersih dan dijadikan konteks kuis.
 */

export const courses = [
  { id: 1, faculty: 'Fakultas Teknik', major: 'Teknik Industri', semester: 1, code: 'TI101', name: 'Pengantar Teknik Industri', lecturer: 'Dr. Arif Wibowo, M.T.' },
  { id: 2, faculty: 'Fakultas Teknik', major: 'Teknik Industri', semester: 2, code: 'TI201', name: 'Statistika Industri', lecturer: 'Dr. Sri Rahayu, M.Si.' },
  { id: 3, faculty: 'Fakultas Teknik', major: 'Teknik Industri', semester: 3, code: 'TI301', name: 'Riset Operasi', lecturer: 'Ir. Bambang Setiawan, M.T.' },
  { id: 4, faculty: 'Fakultas Teknik', major: 'Teknik Industri', semester: 3, code: 'TI302', name: 'Perancangan Tata Letak Fasilitas', lecturer: 'Dr. Lestari Puspita, M.T.' },
  { id: 5, faculty: 'Fakultas Teknik', major: 'Teknik Industri', semester: 5, code: 'TI401', name: 'Manajemen Rantai Pasok', lecturer: 'Dr. Hendra Kusuma, M.M.' },
  { id: 6, faculty: 'Fakultas Teknik', major: 'Teknik Informatika', semester: 2, code: 'IF201', name: 'Algoritma dan Struktur Data', lecturer: 'Dr. Bayu Prakoso, M.Kom.' },
  { id: 7, faculty: 'Fakultas Teknik', major: 'Teknik Informatika', semester: 3, code: 'IF301', name: 'Basis Data', lecturer: 'Dr. Retno Wulandari, M.Kom.' },
  { id: 8, faculty: 'Fakultas Teknik', major: 'Teknik Informatika', semester: 4, code: 'IF302', name: 'Jaringan Komputer', lecturer: 'Ir. Dimas Saputra, M.T.' },
  { id: 9, faculty: 'Fakultas Teknik', major: 'Teknik Informatika', semester: 4, code: 'IF401', name: 'Pemrograman Web', lecturer: 'Arief Nugroho, M.Kom.' },
  { id: 10, faculty: 'Fakultas Teknik', major: 'Teknik Informatika', semester: 5, code: 'IF501', name: 'Kecerdasan Buatan', lecturer: 'Dr. Maya Kartika, M.Kom.' },
  { id: 11, faculty: 'Fakultas Sains dan Teknologi', major: 'Sistem Informasi', semester: 3, code: 'SI301', name: 'Analisis dan Desain Sistem', lecturer: 'Dr. Fajar Ramadhan, M.Kom.' },
  { id: 12, faculty: 'Fakultas Sains dan Teknologi', major: 'Statistika', semester: 4, code: 'ST301', name: 'Analisis Regresi', lecturer: 'Dr. Ratna Dewi, M.Si.' },
  { id: 13, faculty: 'Fakultas Ekonomi dan Bisnis', major: 'Manajemen', semester: 3, code: 'MJ301', name: 'Manajemen Keuangan', lecturer: 'Prof. Sri Handayani, M.M.' },
  { id: 14, faculty: 'Fakultas Sains dan Teknologi', major: 'Sistem Informasi', semester: 5, code: 'SI401', name: 'Manajemen Proyek TI', lecturer: 'Dr. Andi Prasetyo, M.T.' },
  { id: 15, faculty: 'Fakultas Ekonomi dan Bisnis', major: 'Manajemen', semester: 4, code: 'MJ401', name: 'Manajemen Pemasaran', lecturer: 'Dr. Putri Anindita, M.M.' },
];

const material = (courseCode, meeting, title, cheat, full) => ({
  courseCode,
  meeting,
  title,
  cheatSheet: cheat.trim(),
  fullContent: full.trim(),
});

export const materials = [
  material('IF201', 7, 'Binary Search Tree dan Operasi Dasarnya', `
## Konsep Kunci
- **Binary Search Tree (BST)** — pohon biner dengan seluruh nilai di subtree kiri lebih kecil dari akar, dan subtree kanan lebih besar dari akar.
- **Traversal inorder** — mengunjungi kiri, akar, lalu kanan sehingga menghasilkan urutan data menaik.
- **Pencarian BST** — bandingkan kunci dengan akar, lalu turun ke kiri bila lebih kecil atau ke kanan bila lebih besar.
- **Kompleksitas rata-rata** — O(log n) pada pohon seimbang, tetapi dapat memburuk menjadi O(n) bila pohon menjadi rantai.
- **Penghapusan dua anak** — ganti simpul dengan penerus inorder, yaitu nilai terkecil pada subtree kanan.
- **Keseimbangan** — BST biasa tidak menjamin tinggi seimbang sehingga diperlukan AVL atau Red-Black Tree.

## Rumus & Sintaks
    tinggi minimum = ceil(log2(n + 1))
    tinggi maksimum = n

## Wajib Hafal
- Urutan inorder BST selalu terurut menaik.
- Operasi utama: insert, search, delete, traversal.
- Kasus hapus: daun, satu anak, dua anak.
`, `
## Mengapa BST Penting
BST menyimpan data sekaligus menjaga aturan pengurutan. Aturan ini membuat pencarian tidak perlu memeriksa seluruh simpul: setiap perbandingan memangkas satu subtree. Pada pohon yang seimbang, tinggi pohon tumbuh logaritmik terhadap jumlah simpul, sehingga pencarian, penyisipan, dan penghapusan berjalan efisien.

## Operasi Inti
### Pencarian
Mulai dari akar. Jika kunci sama, data ditemukan. Jika kunci lebih kecil, lanjut ke anak kiri; jika lebih besar, lanjut ke anak kanan. Pencarian berhenti ketika simpul kosong, yang berarti data tidak ada.

### Penyisipan
Lakukan pencarian posisi terlebih dahulu. Simpul baru selalu menjadi daun pada posisi pertama yang kosong. Urutan penyisipan menentukan bentuk pohon, sehingga data yang masuk terurut dapat menghasilkan pohon rantai.

### Penghapusan
Ada tiga kasus. Simpul daun dihapus langsung. Simpul dengan satu anak digantikan oleh anaknya. Simpul dengan dua anak digantikan oleh penerus inorder agar sifat BST tetap terjaga.

## Contoh Kasus
Sisipkan 50, 30, 70, 20, 40, 60, 80. Akar adalah 50. Nilai 30 dan 70 menjadi anak kiri dan kanan. Traversal inorder menghasilkan 20, 30, 40, 50, 60, 70, 80.

## Catatan Ujian
Perhatikan perbedaan antara pohon biner biasa dan BST. Pertanyaan analisis biasanya meminta konsekuensi pohon tidak seimbang: kompleksitas memburuk dan solusinya adalah rotasi pada pohon self-balancing.
`),

  material('IF301', 5, 'Normalisasi 3NF: Konsep, Langkah, dan Studi Kasus', `
## Konsep Kunci
- **Normalisasi** — proses mengorganisasi atribut ke tabel berelasi untuk mengurangi redundansi dan menjaga konsistensi.
- **1NF** — setiap kolom bersifat atomik dan tidak menyimpan kelompok nilai berulang.
- **2NF** — sudah 1NF dan tidak ada atribut non-kunci yang bergantung pada sebagian kunci komposit.
- **3NF** — sudah 2NF dan tidak ada ketergantungan transitif antar-atribut non-kunci.
- **Ketergantungan fungsional** — X menentukan Y bila setiap nilai X selalu berpasangan dengan satu nilai Y.
- **Anomali** — masalah insert, update, atau delete akibat struktur tabel yang tidak normal.

## Rumus & Sintaks
    X -> Y   artinya atribut X menentukan atribut Y
    Kunci kandidat -> seluruh atribut non-kunci

## Wajib Hafal
- 1NF: atomik.
- 2NF: bergantung penuh pada kunci utama.
- 3NF: tidak ada ketergantungan transitif.
`, `
## Tujuan Normalisasi
Normalisasi bukan sekadar memecah tabel. Tujuannya adalah menghilangkan redundansi yang memicu anomali. Ketika satu fakta disimpan berulang di banyak baris, perubahan data harus dilakukan di semua tempat. Jika terlewat, muncul data yang saling bertentangan.

## Tahapan
### Bentuk Normal Pertama
Pastikan setiap sel hanya berisi satu nilai. Kolom seperti daftar nomor telepon yang dipisahkan koma melanggar 1NF. Pecah menjadi baris terpisah atau tabel relasi baru.

### Bentuk Normal Kedua
Periksa tabel dengan kunci komposit. Setiap atribut non-kunci harus bergantung pada seluruh kunci, bukan hanya salah satu bagiannya. Contoh: pada tabel (mahasiswa_id, mata_kuliah_id), nama mahasiswa hanya bergantung pada mahasiswa_id sehingga melanggar 2NF.

### Bentuk Normal Ketiga
Hilangkan ketergantungan transitif. Jika A menentukan B dan B menentukan C, maka C tidak boleh bergantung pada A melalui B di tabel yang sama. Pindahkan C ke tabel yang dikendalikan oleh B.

## Studi Kasus
Tabel nilai berisi nim, nama, kode_mk, nama_mk, dosen, dan nilai. Nama mahasiswa bergantung pada nim, sedangkan nama_mk dan dosen bergantung pada kode_mk. Solusinya adalah memisahkan tabel mahasiswa, mata kuliah, dan nilai.

## Catatan Ujian
Denormalisasi diperbolehkan untuk kebutuhan performa, tetapi harus disertai alasan dan mekanisme konsistensi. Jangan menjawab bahwa 3NF selalu wajib tanpa mempertimbangkan konteks.
`),

  material('IF301', 6, 'SQL JOIN dan Relasi Antar Tabel', `
## Konsep Kunci
- **INNER JOIN** — hanya mengembalikan baris yang memiliki pasangan di kedua tabel.
- **LEFT JOIN** — mengembalikan seluruh baris tabel kiri, dengan nilai NULL bila tidak ada pasangan di kanan.
- **RIGHT JOIN** — kebalikan LEFT JOIN, mempertahankan seluruh baris tabel kanan.
- **FULL OUTER JOIN** — tidak tersedia langsung di MySQL dan disimulasikan dengan UNION antara LEFT dan RIGHT JOIN.
- **Kartesian product** — hasil perkalian seluruh baris yang muncul bila kondisi relasi ON dihilangkan.
- **Filter di WHERE** — pada LEFT JOIN, filter kolom kanan di WHERE dapat membuang baris tanpa pasangan.

## Rumus & Sintaks
    SELECT m.title, c.course_name
    FROM materials m
    INNER JOIN courses c ON c.id = m.course_id;

## Wajib Hafal
- Kondisi relasi ditulis di ON.
- Filter nilai biasanya di WHERE.
- LEFT JOIN + WHERE kolom kanan IS NULL mencari baris tanpa pasangan.
`, `
## Cara Kerja JOIN
JOIN menggabungkan baris dari dua tabel berdasarkan ekspresi relasi. Basis data membentuk pasangan baris yang memenuhi kondisi ON, lalu mengembalikan kolom yang dipilih. Tanpa kondisi ON, setiap baris kiri dipasangkan dengan setiap baris kanan sehingga muncul kartesian product.

## Jenis JOIN
### INNER JOIN
Paling umum dipakai untuk data yang pasti memiliki relasi. Baris tanpa pasangan tidak muncul.

### LEFT JOIN
Dipakai ketika tabel kiri adalah entitas utama. Contoh: menampilkan semua mata kuliah beserta jumlah materi, termasuk mata kuliah yang belum memiliki materi. Count pada kolom kanan akan bernilai nol setelah penanganan NULL.

### Simulasi FULL JOIN
MySQL tidak memiliki FULL OUTER JOIN. Gabungkan LEFT JOIN dan RIGHT JOIN dengan UNION. Pastikan kolom yang dipilih memiliki urutan dan tipe yang sama.

## Jebakan Umum
Menaruh kondisi tabel kanan di WHERE setelah LEFT JOIN membuat baris NULL tersaring, sehingga hasilnya menyerupai INNER JOIN. Pindahkan kondisi tersebut ke ON bila ingin mempertahankan baris kiri.

## Catatan Ujian
Selalu sebutkan tabel, alias, kondisi relasi, dan filter secara terpisah. Untuk soal performa, sebutkan indeks pada kolom relasi.
`),

  material('IF302', 4, 'Subnetting VLSM untuk Jaringan Kampus', `
## Konsep Kunci
- **VLSM** — Variable Length Subnet Mask, pembagian jaringan dengan panjang prefix berbeda sesuai kebutuhan host.
- **Prefix length** — jumlah bit network; semakin besar prefix, semakin kecil jumlah host.
- **Jumlah host usable** — 2^(32 - prefix) - 2, karena network dan broadcast tidak dipakai host.
- **Block size** — 2^(32 - prefix), menentukan jarak antar-subnet.
- **Urutan alokasi** — kebutuhan host terbesar dialokasikan lebih dulu agar sisa ruang tidak terbuang.
- **Network dan broadcast** — alamat pertama dan terakhir pada setiap subnet.

## Rumus & Sintaks
    host usable = 2^(32 - prefix) - 2
    block size  = 2^(32 - prefix)
    contoh /27 = 32 alamat, 30 host usable

## Wajib Hafal
- /24 = 256 alamat.
- /27 = 32 alamat, 30 host.
- /30 = 4 alamat, 2 host.
`, `
## Masalah yang Diselesaikan VLSM
Jika satu jaringan dibagi menjadi subnet berukuran sama, subnet kecil akan menyisakan banyak alamat tidak terpakai, sedangkan subnet besar kekurangan alamat. VLSM memungkinkan setiap segmen memperoleh ukuran yang sesuai.

## Langkah Perancangan
1. Daftarkan kebutuhan host setiap segmen.
2. Urutkan dari kebutuhan terbesar ke terkecil.
3. Pilih prefix terkecil yang masih memenuhi kebutuhan host.
4. Alokasikan blok secara berurutan tanpa tumpang tindih.
5. Catat network, rentang host, dan broadcast setiap subnet.

## Contoh
Jaringan 192.168.10.0/24 dibagi untuk 100 host, 50 host, dan 20 host. Segmen 100 host memakai /25 dengan 128 alamat. Sisa ruang 192.168.10.128/25 dibagi lagi: 50 host memakai /26 dengan 64 alamat, lalu 20 host memakai /27 dengan 32 alamat.

## Kesalahan Umum
Mengabaikan kebutuhan network dan broadcast membuat jumlah host kurang. Alokasi tanpa urutan dari besar ke kecil dapat menyebabkan fragmentasi sehingga subnet berikutnya tidak muat.

## Catatan Ujian
Tuliskan perhitungan prefix secara eksplisit. Soal sering meminta alamat network, rentang usable, dan broadcast untuk beberapa segmen sekaligus.
`),

  material('IF401', 3, 'Layout Responsif dengan Flexbox', `
## Konsep Kunci
- **Flex container** — elemen dengan display flex yang mengatur anak-anaknya sepanjang satu sumbu.
- **Main axis** — sumbu utama yang ditentukan oleh flex-direction.
- **Cross axis** — sumbu tegak lurus terhadap main axis.
- **justify-content** — mengatur distribusi anak sepanjang main axis.
- **align-items** — mengatur perataan anak sepanjang cross axis.
- **flex-wrap** — mengizinkan anak turun ke baris baru ketika ruang tidak cukup.
- **Mobile-first** — menulis gaya dasar untuk layar kecil lalu menambahkan media query min-width.

## Rumus & Sintaks
    .container {
        display: flex;
        flex-wrap: wrap;
        gap: 16px;
        justify-content: space-between;
        align-items: center;
    }

## Wajib Hafal
- flex-direction menentukan arah main axis.
- gap lebih rapi daripada margin antar-item.
- Gunakan min-width pada media query untuk pendekatan mobile-first.
`, `
## Dasar Flexbox
Flexbox dirancang untuk distribusi ruang satu dimensi. Dengan display flex, anak-anak container menjadi flex item dan dapat tumbuh, menyusut, serta disejajarkan tanpa float.

## Properti Penting
### justify-content
Nilai yang sering dipakai adalah flex-start, center, space-between, dan space-around. Properti ini bekerja pada main axis, sehingga efeknya berubah bila flex-direction diubah menjadi column.

### align-items
Mengatur perataan pada cross axis. Nilai stretch membuat item mengisi tinggi container, sedangkan center membuat item berada di tengah.

### flex-wrap
Secara default flex tidak membungkus item. Tambahkan flex-wrap wrap agar item berpindah baris pada layar sempit.

## Pola Responsif
Gunakan satu kolom pada layar kecil, lalu dua atau tiga kolom pada layar lebih besar. Hindari lebar tetap yang lebih besar dari viewport. Uji pada 360px dan 1440px untuk memastikan tidak ada overflow horizontal.

## Catatan Ujian
Soal analisis biasanya menanyakan mengapa item tidak turun baris. Periksa flex-wrap, min-width anak, dan penggunaan white-space nowrap.
`),

  material('IF501', 4, 'Algoritma Pencarian A* dan Heuristik', `
## Konsep Kunci
- **A\*** — algoritma pencarian terbaik pertama yang mengevaluasi f(n) = g(n) + h(n).
- **g(n)** — biaya nyata dari simpul awal menuju simpul n.
- **h(n)** — estimasi biaya dari simpul n menuju tujuan.
- **Heuristik admissible** — tidak pernah melebih-lebihkan biaya sebenarnya menuju tujuan.
- **Open set** — simpul yang sudah ditemukan tetapi belum diekspansi.
- **Closed set** — simpul yang sudah diekspansi dan tidak perlu diperiksa kembali bila heuristik konsisten.
- **Manhattan distance** — heuristik umum pada grid yang hanya boleh bergerak horizontal dan vertikal.

## Rumus & Sintaks
    f(n) = g(n) + h(n)
    Manhattan = |x1 - x2| + |y1 - y2|

## Wajib Hafal
- A* optimal bila heuristik admissible.
- h(n) = 0 membuat A* setara Dijkstra.
- Heuristik terlalu besar merusak optimalitas.
`, `
## Ide Utama
A* menggabungkan biaya yang sudah dikeluarkan dengan estimasi biaya yang tersisa. Simpul dengan nilai f terkecil diproses lebih dulu. Dengan heuristik yang tepat, A* mengeksplorasi lebih sedikit simpul daripada Dijkstra tanpa kehilangan solusi optimal.

## Sifat Heuristik
Heuristik admissible tidak melebih-lebihkan biaya sebenarnya. Konsistensi lebih kuat: untuk setiap sisi, h(n) tidak boleh melebihi biaya langkah ditambah h(n+1). Heuristik yang konsisten membuat A* tidak perlu membuka kembali simpul pada closed set.

## Contoh Grid
Pada grid dengan halangan, g(n) adalah jumlah langkah dari awal. h(n) dihitung dengan Manhattan distance. Simpul yang menjauh dari tujuan tetap bisa dieksplorasi bila jalan langsung terhalang, tetapi nilainya lebih besar sehingga diproses belakangan.

## Catatan Ujian
Jelaskan mengapa A* lebih efisien daripada BFS pada ruang estado besar, lalu sebutkan syarat optimalitas. Hindari menyatakan heuristik apa pun selalu admissible.
`),

  material('TI201', 2, 'Distribusi Frekuensi dan Ukuran Pemusatan', `
## Konsep Kunci
- **Distribusi frekuensi** — tabel yang mengelompokkan data ke kelas interval beserta frekuensinya.
- **Aturan Sturges** — pedoman jumlah kelas k = 1 + 3,322 log10(n).
- **Panjang kelas** — rentang data dibagi jumlah kelas, lalu dibulatkan ke atas.
- **Mean data berkelompok** — jumlah (titik tengah x frekuensi) dibagi total frekuensi.
- **Median data berkelompok** — nilai pada kelas median dengan interpolasi frekuensi kumulatif.
- **Modus data berkelompok** — kelas dengan frekuensi tertinggi, dihitung dengan selisih frekuensi tetangga.

## Rumus & Sintaks
    k = 1 + 3,322 log10(n)
    panjang kelas = (max - min) / k
    mean = Σ(fi . xi) / Σfi

## Wajib Hafal
- Titik tengah kelas = (batas bawah + batas atas) / 2.
- Frekuensi kumulatif membantu menemukan kelas median.
- Modus adalah nilai yang paling sering muncul, bukan rata-rata.
`, `
## Menyusun Tabel Frekuensi
Tentukan nilai minimum dan maksimum, hitung rentang, tentukan jumlah kelas dengan aturan Sturges, lalu hitung panjang kelas. Kelas harus saling menutup tanpa celah dan biasanya memiliki panjang yang sama.

## Ukuran Pemusatan
### Mean
Mean data berkelompok menggunakan titik tengah setiap kelas. Mean sensitif terhadap nilai ekstrem, sehingga satu outlier dapat menggeser hasil cukup jauh.

### Median
Median lebih tahan terhadap outlier. Untuk data berkelompok, gunakan frekuensi kumulatif untuk menemukan kelas tempat median berada, lalu interpolasi.

### Modus
Modus menggambarkan nilai yang paling sering muncul. Pada data berkelompok, modus dihitung dari selisih frekuensi kelas modus dengan kelas sebelum dan sesudahnya.

## Contoh
Data 20 mahasiswa memiliki rentang 40. Sturges memberi k sekitar 5,3 sehingga dipakai 6 kelas. Panjang kelas 40/6 dibulatkan menjadi 7. Tabel yang rapi memudahkan perhitungan mean dan median.

## Catatan Ujian
Periksa pembulatan panjang kelas. Kesalahan kecil pada batas kelas dapat mengubah titik tengah dan seluruh perhitungan mean.
`),

  material('TI301', 3, 'Program Linear dengan Metode Simpleks', `
## Konsep Kunci
- **Program linear** — model optimasi dengan fungsi tujuan dan kendala yang semuanya linear.
- **Fungsi tujuan** — fungsi yang dimaksimalkan atau diminimalkan, misalnya Z = 3x + 2y.
- **Variabel slack** — variabel tambahan untuk mengubah kendala pertidaksamaan menjadi persamaan.
- **Tabel simpleks** — tabel iteratif berisi koefisien kendala, variabel dasar, dan baris tujuan.
- **Pivot** — operasi baris untuk memindahkan variabel masuk menggantikan variabel keluar.
- **Solusi optimal** — tercapai ketika baris tujuan tidak lagi memiliki koefisien negatif pada kasus maksimasi dengan bentuk Z - Cj.
- **Kendala binding** — kendala yang terpenuhi dengan tanda sama dengan pada solusi optimal.

## Rumus & Sintaks
    Maks Z = 3x + 2y
    Kendala: 2x + y <= 18; 2x + 3y <= 42; x,y >= 0
    Bentuk tabel: Z - 3x - 2y = 0

## Wajib Hafal
- Tambahkan slack pada setiap kendala <=.
- Pilih kolom pivot dengan koefisien negatif terbesar pada baris Z.
- Uji rasio terkecil untuk memilih baris pivot.
`, `
## Model dan Bentuk Standar
Program linear dimulai dari fungsi tujuan dan kendala. Bentuk standar menambahkan variabel slack agar kendala menjadi persamaan. Setiap slack mewakili kapasitas yang belum terpakai.

## Langkah Simpleks
1. Susun tabel awal dengan variabel dasar berupa slack.
2. Periksa baris tujuan. Jika masih ada koefisien negatif pada maksimasi, lanjutkan.
3. Pilih kolom dengan koefisien negatif terbesar sebagai variabel masuk.
4. Hitung rasio ruas kanan dibagi koefisien kolom untuk baris positif. Pilih rasio terkecil sebagai baris pivot.
5. Lakukan operasi baris sehingga kolom pivot menjadi basis.
6. Ulangi sampai tidak ada koefisien negatif pada baris tujuan.

## Contoh
Untuk Z = 3x + 2y dengan kendala 2x + y <= 18 dan 2x + 3y <= 42, iterasi pertama memilih x sebagai variabel masuk. Rasio membatasi x pada 9, lalu iterasi berikutnya memperbaiki nilai Z. Solusi optimal diperiksa dengan substitusi ke kedua kendala.

## Catatan Ujian
Tuliskan tabel dengan rapi dan tunjukkan operasi baris. Kesalahan tanda pada baris tujuan adalah penyebab umum jawaban salah.
`),

  material('TI302', 4, 'From-To Chart dan Activity Relationship Chart', `
## Konsep Kunci
- **From-To Chart** — matriks yang mencatat jumlah aliran material dari satu departemen ke departemen lain.
- **Activity Relationship Chart (ARC)** — diagram hubungan kualitatif antar-departemen berdasarkan derajat kedekatan.
- **Derajat A** — mutlak perlu berdekatan.
- **Derajat E** — sangat penting berdekatan.
- **Derajat X** — tidak boleh berdekatan.
- **Aliran material** — dasar kuantitatif untuk menilai biaya pemindahan.
- **Tujuan tata letak** — meminimalkan total biaya atau jarak pemindahan material.

## Rumus & Sintaks
    biaya = Σ (aliran_ij x jarak_ij x biaya_per_satuan)
    TCR = total closeness rating untuk menilai kedekatan

## Wajib Hafal
- From-To Chart bersifat kuantitatif.
- ARC bersifat kualitatif.
- A dan X adalah hubungan paling kuat, tetapi arahnya berlawanan.
`, `
## Peran Dua Alat
From-To Chart menjawab berapa banyak material yang bergerak antar-departemen. ARC menjawab seberapa penting dua departemen ditempatkan berdekatan. Keduanya saling melengkapi: angka aliran tidak selalu menangkap kebutuhan kedekatan seperti kebersihan, keamanan, atau komunikasi.

## Membaca From-To Chart
Baris menunjukkan asal dan kolom menunjukkan tujuan. Nilai sel adalah jumlah trip atau unit yang dipindahkan. Jumlahkan baris dan kolom untuk melihat departemen dengan beban aliran tertinggi. Departemen dengan aliran besar biasanya ditempatkan berdekatan.

## Membaca ARC
Setiap pasangan departemen diberi kode A, E, I, O, U, atau X. A berarti mutlak perlu, E sangat penting, I penting, O cukup, U tidak penting, dan X tidak diinginkan. Alasan hubungan ditulis di bawah kode, misalnya karena berbagi peralatan atau karena kontaminasi.

## Langkah Perancangan
Kumpulkan aliran dan hubungan kualitatif, susun matriks, tentukan departemen inti, lalu buat block layout awal. Perbaiki dengan mempertimbangkan luas area dan batasan bangunan.

## Catatan Ujian
Jelaskan kapan ARC lebih penting daripada From-To Chart. Contohnya area sterilisasi rumah sakit yang tidak boleh berdekatan meskipun aliran materialnya kecil.
`),

  material('SI301', 3, 'Use Case Diagram: Aktor, Relasi, dan Kesalahan Umum', `
## Konsep Kunci
- **Aktor** — pengguna atau sistem lain di luar batas sistem yang berinteraksi dengan sistem.
- **Use case** — tujuan fungsional yang ingin dicapai aktor.
- **Batas sistem** — kotak yang memisahkan sistem dari aktor dan lingkungannya.
- **Include** — relasi ke perilaku wajib yang selalu dipanggil oleh use case lain.
- **Extend** — relasi ke perilaku opsional atau kondisional.
- **Aktor primer** — aktor yang memulai use case untuk mencapai tujuan.
- **Kesalahan umum** — mencampur use case dengan urutan langkah internal.

## Rumus & Sintaks
    Aktor ---> (Use Case)
    (Use Case A) -. include .-> (Use Case B)
    (Use Case C) -. extend .-> (Use Case D)

## Wajib Hafal
- Use case menggambarkan tujuan, bukan langkah.
- Include selalu dijalankan, extend bersifat opsional.
- Aktor bisa berupa sistem lain, tidak selalu manusia.
`, `
## Fungsi Diagram
Use case diagram memberi gambaran ruang lingkup fungsional sistem. Diagram ini membantu menyepakati apa yang dilakukan sistem dan siapa yang memperoleh manfaat, tanpa masuk ke detail implementasi.

## Menyusun Diagram
Tentukan batas sistem, identifikasi aktor primer dan sekunder, daftarkan tujuan setiap aktor, lalu hubungkan aktor dengan use case. Gunakan include untuk perilaku yang selalu dibutuhkan dan extend untuk variasi opsional.

## Contoh
Pada sistem akademik, mahasiswa dapat melihat jadwal, mengisi KRS, dan melihat nilai. Dosen dapat memasukkan nilai. Bagian akademik dapat membuka atau menutup periode KRS. Verifikasi login dapat menjadi use case include pada beberapa use case utama.

## Kesalahan Umum
Menuliskan langkah seperti klik tombol atau isi form sebagai use case membuat diagram terlalu rinci. Urutan langkah sebaiknya digambarkan pada activity atau sequence diagram.

## Catatan Ujian
Jelaskan alasan pemilihan include atau extend. Arah panah extend menuju use case dasar, sedangkan include juga menuju use case yang dipanggil.
`),

  material('ST301', 4, 'Regresi Linear Sederhana: Estimasi dan Interpretasi', `
## Konsep Kunci
- **Regresi linear sederhana** — model hubungan linear antara satu variabel bebas X dan satu variabel terikat Y.
- **Intercept a** — nilai prediksi Y ketika X sama dengan nol.
- **Slope b** — perubahan rata-rata Y untuk setiap kenaikan satu unit X.
- **Koefisien determinasi R kuadrat** — proporsi variasi Y yang dijelaskan oleh X.
- **Koefisien korelasi r** — kekuatan dan arah hubungan linear, bernilai antara -1 dan 1.
- **Residual** — selisih antara nilai aktual dan nilai prediksi.
- **Asumsi klasik** — linearitas, independensi error, homoskedastisitas, dan normalitas error.

## Rumus & Sintaks
    Y = a + bX
    b = Σ((Xi - Xbar)(Yi - Ybar)) / Σ(Xi - Xbar)^2
    a = Ybar - b . Xbar
    R^2 = 1 - SSE/SST

## Wajib Hafal
- Slope positif berarti hubungan searah.
- R kuadrat mendekati 1 berarti model menjelaskan variasi dengan baik.
- Korelasi tidak membuktikan kausalitas.
`, `
## Model
Regresi linear sederhana mencari garis lurus yang paling dekat dengan sebaran data. Metode kuadrat terkecil meminimalkan jumlah kuadrat residual. Garis hasil estimasi dipakai untuk prediksi dan interpretasi arah hubungan.

## Estimasi Parameter
Slope mengukur perubahan Y per unit X. Intercept adalah nilai dasar ketika X nol, tetapi tidak selalu masuk akal secara substantif. Selalu periksa konteks sebelum menafsirkan intercept.

## Evaluasi Model
R kuadrat mengukur seberapa besar variasi Y dijelaskan model. Nilai tinggi tidak otomatis berarti model tepat: residual dapat berpola, data ekstrem dapat mendominasi, dan hubungan bisa palsu. Periksa plot residual dan signifikansi parameter.

## Contoh
Jika b = 2,5, setiap kenaikan satu unit X dikaitkan dengan kenaikan rata-rata 2,5 unit Y. Jika R kuadrat 0,81, sekitar 81 persen variasi Y dijelaskan oleh X pada sampel tersebut.

## Catatan Ujian
Bedakan R kuadrat dan r. Jangan menyimpulkan kausalitas dari korelasi. Sebutkan asumsi yang dilanggar bila residual membentuk pola.
`),

  material('MJ301', 3, 'Analisis Rasio Likuiditas untuk Kesehatan Keuangan', `
## Konsep Kunci
- **Likuiditas** — kemampuan perusahaan memenuhi kewajiban jangka pendek.
- **Current ratio** — aset lancar dibagi liabilitas jangka pendek.
- **Quick ratio** — aset lancar tanpa persediaan dibagi liabilitas jangka pendek.
- **Cash ratio** — kas dan setara kas dibagi liabilitas jangka pendek.
- **Rasio rendah** — menandakan risiko kesulitan membayar kewajiban jatuh tempo.
- **Rasio terlalu tinggi** — dapat berarti kas atau aset lancar menganggur dan kurang produktif.
- **Perbandingan industri** — interpretasi rasio harus dibandingkan dengan rata-rata sektor dan tren periode sebelumnya.

## Rumus & Sintaks
    current ratio = aset lancar / liabilitas jangka pendek
    quick ratio   = (aset lancar - persediaan) / liabilitas jangka pendek
    cash ratio    = (kas + setara kas) / liabilitas jangka pendek

## Wajib Hafal
- Quick ratio lebih konservatif daripada current ratio.
- Cash ratio paling ketat.
- Angka rasio tanpa konteks industri tidak cukup untuk menilai kesehatan perusahaan.
`, `
## Mengapa Likuiditas Penting
Perusahaan dapat untung besar tetapi tetap gagal membayar tagihan jika arus kas jangka pendek tidak cukup. Rasio likuiditas memberi gambaran cepat tentang kemampuan memenuhi kewajiban yang jatuh tempo dalam satu tahun.

## Tiga Rasio Utama
Current ratio membandingkan seluruh aset lancar dengan liabilitas jangka pendek. Quick ratio mengeluarkan persediaan karena persediaan belum tentu cepat terjual. Cash ratio hanya memakai kas dan setara kas sehingga paling ketat.

## Interpretasi
Nilai current ratio di bawah 1 menunjukkan liabilitas jangka pendek melebihi aset lancar. Nilai jauh di atas rata-rata industri bisa berarti likuiditas berlebih. Analisis yang baik membandingkan tren beberapa periode, komposisi aset lancar, dan jatuh tempo liabilitas.

## Contoh
Perusahaan memiliki aset lancar 600 juta, persediaan 150 juta, kas 80 juta, dan liabilitas jangka pendek 300 juta. Current ratio 2,0; quick ratio 1,5; cash ratio sekitar 0,27. Perusahaan cukup likuid, tetapi ketergantungan pada persediaan perlu diperhatikan.

## Catatan Ujian
Jangan hanya menghitung. Tuliskan interpretasi dan rekomendasi. Sebutkan keterbatasan rasio ketika data industri tidak tersedia.
`),

  material('TI401', 4, 'Bullwhip Effect dan Strategi Mitigasi Rantai Pasok', `
## Konsep Kunci
- **Bullwhip effect** — amplifikasi fluktuasi permintaan yang makin besar dari hilir ke hulu rantai pasok.
- **Peramalan permintaan** — peramalan terpisah antar-pihak dapat menciptakan sinyal yang saling bertentangan.
- **Pemesanan batch** — siklus pemesanan besar memperbesar variasi permintaan yang terlihat oleh pemasok.
- **Fluktuasi harga** — diskon dan promosi mendorong pembelian di luar kebutuhan sebenarnya.
- **Shortage gaming** — pelanggan memesan melebihi kebutuhan saat pasokan diperkirakan langka.
- **Information sharing** — berbagi data permintaan dan persediaan mengurangi distorsi.
- **Vendor Managed Inventory** — pemasok mengelola persediaan pelanggan berdasarkan data aktual.

## Rumus & Sintaks
    variasi permintaan hulu > variasi permintaan hilir
    mitigasi: data sharing + lead time pendek + batch kecil

## Wajib Hafal
- Bullwhip adalah amplifikasi, bukan sekadar fluktuasi biasa.
- Empat penyebab utama: peramalan, batch, harga, shortage gaming.
- Kolaborasi dan transparansi data adalah kunci mitigasi.
`, `
## Fenomena
Permintaan konsumen yang berfluktuasi kecil dapat berubah menjadi lonjakan besar pada pesanan pabrik. Setiap tingkat rantai pasok menambahkan buffer dan interpretasi sendiri, sehingga distorsi membesar ke arah hulu.

## Penyebab
Peramalan yang tidak berbagi data membuat setiap pihak menebak. Pemesanan batch menciptakan pulsa permintaan. Promosi harga memicu pembelian spekulatif. Kelangkaan pasokan memicu shortage gaming.

## Dampak
Bullwhip meningkatkan persediaan berlebih, kapasitas tidak terpakai, biaya logistik, dan risiko kekurangan barang. Pabrik harus menanggung variasi yang sebenarnya tidak ada di pasar akhir.

## Strategi Mitigasi
Bagikan data penjualan dan persediaan secara real time. Perpendek lead time dan siklus pemesanan. Gunakan kontrak yang stabil dan hindari promosi yang memicu pembelian spekulatif. Terapkan VMI atau collaborative forecasting.

## Catatan Ujian
Hubungkan setiap penyebab dengan mitigasinya secara eksplisit. Soal studi kasus sering meminta identifikasi penyebab dominan dari data pesanan yang berfluktuasi.
`),
];

export const demoUsers = [
  { id: 101, name: 'Bagas Aryo', faculty: 'Fakultas Teknik', major: 'Teknik Informatika', semester: 3 },
  { id: 102, name: 'Sinta Maharani', faculty: 'Fakultas Teknik', major: 'Teknik Informatika', semester: 3 },
  { id: 103, name: 'Raka Pratama', faculty: 'Fakultas Teknik', major: 'Teknik Industri', semester: 3 },
  { id: 104, name: 'Ayu Lestari', faculty: 'Fakultas Teknik', major: 'Teknik Informatika', semester: 4 },
  { id: 105, name: 'Dimas Nugroho', faculty: 'Fakultas Sains dan Teknologi', major: 'Sistem Informasi', semester: 3 },
  { id: 106, name: 'Nadia Prameswari', faculty: 'Fakultas Teknik', major: 'Teknik Industri', semester: 5 },
  { id: 107, name: 'Fajar Hidayat', faculty: 'Fakultas Ekonomi dan Bisnis', major: 'Manajemen', semester: 3 },
  { id: 108, name: 'Kirana Maharani', faculty: 'Fakultas Sains dan Teknologi', major: 'Statistika', semester: 4 },
];

export const demoRequests = [
  { userId: 101, courseCode: 'IF301', materialTitle: 'Normalisasi 3NF: Konsep, Langkah, dan Studi Kasus', semester: 3, groupSize: 2 },
  { userId: 102, courseCode: 'IF301', materialTitle: 'SQL JOIN dan Relasi Antar Tabel', semester: 3, groupSize: 2 },
  { userId: 103, courseCode: 'TI301', materialTitle: 'Program Linear dengan Metode Simpleks', semester: 3, groupSize: 2 },
  { userId: 104, courseCode: 'IF302', materialTitle: 'Subnetting VLSM untuk Jaringan Kampus', semester: 4, groupSize: 2 },
  { userId: 105, courseCode: 'SI301', materialTitle: 'Use Case Diagram: Aktor, Relasi, dan Kesalahan Umum', semester: 3, groupSize: 4 },
  { userId: 106, courseCode: 'TI401', materialTitle: 'Bullwhip Effect dan Strategi Mitigasi Rantai Pasok', semester: 5, groupSize: 2 },
  { userId: 107, courseCode: 'MJ301', materialTitle: 'Analisis Rasio Likuiditas untuk Kesehatan Keuangan', semester: 3, groupSize: 2 },
  { userId: 108, courseCode: 'ST301', materialTitle: 'Regresi Linear Sederhana: Estimasi dan Interpretasi', semester: 4, groupSize: 2 },
];