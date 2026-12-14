-- Kunci sesi tamu berbasis nama normal agar aktivitas tersimpan bisa dipulihkan.
ALTER TABLE users ADD COLUMN guest_key VARCHAR(80) NULL AFTER name;
ALTER TABLE users ADD UNIQUE INDEX uniq_guest_key (guest_key);
