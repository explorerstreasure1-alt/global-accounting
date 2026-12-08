/**
 * Kimlik doğrulama — Supabase'siz.
 * JWT çerezi üzerinden kullanıcı bilgisini çözer.
 * Eski kodlarla uyumluluk için tokenSahibi() fonksiyonu korundu.
 */
import { getAuthUser, type JwtUser } from "./auth";

export type Kimlik = { email: string; kaynak: "google" | "parola"; yeni: boolean };

/** JWT çerezinden kimlik çözer. Eski tokenSahibi arayüzü ile uyumlu. */
export async function tokenSahibi(token?: string | null): Promise<Kimlik | null> {
  if (!token) return null;
  const user = await getAuthUser();
  if (!user) return null;
  return {
    email: user.email,
    kaynak: "parola",
    yeni: false,
  };
}

export { getAuthUser, type JwtUser };
