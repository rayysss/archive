-- OceanStudy -- pembersihan data uji dan data kedaluwarsa
-- Jalankan di phpMyAdmin (XAMPP) pada database oceanstudy_app.
--
-- PENTING:
--   1. Backup dulu dari terminal XAMPP:
--        mysqldump -u root oceanstudy_app > backups/oceanstudy_sebelum_cleanup.sql
--      atau lewat phpMyAdmin: Export > Go.
--   2. Script ini TIDAK menghapus tabel apa pun. Semua 10 tabel masih dipakai
--      kode aplikasi: users, token_resets, courses, materials, quiz_sessions,
--      match_requests, match_offers, study_rooms, room_participants,
--      chat_messages, sessions.
--   3. Jalankan per blok, bukan seluruh file sekaligus, agar bisa memeriksa
--      hasil pratinjau sebelum DELETE.
--   4. `sessions` adalah penyimpanan express-session. Menghapus baris yang
--      masih valid akan memaksa pengguna login ulang.

SET NAMES utf8mb4;

-- ---------------------------------------------------------------------------
-- 1. Pratinjau: hitung data sebelum dibersihkan
-- ---------------------------------------------------------------------------

SELECT 'users total' AS bagian, COUNT(*) AS jumlah FROM users
UNION ALL SELECT 'akun uji berpola', COUNT(*) FROM users
  WHERE name LIKE 'Smoke %' OR name LIKE 'Grup %' OR name LIKE 'Logout %'
     OR name LIKE 'Visual %' OR name LIKE 'Mobile %'
UNION ALL SELECT 'courses', COUNT(*) FROM courses
UNION ALL SELECT 'materials', COUNT(*) FROM materials
UNION ALL SELECT 'quiz_sessions', COUNT(*) FROM quiz_sessions
UNION ALL SELECT 'match_requests', COUNT(*) FROM match_requests
UNION ALL SELECT 'match_offers', COUNT(*) FROM match_offers
UNION ALL SELECT 'study_rooms', COUNT(*) FROM study_rooms
UNION ALL SELECT 'room_participants', COUNT(*) FROM room_participants
UNION ALL SELECT 'chat_messages', COUNT(*) FROM chat_messages
UNION ALL SELECT 'sessions', COUNT(*) FROM sessions
UNION ALL SELECT 'sessions kedaluwarsa', COUNT(*) FROM sessions
  WHERE expires < UNIX_TIMESTAMP() * 1000;

SELECT id, name, major, semester, email, created_at
  FROM users
 WHERE name LIKE 'Smoke %' OR name LIKE 'Grup %' OR name LIKE 'Logout %'
    OR name LIKE 'Visual %' OR name LIKE 'Mobile %'
 ORDER BY id;

-- ---------------------------------------------------------------------------
-- 2. Hapus akun uji beserta data turunannya
--    Urutan penting: quiz_sessions memakai ON DELETE RESTRICT.
--    Tabel lain memakai CASCADE, tetapi dihapus eksplisit agar hasil
--    dapat diprediksi dan tidak bergantung pada konfigurasi FK.
-- ---------------------------------------------------------------------------

START TRANSACTION;

-- 2a. Kuis milik akun uji (RESTRICT, wajib dihapus lebih dulu).
DELETE qs FROM quiz_sessions qs
  JOIN users u ON u.id = qs.user_id
 WHERE u.name LIKE 'Smoke %' OR u.name LIKE 'Grup %' OR u.name LIKE 'Logout %'
    OR u.name LIKE 'Visual %' OR u.name LIKE 'Mobile %';

-- 2b. Tawaran partner yang melibatkan akun uji.
DELETE mo FROM match_offers mo
  JOIN users u ON u.id = mo.candidate_user_id
 WHERE u.name LIKE 'Smoke %' OR u.name LIKE 'Grup %' OR u.name LIKE 'Logout %'
    OR u.name LIKE 'Visual %' OR u.name LIKE 'Mobile %';

DELETE mo FROM match_offers mo
  JOIN match_requests mr ON mr.id = mo.request_id
  JOIN users u ON u.id = mr.user_id
 WHERE u.name LIKE 'Smoke %' OR u.name LIKE 'Grup %' OR u.name LIKE 'Logout %'
    OR u.name LIKE 'Visual %' OR u.name LIKE 'Mobile %';

-- 2c. Permintaan partner akun uji.
DELETE mr FROM match_requests mr
  JOIN users u ON u.id = mr.user_id
 WHERE u.name LIKE 'Smoke %' OR u.name LIKE 'Grup %' OR u.name LIKE 'Logout %'
    OR u.name LIKE 'Visual %' OR u.name LIKE 'Mobile %';

-- 2d. Pesan dan peserta ruang milik akun uji.
DELETE cm FROM chat_messages cm
  JOIN users u ON u.id = cm.sender_id
 WHERE u.name LIKE 'Smoke %' OR u.name LIKE 'Grup %' OR u.name LIKE 'Logout %'
    OR u.name LIKE 'Visual %' OR u.name LIKE 'Mobile %';

DELETE rp FROM room_participants rp
  JOIN users u ON u.id = rp.user_id
 WHERE u.name LIKE 'Smoke %' OR u.name LIKE 'Grup %' OR u.name LIKE 'Logout %'
    OR u.name LIKE 'Visual %' OR u.name LIKE 'Mobile %';

-- 2e. Akun uji. token_resets ikut terhapus lewat ON DELETE CASCADE.
DELETE u FROM users u
 WHERE u.name LIKE 'Smoke %' OR u.name LIKE 'Grup %' OR u.name LIKE 'Logout %'
    OR u.name LIKE 'Visual %' OR u.name LIKE 'Mobile %';

-- 2f. Ruang yang tidak lagi punya peserta. Ruang tanpa peserta tidak bisa
--     dipakai lagi, termasuk sisa ruang grup uji.
DELETE sr FROM study_rooms sr
 WHERE NOT EXISTS (SELECT 1 FROM room_participants rp WHERE rp.room_id = sr.id);

COMMIT;

-- ---------------------------------------------------------------------------
-- 3. Hapus hanya sesi yang sudah kedaluwarsa
--    `expires` disimpan sebagai epoch milidetik, bukan DATETIME.
-- ---------------------------------------------------------------------------

DELETE FROM sessions
 WHERE expires < UNIX_TIMESTAMP() * 1000;

-- ---------------------------------------------------------------------------
-- 4. Opsional: bersihkan token reset yang sudah dipakai atau kedaluwarsa
-- ---------------------------------------------------------------------------

DELETE FROM token_resets
 WHERE used_at IS NOT NULL OR expires_at < NOW();

-- ---------------------------------------------------------------------------
-- 5. Opsional: reset total data demo (SEMUA data transaksi hilang)
--    Jangan dijalankan saat server hidup. Cadangkan lebih dulu.
--    Urutan TRUNCATE mengikuti foreign key; FOREIGN_KEY_CHECKS dimatikan
--    sementara agar phpMyAdmin tidak berhenti di tengah jalan.
--
--    CATATAN: `sessions` sengaja ikut dikosongkan agar tidak ada sesi
--    mahasiswa/admin lama yang menunjuk pengguna yang sudah tidak ada.
--    Semua pengguna akan diminta login ulang.
-- ---------------------------------------------------------------------------

-- SET FOREIGN_KEY_CHECKS = 0;
-- TRUNCATE TABLE chat_messages;
-- TRUNCATE TABLE room_participants;
-- TRUNCATE TABLE match_offers;
-- TRUNCATE TABLE match_requests;
-- TRUNCATE TABLE quiz_sessions;
-- TRUNCATE TABLE study_rooms;
-- TRUNCATE TABLE token_resets;
-- TRUNCATE TABLE materials;
-- TRUNCATE TABLE courses;
-- TRUNCATE TABLE sessions;
-- TRUNCATE TABLE users;
-- SET FOREIGN_KEY_CHECKS = 1;
--
-- Setelah reset total, isi ulang data demo dengan:
--   npm run db:reset
-- Perintah itu menjalankan ulang skema dan seed resmi (12 mata kuliah,
-- 11 materi, 8 mahasiswa demo dengan token 123456, 8 permintaan partner).

-- ---------------------------------------------------------------------------
-- 6. Verifikasi setelah pembersihan
-- ---------------------------------------------------------------------------

SELECT 'users' AS tabel, COUNT(*) AS jumlah FROM users
UNION ALL SELECT 'courses', COUNT(*) FROM courses
UNION ALL SELECT 'materials', COUNT(*) FROM materials
UNION ALL SELECT 'quiz_sessions', COUNT(*) FROM quiz_sessions
UNION ALL SELECT 'match_requests', COUNT(*) FROM match_requests
UNION ALL SELECT 'match_offers', COUNT(*) FROM match_offers
UNION ALL SELECT 'study_rooms', COUNT(*) FROM study_rooms
UNION ALL SELECT 'room_participants', COUNT(*) FROM room_participants
UNION ALL SELECT 'chat_messages', COUNT(*) FROM chat_messages
UNION ALL SELECT 'sessions', COUNT(*) FROM sessions;