-- Profil mahasiswa berbasis sesi tamu; aman dijalankan sekali pada database lama.
ALTER TABLE users ADD COLUMN is_guest TINYINT(1) NOT NULL DEFAULT 0 AFTER token_updated_at;
ALTER TABLE users DROP INDEX uniq_user_login;
ALTER TABLE users ADD INDEX idx_user_identity (name, major, semester);
ALTER TABLE users MODIFY faculty VARCHAR(80) NULL, MODIFY major VARCHAR(80) NULL, MODIFY semester TINYINT UNSIGNED NULL;
