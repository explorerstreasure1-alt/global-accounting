import { defineConfig } from "drizzle-kit";

// Baglanti bilgisi ortam degiskeninden gelir (DATABASE_URL).
// Asagidaki deger sadece varsayilan yerel gelistirme adresidir; sifre gomulu degil.
// Dosya: .env.example (bu dosya repoya girmez), .env.local (gitignore'li, yerelde kalir)
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  dbCredentials: {
    url: process.env.DATABASE_URL || "postgresql://postgres:postgres@127.0.0.1:5432/app_db",
  },
});