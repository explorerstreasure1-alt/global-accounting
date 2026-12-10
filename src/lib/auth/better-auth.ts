/**
 * Better Auth yapılandırması — Supabase'siz, Google OAuth'suz,
 * yalnızca E-posta + Şifre kimlik doğrulaması.
 *
 * Veritabanı: Drizzle ORM + PostgreSQL (Neon/Railway/Render)
 * Oturum: Güvenli httpOnly çerezler
 * E-posta doğrulama: SMTP (geliştirmede konsola yazdırır)
 */

import { betterAuth } from "better-auth";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { db } from "@/db";
import { verifyStoredPassword } from "@/lib/auth/password";
import {
  users,
  sessions,
  accounts,
  verifications,
} from "@/db/schema";
if (!process.env.BETTER_AUTH_SECRET) {
  throw new Error("BETTER_AUTH_SECRET ortam değişkeni zorunludur");
}

const configuredBaseUrl =
  process.env.BETTER_AUTH_URL ||
  process.env.NEXTAUTH_URL ||
  (process.env.VERCEL_URL
    ? `https://${process.env.VERCEL_URL.replace(/^https?:\/\//, "")}`
    : "http://localhost:3001");
const baseUrl = /^https?:\/\//.test(configuredBaseUrl)
  ? configuredBaseUrl.replace(/\/$/, "")
  : `https://${configuredBaseUrl}`;

const trustedOrigins = Array.from(new Set([
  "http://localhost:3001",
  "https://myshopledger.com",
  "https://www.myshopledger.com",
  ...(process.env.VERCEL_URL
    ? [`https://${process.env.VERCEL_URL.replace(/^https?:\/\//, "")}`]
    : []),
  ...(process.env.BETTER_AUTH_TRUSTED_ORIGINS
    ? process.env.BETTER_AUTH_TRUSTED_ORIGINS.split(",")
        .map((origin) => origin.trim())
        .filter(Boolean)
    : []),
]));

export const auth = betterAuth({
  database: drizzleAdapter(db as any, {
    provider: "pg",
    schema: {
      user: users,
      session: sessions,
      account: accounts,
      verification: verifications,
    },
  }),
  secret: process.env.BETTER_AUTH_SECRET,
  baseURL: baseUrl,
  trustedOrigins,
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: false,
    password: {
      verify: verifyStoredPassword,
    },
  },
  session: {
    expiresIn: 30 * 24 * 60 * 60,
    updateAge: 24 * 60 * 60,
    cookieCache: {
      enabled: true,
      maxAge: 5 * 60,
    },
  },
  advanced: {
    database: {
      generateId: "uuid",
    },
    defaultCookieAttributes: {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
    },
  },
});

export type Session = typeof auth.$Infer.Session;
export type User = Session["user"];
