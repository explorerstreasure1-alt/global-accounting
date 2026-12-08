import { NextResponse } from "next/server";

/**
 * Kendi JWT çerezimizi silip giriş sayfasına yönlendiriyoruz.
 * Supabase auth artık kullanılmıyor.
 */
export const dynamic = "force-dynamic";

export async function GET() {
  const response = NextResponse.redirect(new URL("/giris", "http://localhost:3001"));
  response.headers.set(
    "Set-Cookie",
    `tl_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`
  );
  return response;
}
