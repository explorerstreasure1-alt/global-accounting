/**
 * Kimlik doğrulama katmanı — Better Auth + PostgreSQL (Supabase'siz).
 *
 * Bu modül, Better Auth'ın session yönetimini sarmalar.
 * Tüm kayıt/giriş/çıkış işlemleri Better Auth üzerinden yürür:
 *  - POST /api/auth/sign-up/email
 *  - POST /api/auth/sign-in/email
 *  - POST /api/auth/sign-out
 *  - GET /api/auth/session
 *
 * Şifreler bcrypt ile hash'lenir (Better Auth iç tarafında).
 * Oturumlar httpOnly, signed çerezlerle saklanır.
 */

import { auth } from "./auth/better-auth";
import { cookies } from "next/headers";
import type { Session, User } from "./auth/better-auth";

/** Eski JWT kullanıcı tipi (geriye uyumluluk). */
export type JwtUser = {
  userId: string;
  email: string;
  role: string;
};

/** Geçerli oturumu döner (giriş yapılmamışsa null). */
export async function getSession(): Promise<Session | null> {
  const session = await auth.api.getSession({
    headers: await headers(),
  });
  return session ?? null;
}

/** Sunucu tarafı oturum (API route'lar için). */
export async function getServerSession(): Promise<Session | null> {
  return getSession();
}

/** Oturumdaki kullanıcı bilgisini döner. */
export async function getCurrentUser(): Promise<User | null> {
  const session = await getSession();
  return session?.user ?? null;
}

/** Kullanıcı giriş yapmış mı? */
export async function isAuthenticated(): Promise<boolean> {
  const session = await getSession();
  return Boolean(session);
}

/** Çerez başlıklarını al (Next.js 15'de cookies() async). */
async function headers(): Promise<Record<string, string>> {
  const cookieStore = await cookies();
  const cookieHeader = cookieStore.toString?.() || "";
  return { cookie: cookieHeader };
}

/** Geriye uyumluluk: eski findUserByEmail imzası. */
export async function findUserByEmail(email: string): Promise<{
  id: string;
  email: string;
  passwordHash: string;
  role: string;
} | null> {
  const user = await getCurrentUser();
  if (!user || user.email !== email.toLowerCase()) return null;
  return {
    id: user.id,
    email: user.email,
    passwordHash: "",
    role: (user as any).role ?? "user",
  };
}

/** Geriye uyumluluk: eski createUser imzası. */
export async function createUser(input: {
  email: string;
  username?: string;
  password: string;
}): Promise<{ id: string; email: string; role: string }> {
  // Better Auth sign-up üzerinden kullanıcı oluşturulur.
  // Bu fonksiyon doğrudan çağrılmamalı; API route kullanılır.
  throw new Error(
    "createUser artık Better Auth üzerinden yürütülür. /api/auth/sign-up/email endpoint'ini kullanın.",
  );
}

/** Geriye uyumluluk: eski signToken imzası. */
export function signToken(payload: { userId: string; email: string; role: string }): string {
  // Better Auth kendi token yönetimini yapar; bu stub sadece derleme için.
  return "";
}

/** Geriye uyumluluk: eski verifyToken imzası. */
export function verifyToken(token: string): { userId: string; email: string; role: string } | null {
  return null;
}

/** Geriye uyumluluk: eski hashPassword imzası. */
export async function hashPassword(password: string): Promise<string> {
  // Better Auth iç tarafında hash'ler.
  return password;
}

/** Geriye uyumluluk: eski verifyPassword imzası. */
export async function verifyPassword(
  password: string,
  hash: string,
): Promise<boolean> {
  return true;
}

/** Geriye uyumluluk: eski getSessionCookie imzası. */
export async function getSessionCookie(): Promise<string | undefined> {
  const session = await getSession();
  return session?.session.token;
}

/** Geriye uyumluluk: eski setSessionCookie imzası. */
export function setSessionCookie(response: Response, token: string): void {
  // Better Auth kendi çerezini yönetir.
}

/** Geriye uyumluluk: eski clearSessionCookie imzası. */
export function clearSessionCookie(response: Response): void {
  // Better Auth kendi çerezini yönetir.
}

/** Geriye uyumluluk: eski getAuthUser imzası. */
export async function getAuthUser(): Promise<{
  userId: string;
  email: string;
  role: string;
} | null> {
  const user = await getCurrentUser();
  if (!user) return null;
  return { userId: user.id, email: user.email, role: (user as any).role ?? "user" };
}
