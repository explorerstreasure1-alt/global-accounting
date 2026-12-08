import { NextResponse } from "next/server";

/**
 * Supabase OAuth callback'i kaldırıldı.
 * Artık kendi auth sistemimiz var (/api/auth/login, /api/auth/register).
 * Bu rota sadece eski linkler için /giris'e yönlendiriyor.
 */
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.redirect(new URL("/giris", "http://localhost:3001"));
}
