-- Hesap Kurtarma Sistemi - Migration
-- Neon SQL Editor'da çalıştırılmalıdır.
-- Geriye dönük uyumludur (IF NOT EXISTS / DEFAULT değerler).
-- ============================================================

-- 1. users tablosuna Drizzle şemasıyla uyumlu kurtarma/PIN alanları
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS name VARCHAR(255),
  ADD COLUMN IF NOT EXISTS password_hash VARCHAR(255),
  ADD COLUMN IF NOT EXISTS role VARCHAR(20) NOT NULL DEFAULT 'user',
  ADD COLUMN IF NOT EXISTS email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS image VARCHAR(500),
  ADD COLUMN IF NOT EXISTS anne_adi VARCHAR(255) NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS gizli_nesne VARCHAR(100) NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS telefon VARCHAR(50) NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS pin_kodu VARCHAR(255) NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS secret_object VARCHAR(100),
  ADD COLUMN IF NOT EXISTS phone_last4 VARCHAR(4),
  ADD COLUMN IF NOT EXISTS secret_answer VARCHAR(100),
  ADD COLUMN IF NOT EXISTS recovery_pin VARCHAR(4),
  ADD COLUMN IF NOT EXISTS plan VARCHAR(20) NOT NULL DEFAULT 'free',
  ADD COLUMN IF NOT EXISTS subscription_status VARCHAR(20) NOT NULL DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS subscription_ends_at TIMESTAMP,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS password_reset_token VARCHAR(255),
  ADD COLUMN IF NOT EXISTS password_reset_expires TIMESTAMP,
  ADD COLUMN IF NOT EXISTS password_reset_approved BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS recovery_attempts INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS recovery_locked_until TIMESTAMP,
  ADD COLUMN IF NOT EXISTS pin_created_at TIMESTAMP,
  ADD COLUMN IF NOT EXISTS pin_status VARCHAR(20) NOT NULL DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS pin_reset_count INTEGER NOT NULL DEFAULT 0;

-- Eski Neon şemasında password_hash hiç bulunmayabilir veya NOT NULL olabilir.
ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash VARCHAR(255);
ALTER TABLE users ALTER COLUMN password_hash DROP NOT NULL;

-- Better Auth ilk kullanıcı insertinde pin_kodu NULL kalmalıdır.
-- Boş string unique constraint çakışmasını önlemek için NOT NULL/default kaldırılır.
ALTER TABLE users ALTER COLUMN pin_kodu TYPE VARCHAR(255);
ALTER TABLE users ALTER COLUMN pin_kodu DROP NOT NULL;
ALTER TABLE users ALTER COLUMN pin_kodu DROP DEFAULT;

CREATE UNIQUE INDEX IF NOT EXISTS users_pin_kodu_idx ON users(pin_kodu);

CREATE TABLE IF NOT EXISTS sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  token VARCHAR(255) UNIQUE NOT NULL,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMP NOT NULL,
  ip_address VARCHAR(45),
  user_agent TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS sessions_user_id_idx ON sessions(user_id);

ALTER TABLE sessions
  ADD COLUMN IF NOT EXISTS token VARCHAR(255),
  ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS expires_at TIMESTAMP,
  ADD COLUMN IF NOT EXISTS ip_address VARCHAR(45),
  ADD COLUMN IF NOT EXISTS user_agent TEXT,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMP DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT NOW();

DO $$
DECLARE legacy_name TEXT;
BEGIN
  FOREACH legacy_name IN ARRAY ARRAY[
    'userid', 'expiresat', 'ipaddress', 'useragent', 'createdat', 'updatedat'
  ] LOOP
    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = current_schema()
        AND table_name = 'sessions'
        AND column_name = legacy_name
    ) THEN
      EXECUTE format('ALTER TABLE sessions ALTER COLUMN %I DROP NOT NULL', legacy_name);
      IF legacy_name IN ('createdat', 'updatedat') THEN
        EXECUTE format('ALTER TABLE sessions ALTER COLUMN %I SET DEFAULT NOW()', legacy_name);
      END IF;
    END IF;
  END LOOP;
END $$;

CREATE TABLE IF NOT EXISTS accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id VARCHAR(255) NOT NULL,
  provider_id VARCHAR(255) NOT NULL,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  access_token TEXT,
  refresh_token TEXT,
  id_token TEXT,
  access_token_expires_at TIMESTAMP,
  refresh_token_expires_at TIMESTAMP,
  scope TEXT,
  password VARCHAR(255),
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);
ALTER TABLE accounts
  ADD COLUMN IF NOT EXISTS account_id VARCHAR(255),
  ADD COLUMN IF NOT EXISTS provider_id VARCHAR(255),
  ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS access_token TEXT,
  ADD COLUMN IF NOT EXISTS refresh_token TEXT,
  ADD COLUMN IF NOT EXISTS id_token TEXT,
  ADD COLUMN IF NOT EXISTS access_token_expires_at TIMESTAMP,
  ADD COLUMN IF NOT EXISTS refresh_token_expires_at TIMESTAMP,
  ADD COLUMN IF NOT EXISTS scope TEXT,
  ADD COLUMN IF NOT EXISTS password VARCHAR(255),
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP NOT NULL DEFAULT NOW();

-- Eski şemadan kalmış camelCase duplicate kolonlar Better Auth insertini bozmasın.
DO $$
DECLARE column_type TEXT;
DECLARE legacy_name TEXT;
BEGIN
  SELECT data_type INTO column_type
  FROM information_schema.columns
  WHERE table_schema = current_schema()
    AND table_name = 'accounts'
    AND column_name = 'accountid';

  IF column_type IS NOT NULL THEN
    EXECUTE 'ALTER TABLE accounts ALTER COLUMN accountid DROP NOT NULL';
    IF column_type = 'uuid' THEN
      EXECUTE 'ALTER TABLE accounts ALTER COLUMN accountid SET DEFAULT gen_random_uuid()';
    ELSE
      EXECUTE 'ALTER TABLE accounts ALTER COLUMN accountid SET DEFAULT gen_random_uuid()::text';
    END IF;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema()
      AND table_name = 'accounts'
      AND column_name = 'providerid'
  ) THEN
    EXECUTE 'ALTER TABLE accounts ALTER COLUMN providerid DROP NOT NULL';
    EXECUTE 'ALTER TABLE accounts ALTER COLUMN providerid SET DEFAULT ''credential''';
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema()
      AND table_name = 'accounts'
      AND column_name = 'userid'
  ) THEN
    EXECUTE 'ALTER TABLE accounts ALTER COLUMN userid DROP NOT NULL';
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema()
      AND table_name = 'accounts'
      AND column_name = 'createdat'
  ) THEN
    EXECUTE 'ALTER TABLE accounts ALTER COLUMN createdat DROP NOT NULL';
    EXECUTE 'ALTER TABLE accounts ALTER COLUMN createdat SET DEFAULT NOW()';
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema()
      AND table_name = 'accounts'
      AND column_name = 'updatedat'
  ) THEN
    EXECUTE 'ALTER TABLE accounts ALTER COLUMN updatedat DROP NOT NULL';
    EXECUTE 'ALTER TABLE accounts ALTER COLUMN updatedat SET DEFAULT NOW()';
  END IF;

  FOREACH legacy_name IN ARRAY ARRAY[
    'accesstoken', 'refreshtoken', 'idtoken', 'accesstokenexpiresat',
    'refreshtokenexpiresat', 'passwordhash'
  ] LOOP
    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = current_schema()
        AND table_name = 'accounts'
        AND column_name = legacy_name
    ) THEN
      EXECUTE format('ALTER TABLE accounts ALTER COLUMN %I DROP NOT NULL', legacy_name);
    END IF;
  END LOOP;
END $$;

ALTER TABLE accounts ALTER COLUMN account_id TYPE VARCHAR(255);
ALTER TABLE accounts ALTER COLUMN provider_id TYPE VARCHAR(255);
CREATE INDEX IF NOT EXISTS accounts_user_id_idx ON accounts(user_id);

CREATE TABLE IF NOT EXISTS verifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  identifier VARCHAR(255) NOT NULL,
  value VARCHAR(255) NOT NULL,
  expires_at TIMESTAMP NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- 4. Tenant işletme ve defter tabloları
CREATE TABLE IF NOT EXISTS businesses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(), owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL DEFAULT 'My Tailor Shop', locale VARCHAR(10) NOT NULL DEFAULT 'en',
  currency VARCHAR(10) NOT NULL DEFAULT 'USD', plan VARCHAR(20) NOT NULL DEFAULT 'free',
  status VARCHAR(20) NOT NULL DEFAULT 'active', trial_ends_at TIMESTAMP NOT NULL DEFAULT NOW() + INTERVAL '7 days',
  polar_customer_id VARCHAR(255), polar_subscription_id VARCHAR(255), polar_order_id VARCHAR(255),
  subscription_ends_at TIMESTAMP, created_at TIMESTAMP NOT NULL DEFAULT NOW()
);
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS owner_id UUID REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS name TEXT;
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS locale VARCHAR(10);
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS currency VARCHAR(10);
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS plan VARCHAR(20);
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS status VARCHAR(20);
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS trial_ends_at TIMESTAMP;
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS polar_customer_id VARCHAR(255);
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS polar_subscription_id VARCHAR(255);
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS polar_order_id VARCHAR(255);
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS subscription_ends_at TIMESTAMP;
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS created_at TIMESTAMP DEFAULT NOW();
CREATE INDEX IF NOT EXISTS businesses_owner_idx ON businesses(owner_id);

CREATE TABLE IF NOT EXISTS kayitlar (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(), business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  tarih DATE NOT NULL, aciklama TEXT NOT NULL, kategori VARCHAR(50) NOT NULL,
  gelir NUMERIC(14,2) NOT NULL DEFAULT 0, gider NUMERIC(14,2) NOT NULL DEFAULT 0,
  odeme_tipi VARCHAR(20) NOT NULL, kasa_etkisi NUMERIC(14,2) NOT NULL,
  olusturma_zamani TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS kayitlar_business_idx ON kayitlar(business_id);

CREATE TABLE IF NOT EXISTS ayarlar (
  id INTEGER PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  isletme_adi VARCHAR(200) NOT NULL DEFAULT 'My Tailor Shop', kira_tutari NUMERIC(14,2) NOT NULL DEFAULT 0,
  kira_periyodu INTEGER NOT NULL DEFAULT 6, aylik_kira_karsiligi NUMERIC(14,2) NOT NULL DEFAULT 0,
  para_birimi VARCHAR(10) NOT NULL DEFAULT 'USD', kira_sonraki_tarih DATE,
  acilis_bakiyesi NUMERIC(14,2) NOT NULL DEFAULT 0, ai_motor VARCHAR(20) NOT NULL DEFAULT 'otomatik',
  ollama_model VARCHAR(100) NOT NULL DEFAULT 'gemma3:4b', whatsapp_alici VARCHAR(30) NOT NULL DEFAULT '',
  whatsapp_isletme VARCHAR(30) NOT NULL DEFAULT '', wa_sablon_alindi TEXT NOT NULL DEFAULT '',
  wa_sablon_hazir TEXT NOT NULL DEFAULT '', google_yorum_link TEXT NOT NULL DEFAULT '',
  meslek VARCHAR(60) NOT NULL DEFAULT '', meslek_diger VARCHAR(300) NOT NULL DEFAULT '',
  hizmet_secimi_acik BOOLEAN NOT NULL DEFAULT TRUE
);
CREATE UNIQUE INDEX IF NOT EXISTS ayarlar_business_uidx ON ayarlar(business_id);

CREATE TABLE IF NOT EXISTS sohbet_mesajlari (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(), business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  rol VARCHAR(20) NOT NULL, icerik TEXT NOT NULL, olusturma_zamani TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS sohbet_business_idx ON sohbet_mesajlari(business_id);

CREATE TABLE IF NOT EXISTS musteriler (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(), business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  ad TEXT NOT NULL DEFAULT '', soyad TEXT NOT NULL DEFAULT '', telefon TEXT NOT NULL DEFAULT '',
  "not" TEXT NOT NULL DEFAULT '', silindi_at TIMESTAMP, olusturma_zamani TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS musteriler_business_idx ON musteriler(business_id);

CREATE TABLE IF NOT EXISTS ziyaretler (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(), business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  musteri_id UUID NOT NULL REFERENCES musteriler(id) ON DELETE CASCADE,
  hizmet TEXT NOT NULL DEFAULT '', tutar NUMERIC(14,2) NOT NULL DEFAULT 0,
  tarih DATE NOT NULL DEFAULT CURRENT_DATE, "not" TEXT NOT NULL DEFAULT '',
  durum VARCHAR(20) NOT NULL DEFAULT 'hazirlaniyor', odenen NUMERIC(14,2),
  olusturma_zamani TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS ziyaretler_business_idx ON ziyaretler(business_id);
CREATE INDEX IF NOT EXISTS ziyaretler_musteri_idx ON ziyaretler(musteri_id);

-- 5. account_recovery_requests tablosu (audit + yönetici onayı)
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
