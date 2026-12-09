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
import { db } from "@/db";
import { users } from "@/db/schema";
import { eq } from "drizzle-orm";
import bcrypt from "bcryptjs";

/** Eski JWT kullanıcı tipi (geriye uyumluluk). */
export type JwtUser = {
  userId: string;
  email: string;
  role: string;
};

/** Kullanıcı kimlik/kurtarma bilgileri (yeni şema). */
export type UserProfile = {
  id: string;
  email: string;
  anneAdi: string;
  gizliNesne: string;
  telefon: string;
  pinKodu: string | null; // Better Auth kayıtında null, ardından hash'lenmiş PIN
  pinCreatedAt: Date | null;
  pinStatus: string; // active | expired | revoked | reset
  pinResetCount: number;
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

/** E-posta ile kullanıcıyı bul (veritabanından, full profile dahil). */
export async function findUserByEmail(email: string): Promise<UserProfile | null> {
  if (!db) return null;
  const row = await db
    .select({
      id: users.id,
      email: users.email,
      anneAdi: users.anneAdi,
      gizliNesne: users.gizliNesne,
      telefon: users.telefon,
      pinKodu: users.pinKodu,
      pinCreatedAt: users.pinCreatedAt,
      pinStatus: users.pinStatus,
      pinResetCount: users.pinResetCount,
      role: users.role,
    })
    .from(users)
    .where(eq(users.email, email.toLowerCase()))
    .limit(1);
  if (!row.length) return null;
  return row[0];
}

/** ID ile kullanıcıyı bul (veritabanından, full profile dahil). */
export async function findUserById(userId: string): Promise<UserProfile | null> {
  if (!db) return null;
  const row = await db
    .select({
      id: users.id,
      email: users.email,
      anneAdi: users.anneAdi,
      gizliNesne: users.gizliNesne,
      telefon: users.telefon,
      pinKodu: users.pinKodu,
      pinCreatedAt: users.pinCreatedAt,
      pinStatus: users.pinStatus,
      pinResetCount: users.pinResetCount,
      role: users.role,
    })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (!row.length) return null;
  return row[0];
}

/** 6 haneli PIN ile kullanıcıyı bul (yönetici paneli / kurtarma için).
 * PIN hash'lendiği için bu fonksiyon artık doğrudan PIN ile arama yapamaz.
 * Kullanım dışı bırakıldı, geriye uyumluluk için korunuyor. */
export async function findUserByPin(pinKodu: string): Promise<UserProfile | null> {
  if (!db) return null;
  // Hash'lenmiş PIN ile doğrudan eşleşme yapılamaz.
  // Bu fonksiyon artık kullanılmamalı, PIN doğrulaması bcrypt.compare ile yapılır.
  return null;
}

/** Tüm kullanıcıları listele (yönetici paneli). */
export async function listAllUsers(): Promise<UserProfile[]> {
  if (!db) return [];
  const rows = await db
    .select({
      id: users.id,
      email: users.email,
      anneAdi: users.anneAdi,
      gizliNesne: users.gizliNesne,
      telefon: users.telefon,
      pinKodu: users.pinKodu,
      pinCreatedAt: users.pinCreatedAt,
      pinStatus: users.pinStatus,
      pinResetCount: users.pinResetCount,
      role: users.role,
    })
    .from(users)
    .orderBy(users.createdAt);
  return rows;
}

/** Kullanıcının PIN kodunu güncelle / ata (yönetici paneli). PIN hash'lenir. */
export async function updateUserPin(userId: string, pinKodu: string): Promise<boolean> {
  if (!db) return false;
  // Mevcut pinResetCount'u al
  const current = await db
    .select({ pinResetCount: users.pinResetCount })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  const nextResetCount = Number(current[0]?.pinResetCount ?? 0) + 1;

  const pinHash = await bcrypt.hash(pinKodu.trim(), 12);
  const result = await db
    .update(users)
    .set({
      pinKodu: pinHash,
      pinCreatedAt: new Date(),
      pinStatus: "active",
      pinResetCount: nextResetCount,
      updatedAt: new Date(),
    })
    .where(eq(users.id, userId));
  return result.rows.length > 0;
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
