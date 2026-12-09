import type { Pool } from "pg";

export async function ensureBetterAuthAccountsSchema(pool: Pool): Promise<void> {
  await pool.query(`
    ALTER TABLE accounts
      ADD COLUMN IF NOT EXISTS account_id VARCHAR(255),
      ADD COLUMN IF NOT EXISTS provider_id VARCHAR(255),
      ADD COLUMN IF NOT EXISTS user_id UUID,
      ADD COLUMN IF NOT EXISTS access_token TEXT,
      ADD COLUMN IF NOT EXISTS refresh_token TEXT,
      ADD COLUMN IF NOT EXISTS id_token TEXT,
      ADD COLUMN IF NOT EXISTS access_token_expires_at TIMESTAMP,
      ADD COLUMN IF NOT EXISTS refresh_token_expires_at TIMESTAMP,
      ADD COLUMN IF NOT EXISTS scope TEXT,
      ADD COLUMN IF NOT EXISTS password VARCHAR(255),
      ADD COLUMN IF NOT EXISTS created_at TIMESTAMP NOT NULL DEFAULT NOW(),
      ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP NOT NULL DEFAULT NOW()
  `);

  await pool.query(`
    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint c
        JOIN pg_attribute a
          ON a.attrelid = c.conrelid
         AND a.attnum = ANY(c.conkey)
        WHERE c.conrelid = 'accounts'::regclass
          AND c.contype = 'f'
          AND a.attname = 'user_id'
      ) THEN
        ALTER TABLE accounts
          ADD CONSTRAINT accounts_user_id_users_id_fk
          FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;
      END IF;
    END $$
  `);

  await pool.query(`
    CREATE INDEX IF NOT EXISTS accounts_user_id_idx ON accounts(user_id)
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS sessions (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      token VARCHAR(255) UNIQUE NOT NULL,
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TIMESTAMP NOT NULL,
      ip_address VARCHAR(45),
      user_agent TEXT,
      created_at TIMESTAMP NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMP NOT NULL DEFAULT NOW()
    )
  `);

  await pool.query(`
    ALTER TABLE sessions
      ADD COLUMN IF NOT EXISTS token VARCHAR(255),
      ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES users(id) ON DELETE CASCADE,
      ADD COLUMN IF NOT EXISTS expires_at TIMESTAMP,
      ADD COLUMN IF NOT EXISTS ip_address VARCHAR(45),
      ADD COLUMN IF NOT EXISTS user_agent TEXT,
      ADD COLUMN IF NOT EXISTS created_at TIMESTAMP DEFAULT NOW(),
      ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT NOW()
  `);

  await pool.query(`
    DO $$
    BEGIN
      IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = current_schema()
          AND table_name = 'sessions'
          AND column_name = 'userid'
      ) THEN
        EXECUTE 'ALTER TABLE sessions ALTER COLUMN userid DROP NOT NULL';
      END IF;

      IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = current_schema()
          AND table_name = 'sessions'
          AND column_name = 'createdat'
      ) THEN
        EXECUTE 'ALTER TABLE sessions ALTER COLUMN createdat DROP NOT NULL';
        EXECUTE 'ALTER TABLE sessions ALTER COLUMN createdat SET DEFAULT NOW()';
      END IF;

      IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = current_schema()
          AND table_name = 'sessions'
          AND column_name = 'updatedat'
      ) THEN
        EXECUTE 'ALTER TABLE sessions ALTER COLUMN updatedat DROP NOT NULL';
        EXECUTE 'ALTER TABLE sessions ALTER COLUMN updatedat SET DEFAULT NOW()';
      END IF;

      IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = current_schema()
          AND table_name = 'sessions'
          AND column_name = 'expiresat'
      ) THEN
        EXECUTE 'ALTER TABLE sessions ALTER COLUMN expiresat DROP NOT NULL';
      END IF;
    END $$
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS verifications (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      identifier VARCHAR(255) NOT NULL,
      value VARCHAR(255) NOT NULL,
      expires_at TIMESTAMP NOT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMP NOT NULL DEFAULT NOW()
    )
  `);

  await pool.query(`
    DO $$
    DECLARE column_type TEXT;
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

      FOREACH column_type IN ARRAY ARRAY[
        'accesstoken', 'refreshtoken', 'idtoken', 'accesstokenexpiresat',
        'refreshtokenexpiresat', 'passwordhash'
      ] LOOP
        IF EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_schema = current_schema()
            AND table_name = 'accounts'
            AND column_name = column_type
        ) THEN
          EXECUTE format('ALTER TABLE accounts ALTER COLUMN %I DROP NOT NULL', column_type);
        END IF;
      END LOOP;
    END $$
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS businesses (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(), owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL DEFAULT 'My Tailor Shop', locale VARCHAR(10) NOT NULL DEFAULT 'en',
      currency VARCHAR(10) NOT NULL DEFAULT 'USD', plan VARCHAR(20) NOT NULL DEFAULT 'free',
      status VARCHAR(20) NOT NULL DEFAULT 'active', trial_ends_at TIMESTAMP NOT NULL DEFAULT NOW() + INTERVAL '7 days',
      polar_customer_id VARCHAR(255), polar_subscription_id VARCHAR(255), polar_order_id VARCHAR(255),
      subscription_ends_at TIMESTAMP, created_at TIMESTAMP NOT NULL DEFAULT NOW()
    )
  `);
  await pool.query(`ALTER TABLE businesses ADD COLUMN IF NOT EXISTS owner_id UUID REFERENCES users(id) ON DELETE CASCADE`);
  await pool.query(`ALTER TABLE businesses ADD COLUMN IF NOT EXISTS name TEXT`);
  await pool.query(`ALTER TABLE businesses ADD COLUMN IF NOT EXISTS locale VARCHAR(10)`);
  await pool.query(`ALTER TABLE businesses ADD COLUMN IF NOT EXISTS currency VARCHAR(10)`);
  await pool.query(`ALTER TABLE businesses ADD COLUMN IF NOT EXISTS plan VARCHAR(20)`);
  await pool.query(`ALTER TABLE businesses ADD COLUMN IF NOT EXISTS status VARCHAR(20)`);
  await pool.query(`ALTER TABLE businesses ADD COLUMN IF NOT EXISTS trial_ends_at TIMESTAMP`);
  await pool.query(`ALTER TABLE businesses ADD COLUMN IF NOT EXISTS polar_customer_id VARCHAR(255)`);
  await pool.query(`ALTER TABLE businesses ADD COLUMN IF NOT EXISTS polar_subscription_id VARCHAR(255)`);
  await pool.query(`ALTER TABLE businesses ADD COLUMN IF NOT EXISTS polar_order_id VARCHAR(255)`);
  await pool.query(`ALTER TABLE businesses ADD COLUMN IF NOT EXISTS subscription_ends_at TIMESTAMP`);
  await pool.query(`ALTER TABLE businesses ADD COLUMN IF NOT EXISTS created_at TIMESTAMP DEFAULT NOW()`);
  await pool.query(`CREATE INDEX IF NOT EXISTS businesses_owner_idx ON businesses(owner_id)`);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS kayitlar (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(), business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
      tarih DATE NOT NULL, aciklama TEXT NOT NULL, kategori VARCHAR(50) NOT NULL,
      gelir NUMERIC(14,2) NOT NULL DEFAULT 0, gider NUMERIC(14,2) NOT NULL DEFAULT 0,
      odeme_tipi VARCHAR(20) NOT NULL, kasa_etkisi NUMERIC(14,2) NOT NULL,
      olusturma_zamani TIMESTAMP NOT NULL DEFAULT NOW()
    )
  `);
  await pool.query(`CREATE INDEX IF NOT EXISTS kayitlar_business_idx ON kayitlar(business_id)`);

  await pool.query(`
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
    )
  `);
  await pool.query(`CREATE UNIQUE INDEX IF NOT EXISTS ayarlar_business_uidx ON ayarlar(business_id)`);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS sohbet_mesajlari (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(), business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
      rol VARCHAR(20) NOT NULL, icerik TEXT NOT NULL, olusturma_zamani TIMESTAMP NOT NULL DEFAULT NOW()
    )
  `);
  await pool.query(`CREATE INDEX IF NOT EXISTS sohbet_business_idx ON sohbet_mesajlari(business_id)`);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS musteriler (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(), business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
      ad TEXT NOT NULL DEFAULT '', soyad TEXT NOT NULL DEFAULT '', telefon TEXT NOT NULL DEFAULT '',
      "not" TEXT NOT NULL DEFAULT '', silindi_at TIMESTAMP, olusturma_zamani TIMESTAMP NOT NULL DEFAULT NOW()
    )
  `);
  await pool.query(`CREATE INDEX IF NOT EXISTS musteriler_business_idx ON musteriler(business_id)`);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS ziyaretler (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(), business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
      musteri_id UUID NOT NULL REFERENCES musteriler(id) ON DELETE CASCADE,
      hizmet TEXT NOT NULL DEFAULT '', tutar NUMERIC(14,2) NOT NULL DEFAULT 0,
      tarih DATE NOT NULL DEFAULT CURRENT_DATE, "not" TEXT NOT NULL DEFAULT '',
      durum VARCHAR(20) NOT NULL DEFAULT 'hazirlaniyor', odenen NUMERIC(14,2),
      olusturma_zamani TIMESTAMP NOT NULL DEFAULT NOW()
    )
  `);
  await pool.query(`CREATE INDEX IF NOT EXISTS ziyaretler_business_idx ON ziyaretler(business_id)`);
  await pool.query(`CREATE INDEX IF NOT EXISTS ziyaretler_musteri_idx ON ziyaretler(musteri_id)`);
}
