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

  const legacyColumns = await pool.query(`
    SELECT column_name
    FROM information_schema.columns
    WHERE table_schema = current_schema()
      AND table_name = 'accounts'
      AND column_name IN (
        'accountid', 'providerid', 'userid', 'accesstoken', 'refreshtoken',
        'idtoken', 'accesstokenexpiresat', 'refreshtokenexpiresat', 'passwordhash',
        'createdat', 'updatedat'
      )
  `);

  for (const row of legacyColumns.rows as { column_name: string }[]) {
    await pool.query(
      `ALTER TABLE accounts ALTER COLUMN "${row.column_name}" DROP NOT NULL`,
    );
  }
}
