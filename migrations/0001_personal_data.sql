IF OBJECT_ID(N'dbo.sessions', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.sessions (
    token_hash NVARCHAR(64) NOT NULL PRIMARY KEY,
    user_id NVARCHAR(255) NOT NULL,
    email NVARCHAR(320) NOT NULL,
    expires_at BIGINT NOT NULL
  );

  CREATE INDEX sessions_expiry ON dbo.sessions(expires_at);
END;

IF OBJECT_ID(N'dbo.personal_data', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.personal_data (
    user_id NVARCHAR(255) NOT NULL PRIMARY KEY,
    revision BIGINT NOT NULL CHECK (revision > 0),
    backup NVARCHAR(MAX) NOT NULL,
    updated_at NVARCHAR(64) NOT NULL
  );
END;
