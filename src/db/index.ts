/**
 * Veritabanı katmanı — Drizzle ORM + PostgreSQL (Neon/Railway/Render)
 * Supabase kullanılmıyor. Tüm işlemler doğrudan PostgreSQL üzerinden yürütülür.
 *
 * hasDatabase: DATABASE_URL tanımlıysa true, aksi halde false (dosya modu fallback).
 */
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";
import { getDatabaseUrl } from "@/lib/database-env";

const databaseUrl = getDatabaseUrl();

export const hasDatabase = Boolean(databaseUrl);

const globalForDb = globalThis as typeof globalThis & {
  __arenaNextJsPostgresqlPool?: Pool;
};

export const pool: Pool | null = hasDatabase && databaseUrl
  ? (globalForDb.__arenaNextJsPostgresqlPool ??
    new Pool({
      connectionString: databaseUrl,
      connectionTimeoutMillis: 5000,
      idleTimeoutMillis: 30000,
      max: 5,
      statement_timeout: 8000,
      query_timeout: 8000,
      ssl: databaseUrl.includes("neon.tech") ? { rejectUnauthorized: false } : false,
    }))
  : null;

if (process.env.NODE_ENV !== "production" && pool) {
  globalForDb.__arenaNextJsPostgresqlPool = pool;
}

export const db = pool ? drizzle(pool, { schema }) : null;

export type DatabaseSchema = typeof schema;
