/**
 * Yerel dosya tabanlı kullanıcı depusu.
 * Kullanıcılar <veri-klasoru>/users.json dosyasında saklanır.
 */
import { promises as fs } from "node:fs";
import path from "node:path";
import { getDataDir } from "./file-store";

export const USERS_FILE = path.join(getDataDir(), "users.json");

export type StoredUser = {
  id: string;
  email: string;
  username: string | null;
  passwordHash: string;
  role: string;
  emailVerified: boolean;
  createdAt: string;
};

export async function readUsers(): Promise<StoredUser[]> {
  try {
    const raw = await fs.readFile(USERS_FILE, "utf-8");
    return JSON.parse(raw) as StoredUser[];
  } catch {
    return [];
  }
}

export async function writeUsers(users: StoredUser[]): Promise<void> {
  await fs.mkdir(path.dirname(USERS_FILE), { recursive: true });
  await fs.writeFile(USERS_FILE, JSON.stringify(users, null, 2), "utf-8");
}
