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
import {
  users,
  sessions,
  accounts,
  verifications,
} from "@/db/schema";
import { sendResetEmail, sendVerificationEmail } from "@/lib/email";

if (!process.env.BETTER_AUTH_SECRET) {
  throw new Error("BETTER_AUTH_SECRET ortam değişkeni zorunludur");
}

const baseUrl =
  process.env.NEXTAUTH_URL ||
  process.env.VERCEL_URL ||
  "http://localhost:3001";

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
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: false,
    sendResetPassword: async ({ user, token }: { user: { email: string }; token: string }) => {
      await sendResetEmail(user.email, token);
    },
    sendVerificationEmail: async ({ user, token }: { user: { email: string }; token: string }) => {
      await sendVerificationEmail(user.email, token);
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
