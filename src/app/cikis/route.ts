import { NextResponse } from "next/server";

/**
 * Çıkış — Better Auth oturum çerezini temizleyip giriş sayfasına yönlendirir.
 * Better Auth varsayılan oturum çerezi: better-auth.session
 */
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const redirect = NextResponse.redirect(new URL("/giris", req.url));
  redirect.headers.set(
    "Set-Cookie",
    `better-auth.session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`
  );
  // Eski tl_session çerezini de temizle (geriye uyumluluk)
  redirect.headers.append(
    "Set-Cookie",
    `tl_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`
  );
  return redirect;
}

export async function POST(req: Request) {
  return GET(req);
}
