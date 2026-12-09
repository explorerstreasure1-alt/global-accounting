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
}
