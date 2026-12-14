-- OceanStudy — skema database v2
-- Dibuat untuk MySQL/MariaDB pada XAMPP.
-- Skema ini dipakai oleh `npm run db:init`. Jangan jalankan pada database berisi data
-- penting tanpa memahami efeknya.

SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS users (
    id             INT UNSIGNED NOT NULL AUTO_INCREMENT,
    name           VARCHAR(80) NOT NULL,
    guest_key      VARCHAR(80) NULL,
    email          VARCHAR(190) NULL,
    token_hash     VARCHAR(255) NULL,
    token_updated_at DATETIME NULL,
    is_guest       TINYINT(1) NOT NULL DEFAULT 0,
    faculty        VARCHAR(80) NULL,
    major          VARCHAR(80) NULL,
    semester       TINYINT UNSIGNED NULL,
    last_active_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uniq_users_email (email),
    UNIQUE KEY uniq_guest_key (guest_key),
    KEY idx_user_identity (name, major, semester),
    KEY idx_users_active (last_active_at),
    KEY idx_users_matching (major, semester, last_active_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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

CREATE TABLE IF NOT EXISTS courses (
    id            INT UNSIGNED NOT NULL AUTO_INCREMENT,
    faculty       VARCHAR(80) NOT NULL,
    major         VARCHAR(80) NOT NULL,
    semester      TINYINT UNSIGNED NOT NULL,
    course_code   VARCHAR(20) NOT NULL,
    course_name   VARCHAR(150) NOT NULL,
    lecturer_name VARCHAR(120) NOT NULL,
    created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uniq_course (faculty, major, semester, course_name),
    KEY idx_courses_browse (faculty, major, semester)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS materials (
    id              INT UNSIGNED NOT NULL AUTO_INCREMENT,
    course_id       INT UNSIGNED NOT NULL,
    meeting_number  TINYINT UNSIGNED NOT NULL,
    title           VARCHAR(180) NOT NULL,
    cheat_sheet_md  MEDIUMTEXT NOT NULL,
    full_content_md LONGTEXT NOT NULL,
    file_url        VARCHAR(255) NULL,
    file_name       VARCHAR(255) NULL,
    file_size       INT UNSIGNED NULL,
    file_mime       VARCHAR(100) NULL,
    file_uploaded_at DATETIME NULL,
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uniq_material (course_id, meeting_number, title),
    KEY idx_materials_course (course_id, meeting_number),
    CONSTRAINT fk_material_course
        FOREIGN KEY (course_id) REFERENCES courses (id)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS quiz_sessions (
    id                INT UNSIGNED NOT NULL AUTO_INCREMENT,
    user_id           INT UNSIGNED NOT NULL,
    material_id       INT UNSIGNED NOT NULL,
    skill_level       ENUM('pemula', 'menengah', 'lanjut') NOT NULL,
    user_preference   JSON NOT NULL,
    questions_json    JSON NOT NULL,
    answers_json      JSON NULL,
    score             TINYINT UNSIGNED NULL,
    generation_source VARCHAR(24) NOT NULL DEFAULT 'local',
    started_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    finished_at       DATETIME NULL,
    created_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_quiz_user (user_id, created_at),
    KEY idx_quiz_material (material_id),
    CONSTRAINT fk_quiz_user
        FOREIGN KEY (user_id) REFERENCES users (id)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_quiz_material
        FOREIGN KEY (material_id) REFERENCES materials (id)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS match_requests (
    id          INT UNSIGNED NOT NULL AUTO_INCREMENT,
    user_id     INT UNSIGNED NOT NULL,
    course_id   INT UNSIGNED NOT NULL,
    material_id INT UNSIGNED NULL,
    semester    TINYINT UNSIGNED NOT NULL,
    group_size  TINYINT UNSIGNED NOT NULL DEFAULT 2,
    status      ENUM('searching', 'offered', 'matched', 'cancelled') NOT NULL DEFAULT 'searching',
    created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_requests_user (user_id, status, created_at),
    KEY idx_requests_match (course_id, material_id, semester, status),
    CONSTRAINT fk_request_user
        FOREIGN KEY (user_id) REFERENCES users (id)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_request_course
        FOREIGN KEY (course_id) REFERENCES courses (id)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_request_material
        FOREIGN KEY (material_id) REFERENCES materials (id)
        ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS study_rooms (
    id           INT UNSIGNED NOT NULL AUTO_INCREMENT,
    course_id    INT UNSIGNED NOT NULL,
    material_id  INT UNSIGNED NULL,
    match_type   ENUM('exact_material', 'course_level_offer') NOT NULL,
    group_size   TINYINT UNSIGNED NOT NULL DEFAULT 2,
    status       ENUM('active', 'ended') NOT NULL DEFAULT 'active',
    created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    ended_at     DATETIME NULL,
    PRIMARY KEY (id),
    KEY idx_rooms_status (status, updated_at),
    CONSTRAINT fk_room_course
        FOREIGN KEY (course_id) REFERENCES courses (id)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_room_material
        FOREIGN KEY (material_id) REFERENCES materials (id)
        ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS room_participants (
    room_id   INT UNSIGNED NOT NULL,
    user_id   INT UNSIGNED NOT NULL,
    joined_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (room_id, user_id),
    KEY idx_participant_user (user_id, room_id),
    CONSTRAINT fk_participant_room
        FOREIGN KEY (room_id) REFERENCES study_rooms (id)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_participant_user
        FOREIGN KEY (user_id) REFERENCES users (id)
        ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS chat_messages (
    id           INT UNSIGNED NOT NULL AUTO_INCREMENT,
    room_id      INT UNSIGNED NOT NULL,
    sender_id    INT UNSIGNED NOT NULL,
    message_type ENUM('text', 'snippet', 'material_ref', 'system') NOT NULL DEFAULT 'text',
    content      TEXT NOT NULL,
    created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_messages_room (room_id, id),
    CONSTRAINT fk_message_room
        FOREIGN KEY (room_id) REFERENCES study_rooms (id)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_message_sender
        FOREIGN KEY (sender_id) REFERENCES users (id)
        ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS match_offers (
    id                  INT UNSIGNED NOT NULL AUTO_INCREMENT,
    request_id          INT UNSIGNED NOT NULL,
    candidate_user_id   INT UNSIGNED NOT NULL,
    candidate_request_id INT UNSIGNED NULL,
    reason              VARCHAR(255) NOT NULL,
    status              ENUM('pending', 'accepted', 'declined') NOT NULL DEFAULT 'pending',
    created_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uniq_offer (request_id, candidate_user_id),
    KEY idx_offers_request (request_id, status),
    CONSTRAINT fk_offer_request
        FOREIGN KEY (request_id) REFERENCES match_requests (id)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_offer_candidate
        FOREIGN KEY (candidate_user_id) REFERENCES users (id)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_offer_candidate_request
        FOREIGN KEY (candidate_request_id) REFERENCES match_requests (id)
        ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sessions (
    session_id VARCHAR(128) NOT NULL,
    expires    BIGINT UNSIGNED NOT NULL,
    data       MEDIUMTEXT NOT NULL,
    PRIMARY KEY (session_id),
    KEY idx_sessions_expires (expires)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
