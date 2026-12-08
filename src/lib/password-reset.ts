/**
 * Şifre sıfırlama altyapısı — Supabase'siz, yerel dosya tabanlı.
 * - Kullanıcı email adresiyle "Şifremi unuttum" talebi oluşturur.
 * - JWT tabanlı tek kullanımlık reset token üretilir (1 saat geçerli).
 * - Token `password-reset-tokens.json` dosyasında saklanır.
 * - Email gönderimi nodemailer ile (SMTP env gerekli).
 * - Reset sonrası şifre bcrypt ile hash'lenir, token iptal edilir.
 */
import { sign, verify } from "jsonwebtoken";
import { promises as fs } from "node:fs";
import path from "node:path";
import { getDataDir } from "./file-store";
import { hashPassword } from "./auth";
import { sendResetEmail } from "./email";

const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) throw new Error("JWT_SECRET required");

const JWT_SECRET_STR: string = JWT_SECRET;

const RESET_TTL_MS = 60 * 60 * 1000; // 1 saat
const TOKENS_FILE = path.join(getDataDir(), "password-reset-tokens.json");

export type ResetTokenPayload = {
  userId: string;
  email: string;
  type: "password-reset";
};

export type ResetTokenRecord = {
  id: string;
  userId: string;
  email: string;
  token: string;
  used: boolean;
  expiresAt: string;
  createdAt: string;
};

async function readTokens(): Promise<ResetTokenRecord[]> {
  try {
    const raw = await fs.readFile(TOKENS_FILE, "utf-8");
    return JSON.parse(raw) as ResetTokenRecord[];
  } catch {
    return [];
  }
}

async function writeTokens(tokens: ResetTokenRecord[]): Promise<void> {
  await fs.mkdir(path.dirname(TOKENS_FILE), { recursive: true });
  await fs.writeFile(TOKENS_FILE, JSON.stringify(tokens, null, 2), "utf-8");
}

/** Tek kullanımlık reset token üretir ve dosyaya kaydeder. */
export async function createResetToken(userId: string, email: string): Promise<string> {
  const token = sign({ userId, email, type: "password-reset" }, JWT_SECRET_STR, { expiresIn: "1h" });
  const tokens = await readTokens();
  const record: ResetTokenRecord = {
    id: crypto.randomUUID(),
    userId,
    email: email.toLowerCase(),
    token,
    used: false,
    expiresAt: new Date(Date.now() + RESET_TTL_MS).toISOString(),
    createdAt: new Date().toISOString(),
  };
  tokens.push(record);
  await writeTokens(tokens);
  return token;
}

/** Token'i doğrular ve kullanıcı bilgisini döner. Token kullanılmamış ve süresi dolmamış olmalı. */
export async function verifyResetToken(token: string): Promise<{ userId: string; email: string } | null> {
  let decoded: any;
  try {
    decoded = verify(token, JWT_SECRET_STR) as any;
  } catch {
    return null;
  }
  if (decoded.type !== "password-reset") return null;

  const tokens = await readTokens();
  const row = tokens.find(
    (t) => t.token === token && !t.used && new Date(t.expiresAt) > new Date()
  );
  if (!row) return null;

  return { userId: row.userId, email: row.email };
}

/** Token'i kullanılmış olarak işaretler. */
export async function markResetTokenUsed(token: string): Promise<void> {
  const tokens = await readTokens();
  for (const t of tokens) {
    if (t.token === token) t.used = true;
  }
  await writeTokens(tokens);
}

/** Şifreyi sıfırlar ve token'i iptal eder. */
export async function resetPassword(token: string, newPassword: string): Promise<boolean> {
  const valid = await verifyResetToken(token);
  if (!valid) return false;

  const passwordHash = await hashPassword(newPassword);
  const { findUserByEmail } = await import("./auth");
  const user = await findUserByEmail(valid.email);
  if (!user) return false;

  // users.json'da şifreyi güncelle
  const { readUsers, writeUsers } = await import("./user-store");
  const usersList = await readUsers();
  const idx = usersList.findIndex((u) => u.id === user.id);
  if (idx >= 0) {
    usersList[idx].passwordHash = passwordHash;
    await writeUsers(usersList);
  }

  await markResetTokenUsed(token);
  return true;
}

/** "Şifremi unuttum" akışı: kullanıcıyı bul, token üret, email gönder. */
export async function requestPasswordReset(email: string): Promise<{ ok: boolean; email: string }> {
  // Kullanıcı yoksa bile aynı yanıtı dön (email varlığı sızdırılmasın)
  const { findUserByEmail } = await import("./auth");
  const user = await findUserByEmail(email.toLowerCase());
  if (!user) return { ok: true, email };

  const token = await createResetToken(user.id, email.toLowerCase());
  await sendResetEmail(email.toLowerCase(), token);
  return { ok: true, email };
}
