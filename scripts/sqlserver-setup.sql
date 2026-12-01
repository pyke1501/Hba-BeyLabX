-- HBA BeyLab X — Script khởi tạo Database & Bảng chuẩn hóa theo từng chức năng (T-SQL)
-- Chạy trực tiếp trong SSMS (Windows Authentication), Azure Data Studio hoặc sqlcmd.

IF DB_ID(N'BeyLabX') IS NULL
BEGIN
  CREATE DATABASE [BeyLabX];
END;
GO

USE [BeyLabX];
GO

IF OBJECT_ID(N'dbo.schema_migrations', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.schema_migrations (
    name NVARCHAR(255) NOT NULL PRIMARY KEY
  );
END;
GO

-- 1. Người dùng & Phiên đăng nhập
IF OBJECT_ID(N'dbo.users', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.users (
    user_id NVARCHAR(255) NOT NULL PRIMARY KEY,
    email NVARCHAR(320) NOT NULL DEFAULT N'',
    revision BIGINT NOT NULL DEFAULT 0 CHECK (revision >= 0),
    created_at NVARCHAR(64) NOT NULL,
    updated_at NVARCHAR(64) NOT NULL
  );
END;
GO

IF OBJECT_ID(N'dbo.sessions', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.sessions (
    token_hash NVARCHAR(64) NOT NULL PRIMARY KEY,
    user_id NVARCHAR(255) NOT NULL,
    email NVARCHAR(320) NOT NULL,
    expires_at BIGINT NOT NULL,
    CONSTRAINT FK_sessions_users FOREIGN KEY (user_id) REFERENCES dbo.users(user_id) ON DELETE CASCADE
  );

  CREATE INDEX sessions_expiry ON dbo.sessions(expires_at);
END;
GO

-- 2. Chức năng Lắp Combo (Builder)
IF OBJECT_ID(N'dbo.combos', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.combos (
    user_id NVARCHAR(255) NOT NULL,
    id NVARCHAR(128) NOT NULL,
    sort_order INT NOT NULL,
    name NVARCHAR(200) NOT NULL,
    line NVARCHAR(10) NOT NULL,
    blade_id NVARCHAR(128) NOT NULL,
    blade_name NVARCHAR(128) NOT NULL,
    cx_lock_chip NVARCHAR(128) NULL,
    cx_over_blade NVARCHAR(128) NULL,
    cx_assist_blade NVARCHAR(128) NULL,
    ratchet_id NVARCHAR(128) NOT NULL,
    ratchet_name NVARCHAR(128) NOT NULL,
    bit_id NVARCHAR(128) NOT NULL,
    bit_name NVARCHAR(128) NOT NULL,
    archetype NVARCHAR(32) NOT NULL,
    spin NVARCHAR(16) NOT NULL,
    total_weight_grams FLOAT NULL,
    source NVARCHAR(16) NOT NULL,
    meta_tier NVARCHAR(16) NULL,
    notes NVARCHAR(MAX) NULL,
    created_at NVARCHAR(64) NOT NULL,
    CONSTRAINT PK_combos PRIMARY KEY (user_id, id),
    CONSTRAINT FK_combos_users FOREIGN KEY (user_id) REFERENCES dbo.users(user_id) ON DELETE CASCADE
  );
  CREATE INDEX IX_combos_user_order ON dbo.combos(user_id, sort_order);
END;
GO

-- 3. Chức năng Deck 3on3
IF OBJECT_ID(N'dbo.decks', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.decks (
    user_id NVARCHAR(255) NOT NULL,
    id NVARCHAR(128) NOT NULL,
    sort_order INT NOT NULL,
    name NVARCHAR(200) NOT NULL,
    slot1_combo_id NVARCHAR(128) NOT NULL,
    slot2_combo_id NVARCHAR(128) NOT NULL,
    slot3_combo_id NVARCHAR(128) NOT NULL,
    notes NVARCHAR(MAX) NULL,
    created_at NVARCHAR(64) NOT NULL,
    CONSTRAINT PK_decks PRIMARY KEY (user_id, id),
    CONSTRAINT FK_decks_users FOREIGN KEY (user_id) REFERENCES dbo.users(user_id) ON DELETE CASCADE
  );
  CREATE INDEX IX_decks_user_order ON dbo.decks(user_id, sort_order);
END;
GO

-- 4. Chức năng Ghi Trận & Từng Ván Đấu (Match Tracker & Field Logger)
IF OBJECT_ID(N'dbo.matches', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.matches (
    user_id NVARCHAR(255) NOT NULL,
    id NVARCHAR(128) NOT NULL,
    sort_order INT NOT NULL,
    match_date NVARCHAR(64) NOT NULL,
    format NVARCHAR(32) NOT NULL,
    stadium NVARCHAR(64) NOT NULL,
    tag NVARCHAR(32) NOT NULL,
    my_score INT NOT NULL,
    opponent_score INT NOT NULL,
    winner NVARCHAR(16) NOT NULL,
    opponent_name NVARCHAR(200) NULL,
    notes NVARCHAR(MAX) NULL,
    CONSTRAINT PK_matches PRIMARY KEY (user_id, id),
    CONSTRAINT FK_matches_users FOREIGN KEY (user_id) REFERENCES dbo.users(user_id) ON DELETE CASCADE
  );
  CREATE INDEX IX_matches_user_order ON dbo.matches(user_id, sort_order);
END;
GO

IF OBJECT_ID(N'dbo.match_rounds', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.match_rounds (
    user_id NVARCHAR(255) NOT NULL,
    match_id NVARCHAR(128) NOT NULL,
    round_order INT NOT NULL,
    id NVARCHAR(128) NOT NULL,
    my_combo_id NVARCHAR(128) NOT NULL,
    my_combo_name NVARCHAR(200) NOT NULL,
    opponent_blade_name NVARCHAR(128) NOT NULL,
    opponent_combo_name NVARCHAR(200) NOT NULL,
    opponent_archetype NVARCHAR(32) NULL,
    combo_snapshot_json NVARCHAR(MAX) NULL,
    winner NVARCHAR(16) NOT NULL,
    finish_type NVARCHAR(32) NOT NULL,
    points_awarded INT NOT NULL,
    notes NVARCHAR(MAX) NULL,
    CONSTRAINT PK_match_rounds PRIMARY KEY (user_id, match_id, round_order),
    CONSTRAINT FK_match_rounds_matches FOREIGN KEY (user_id, match_id) REFERENCES dbo.matches(user_id, id) ON DELETE CASCADE
  );
END;
GO

-- 5. Chức năng Kho linh kiện & Linh kiện tự thêm (Inventory)
IF OBJECT_ID(N'dbo.inventory_items', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.inventory_items (
    user_id NVARCHAR(255) NOT NULL,
    item_type NVARCHAR(16) NOT NULL CHECK (item_type IN (N'blade', N'ratchet', N'bit', N'cx')),
    part_id NVARCHAR(128) NOT NULL,
    quantity INT NOT NULL CHECK (quantity >= 0),
    CONSTRAINT PK_inventory_items PRIMARY KEY (user_id, item_type, part_id),
    CONSTRAINT FK_inventory_items_users FOREIGN KEY (user_id) REFERENCES dbo.users(user_id) ON DELETE CASCADE
  );
END;
GO

IF OBJECT_ID(N'dbo.custom_parts', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.custom_parts (
    user_id NVARCHAR(255) NOT NULL,
    part_type NVARCHAR(16) NOT NULL CHECK (part_type IN (N'blade', N'ratchet', N'bit')),
    id NVARCHAR(128) NOT NULL,
    sort_order INT NOT NULL,
    name NVARCHAR(200) NOT NULL,
    line NVARCHAR(10) NULL,
    archetype NVARCHAR(32) NULL,
    spin NVARCHAR(16) NULL,
    short_code NVARCHAR(32) NULL,
    weight_grams FLOAT NULL,
    tier NVARCHAR(16) NULL,
    release_code NVARCHAR(64) NULL,
    is_cx_main BIT NULL,
    sides INT NULL,
    height_mm FLOAT NULL,
    burst_resistance NVARCHAR(32) NULL,
    x_dash_speed INT NULL,
    stamina_rating INT NULL,
    notes NVARCHAR(MAX) NOT NULL,
    CONSTRAINT PK_custom_parts PRIMARY KEY (user_id, part_type, id),
    CONSTRAINT FK_custom_parts_users FOREIGN KEY (user_id) REFERENCES dbo.users(user_id) ON DELETE CASCADE
  );
  CREATE INDEX IX_custom_parts_user_order ON dbo.custom_parts(user_id, part_type, sort_order);
END;
GO

-- 6. Chức năng Meta Snapshot & Blueprint Deck
IF OBJECT_ID(N'dbo.meta_settings', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.meta_settings (
    user_id NVARCHAR(255) NOT NULL PRIMARY KEY,
    version NVARCHAR(64) NOT NULL,
    last_updated NVARCHAR(64) NOT NULL,
    source_label NVARCHAR(255) NOT NULL,
    feed_url NVARCHAR(1000) NOT NULL DEFAULT N'',
    CONSTRAINT FK_meta_settings_users FOREIGN KEY (user_id) REFERENCES dbo.users(user_id) ON DELETE CASCADE
  );
END;
GO

IF OBJECT_ID(N'dbo.meta_combos', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.meta_combos (
    user_id NVARCHAR(255) NOT NULL,
    id NVARCHAR(128) NOT NULL,
    sort_order INT NOT NULL,
    name NVARCHAR(200) NOT NULL,
    tier NVARCHAR(16) NOT NULL,
    line NVARCHAR(10) NOT NULL,
    archetype NVARCHAR(32) NOT NULL,
    spin NVARCHAR(16) NOT NULL,
    blade_name NVARCHAR(128) NOT NULL,
    cx_lock_chip NVARCHAR(128) NULL,
    cx_over_blade NVARCHAR(128) NULL,
    cx_assist_blade NVARCHAR(128) NULL,
    ratchet_name NVARCHAR(128) NOT NULL,
    bit_name NVARCHAR(128) NOT NULL,
    meta_share_percent FLOAT NOT NULL,
    win_condition NVARCHAR(MAX) NOT NULL,
    strengths_json NVARCHAR(MAX) NOT NULL,
    counters_json NVARCHAR(MAX) NOT NULL,
    recommended_launch NVARCHAR(500) NOT NULL,
    recommended_stadium NVARCHAR(64) NOT NULL,
    difficulty NVARCHAR(32) NOT NULL,
    updated_at NVARCHAR(64) NOT NULL,
    CONSTRAINT PK_meta_combos PRIMARY KEY (user_id, id),
    CONSTRAINT FK_meta_combos_users FOREIGN KEY (user_id) REFERENCES dbo.users(user_id) ON DELETE CASCADE
  );
  CREATE INDEX IX_meta_combos_user_order ON dbo.meta_combos(user_id, sort_order);
END;
GO

IF OBJECT_ID(N'dbo.meta_decks', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.meta_decks (
    user_id NVARCHAR(255) NOT NULL,
    id NVARCHAR(128) NOT NULL,
    sort_order INT NOT NULL,
    title NVARCHAR(255) NOT NULL,
    description NVARCHAR(MAX) NOT NULL,
    tier NVARCHAR(16) NOT NULL,
    combo_ids_json NVARCHAR(MAX) NOT NULL,
    strategy_notes NVARCHAR(MAX) NOT NULL,
    CONSTRAINT PK_meta_decks PRIMARY KEY (user_id, id),
    CONSTRAINT FK_meta_decks_users FOREIGN KEY (user_id) REFERENCES dbo.users(user_id) ON DELETE CASCADE
  );
  CREATE INDEX IX_meta_decks_user_order ON dbo.meta_decks(user_id, sort_order);
END;
GO

-- 7. Chức năng Bản nháp đang đấu (Field Draft & Match Draft)
IF OBJECT_ID(N'dbo.user_drafts', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.user_drafts (
    user_id NVARCHAR(255) NOT NULL,
    draft_type NVARCHAR(16) NOT NULL CHECK (draft_type IN (N'field', N'match')),
    payload_json NVARCHAR(MAX) NOT NULL,
    updated_at NVARCHAR(64) NOT NULL,
    CONSTRAINT PK_user_drafts PRIMARY KEY (user_id, draft_type),
    CONSTRAINT FK_user_drafts_users FOREIGN KEY (user_id) REFERENCES dbo.users(user_id) ON DELETE CASCADE
  );
END;
GO

IF NOT EXISTS (SELECT 1 FROM dbo.schema_migrations WHERE name = N'0001_personal_data.sql')
BEGIN
  INSERT INTO dbo.schema_migrations (name) VALUES (N'0001_personal_data.sql');
END;
IF NOT EXISTS (SELECT 1 FROM dbo.schema_migrations WHERE name = N'0002_normalized_tables.sql')
BEGIN
  INSERT INTO dbo.schema_migrations (name) VALUES (N'0002_normalized_tables.sql');
END;
GO

/*
-- Tùy chọn khuyên dùng (thay cho sa): Tạo tài khoản SQL riêng chỉ có quyền trên DB BeyLabX.
-- Lưu ý: SQL Server cần bật "SQL Server and Windows Authentication mode" (Mixed Mode) và TCP/IP, rồi restart service SQL Server.
-- Thay <MatKhauManhCuaBan> bằng mật khẩu của bạn rồi bôi đen chạy riêng khối này:

USE [master];
GO
IF NOT EXISTS (SELECT 1 FROM sys.server_principals WHERE name = N'beylab_app')
BEGIN
  CREATE LOGIN [beylab_app] WITH PASSWORD = N'<MatKhauManhCuaBan>', CHECK_POLICY = ON;
END;
GO

USE [BeyLabX];
GO
IF NOT EXISTS (SELECT 1 FROM sys.database_principals WHERE name = N'beylab_app')
BEGIN
  CREATE USER [beylab_app] FOR LOGIN [beylab_app];
  ALTER ROLE [db_owner] ADD MEMBER [beylab_app];
END;
GO
*/
