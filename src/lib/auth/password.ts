import bcrypt from "bcryptjs";
import { verifyPassword as verifyBetterAuthPassword } from "better-auth/crypto";

export async function verifyStoredPassword({
  hash,
  password,
}: {
  hash: string;
  password: string;
}): Promise<boolean> {
  if (hash.startsWith("$2")) {
    try {
      return await bcrypt.compare(password, hash);
    } catch {
      return false;
    }
  }

  if (!hash.includes(":")) return false;

  try {
    return await verifyBetterAuthPassword({ hash, password });
  } catch {
    return false;
  }
}