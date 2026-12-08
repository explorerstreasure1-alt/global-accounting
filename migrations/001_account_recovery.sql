-- ============================================================
-- Hesap Kurtarma Sistemi — Migration
-- Neon SQL Editor'da çalıştırılmalıdır.
-- Geriye dönük uyumludur (IF NOT EXISTS / DEFAULT değerler).
-- ============================================================

-- 1. users tablosuna kurtarma alanları
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS password_reset_token VARCHAR(255),
  ADD COLUMN IF NOT EXISTS password_reset_expires TIMESTAMP,
  ADD COLUMN IF NOT EXISTS password_reset_approved BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS recovery_attempts INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS recovery_locked_until TIMESTAMP;

-- 2. account_recovery_requests tablosu (audit + yönetici onayı)
CREATE TABLE IF NOT EXISTS account_recovery_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  email VARCHAR(255) NOT NULL,
  requested_at TIMESTAMP NOT NULL DEFAULT NOW(),
  approved_by_admin_id UUID REFERENCES users(id),
  approved_at TIMESTAMP,
  status VARCHAR(20) NOT NULL DEFAULT 'pending', -- pending | approved | rejected | completed
  token VARCHAR(255) UNIQUE NOT NULL,
  expires_at TIMESTAMP NOT NULL,
  ip VARCHAR(64),
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS account_recovery_requests_user_id_idx ON account_recovery_requests(user_id);
CREATE INDEX IF NOT EXISTS account_recovery_requests_token_idx ON account_recovery_requests(token);
CREATE INDEX IF NOT EXISTS account_recovery_requests_status_idx ON account_recovery_requests(status);

-- 3. admin_audit_log tablosu (değiştirilemez denetim kayıtları)
CREATE TABLE IF NOT EXISTS admin_audit_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  admin_email VARCHAR(255) NOT NULL,
  action VARCHAR(100) NOT NULL,
  target_user_id UUID REFERENCES users(id),
  target_email VARCHAR(255),
  details TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  ip VARCHAR(64)
);

CREATE INDEX IF NOT EXISTS admin_audit_log_admin_id_idx ON admin_audit_log(admin_id);
CREATE INDEX IF NOT EXISTS admin_audit_log_created_at_idx ON admin_audit_log(created_at);

-- ============================================================
-- BİTİŞ
-- ============================================================
