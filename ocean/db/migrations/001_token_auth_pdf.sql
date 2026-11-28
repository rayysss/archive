-- OceanStudy -- migrasi 001: login token, reset email, dan upload PDF
-- Target: database lama yang dibuat dari schema.sql versi sebelumnya.
-- Jalankan SEKALI di phpMyAdmin setelah backup. Skema untuk instalasi baru
-- sudah lengkap di db/schema.sql, jadi migrasi ini tidak perlu dijalankan
-- pada database hasil `npm run db:reset`.
--
-- Sebelum eksekusi:
--   mysqldump -u root oceanstudy_app > backups/oceanstudy_sebelum_migrasi.sql
--
-- Catatan: MariaDB pada XAMPP mendukung `IF NOT EXISTS`, MySQL 8 tidak.
-- Bila memakai MySQL 8, hapus kata `IF NOT EXISTS` dan pastikan kolom belum ada.

SET NAMES utf8mb4;

-- 1. Kredensial pengguna -----------------------------------------------------

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS email VARCHAR(190) NULL AFTER name,
  ADD COLUMN IF NOT EXISTS token_hash VARCHAR(255) NULL AFTER email,
  ADD COLUMN IF NOT EXISTS token_updated_at DATETIME NULL AFTER token_hash;

-- Unik untuk login nama + prodi + semester. Jalankan hanya bila belum ada.
-- Periksa duplikat lebih dulu:
--   SELECT name, major, semester, COUNT(*) c
--     FROM users GROUP BY name, major, semester HAVING c > 1;
ALTER TABLE users
  ADD UNIQUE KEY uniq_user_login (name, major, semester);

ALTER TABLE users
  ADD UNIQUE KEY uniq_users_email (email);

-- 2. Tabel token reset -------------------------------------------------------

CREATE TABLE IF NOT EXISTS token_resets (
    id             INT UNSIGNED NOT NULL AUTO_INCREMENT,
    user_id        INT UNSIGNED NOT NULL,
    token_hash     CHAR(64) NOT NULL,
    requested_email VARCHAR(190) NULL,
    expires_at     DATETIME NOT NULL,
    used_at        DATETIME NULL,
    requested_ip   VARCHAR(45) NULL,
    created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uniq_reset_token (token_hash),
    KEY idx_resets_user (user_id, expires_at),
    CONSTRAINT fk_reset_user
        FOREIGN KEY (user_id) REFERENCES users (id)
        ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Metadata file materi ----------------------------------------------------

ALTER TABLE materials
  ADD COLUMN IF NOT EXISTS file_name VARCHAR(255) NULL AFTER file_url,
  ADD COLUMN IF NOT EXISTS file_size INT UNSIGNED NULL AFTER file_name,
  ADD COLUMN IF NOT EXISTS file_mime VARCHAR(100) NULL AFTER file_size,
  ADD COLUMN IF NOT EXISTS file_uploaded_at DATETIME NULL AFTER file_mime;

-- Pindahkan path seed lama /files/ ke folder baru /uploads/pdfs/.
UPDATE materials
   SET file_url = REPLACE(file_url, '/files/', '/uploads/pdfs/')
 WHERE file_url LIKE '/files/%';