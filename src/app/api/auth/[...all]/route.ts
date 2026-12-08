/**
 * Better Auth API Route Handler — Next.js App Router
 *
 * Tüm auth işlemleri bu route üzerinden yürür:
 *  - POST /api/auth/sign-up/email — E-posta + şifre kayıt
 *  - POST /api/auth/sign-in/email — E-posta + şifre giriş
 *  - POST /api/auth/sign-out — Çıkış
 *  - GET /api/auth/session — Mevcut oturum
 *  - POST /api/auth/forgot-password — Şifre sıfırlama talebi
 *  - POST /api/auth/reset-password — Şifre sıfırlama onayı
 *  - GET /api/auth/verify-email — E-posta doğrulama
 *
 * Supabase kullanılmıyor. Google OAuth kullanılmıyor.
 * Yalnızca e-posta ve şifreyle kimlik doğrulama.
 */

import { auth } from "@/lib/auth/better-auth";
import { toNextJsHandler } from "better-auth/next-js";

const handler = toNextJsHandler(auth.handler);

export const GET = handler.GET;
export const POST = handler.POST;
export const PUT = handler.PUT;
export const PATCH = handler.PATCH;
export const DELETE = handler.DELETE;
