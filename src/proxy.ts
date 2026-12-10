import { NextResponse, type NextRequest } from "next/server";
import { getAuthUser } from "@/lib/auth";
import { isDatabaseConfigured } from "@/lib/database-env";

/**
 * Route koruma proxy'si — Supabase'siz.
 * JWT çerezi üzerinden oturum kontrolü yapar.
 * /app rotaları giriş gerektirir; /giris zaten girişliyse /app'e yönlendirir.
 */
function saasOn(): boolean {
  return isDatabaseConfigured();
}

// Basit bellek içi rate limiter (IP başına dakikada N istek).
const RATE_LIMIT = 120;
const pencere = 60_000;
const sayac = new Map<string, { n: number; t: number }>();

function rateLimit(ip: string): boolean {
  const now = Date.now();
  const v = sayac.get(ip);
  if (!v || now - v.t > pencere) {
    sayac.set(ip, { n: 1, t: now });
    return true;
  }
  v.n++;
  if (v.n > RATE_LIMIT) return false;
  return true;
}

export async function proxy(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "unknown";
  const urlPath = req.nextUrl.pathname;

  if (urlPath.startsWith("/api/")) {
    if (!rateLimit(ip)) {
      return new NextResponse(JSON.stringify({ error: "Çok fazla istek. Lütfen bir dakika bekleyin." }), {
        status: 429,
        headers: { "Content-Type": "application/json", "Retry-After": "60" },
      });
    }
  }

  if (!saasOn()) return NextResponse.next();

  // Authentication endpoints manage their own session validation.
  if (urlPath.startsWith("/api/auth/")) {
    return NextResponse.next();
  }

  // Oturum kontrolu — hata olursa sayfaya gec, middleware cokmasin.
  let user: { id: string; email: string } | null = null;
  let authError: string | null = null;
  try {
    const authUser = await getAuthUser();
    if (authUser) {
      user = { id: authUser.userId, email: authUser.email };
    } else {
      authError = "getAuthUser_returned_null";
    }
  } catch (e: any) {
    // Auth okuma hatasi — sayfaya birak, middleware cokmasin.
    authError = String(e?.message || e);
    user = null;
  }

  const isApp = urlPath === "/app" || urlPath.startsWith("/app/");
  const isAuth = urlPath === "/giris" || urlPath.startsWith("/giris");
  const donguKoru = req.nextUrl.searchParams.get("loop") === "1";

  // Oturum tanılama: cookie ve session durumu (hassas veri yok)
  const incomingCookieNames = req.cookies.getAll().map((c) => c.name);
  console.log("[proxy] session_check", {
    path: urlPath,
    hasIncomingCookies: incomingCookieNames.length > 0,
    incomingCookieNames,
    userFound: Boolean(user),
    authError,
    isApp,
    isAuth,
    donguKoru,
  });

  const res = NextResponse.next();

  const yonlendir = (hedef: string) => {
    const r = NextResponse.redirect(hedef);
    res.cookies.getAll().forEach((c) => r.cookies.set(c.name, c.value, c));
    return r;
  };

  // Sadece gerçekten oturum yoksa ve hata yoksa yönlendir.
  // Auth hatası varsa sayfaya birak, sayfa kendi hatasini ele alsin.
  if (isApp && !user && !authError) {
    const url = req.nextUrl.clone();
    url.pathname = "/giris";
    url.searchParams.set("next", urlPath);
    url.searchParams.set("loop", "1");
    return yonlendir(url.toString());
  }
  if (isAuth && user && !donguKoru) {
    const url = req.nextUrl.clone();
    url.pathname = "/app";
    url.search = "";
    return yonlendir(url.toString());
  }
  return res;
}

export const config = {
  matcher: ["/app/:path*", "/giris", "/api/:path*"],
};
