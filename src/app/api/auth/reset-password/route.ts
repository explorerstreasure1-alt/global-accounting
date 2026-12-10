import { NextResponse, type NextRequest } from "next/server";
import { resetPasswordWithToken } from "@/lib/auth/reset-password";

/**
 * Şifre sıfırlama — güvenlik doğrulaması sonrası üretilen onaylı token gerekir.
 */
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    let body: { token?: unknown; newPassword?: unknown; yeniSifre?: unknown };
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Geçersiz JSON" }, { status: 400 });
    }
    if (body.token !== undefined && typeof body.token !== "string") {
      return NextResponse.json({ error: "token_must_be_string" }, { status: 400 });
    }
    const token = (body.token as string | undefined)
      || req.cookies.get("password-reset-token")?.value;
    const newPassword = body.newPassword ?? body.yeniSifre;
    if (!token || !newPassword) {
      return NextResponse.json(
        { error: "token_ve_sifre_zorunlu" },
        { status: 400 },
      );
    }

    if (typeof token !== "string") {
      return NextResponse.json({ error: "token_must_be_string" }, { status: 400 });
    }

    if (typeof newPassword !== "string" || newPassword.length < 6) {
      return NextResponse.json({ error: "sifre_cok_kisa" }, { status: 400 });
    }
    if (newPassword.includes(" ")) {
      return NextResponse.json({ error: "sifre_bosluk_iceremez" }, { status: 400 });
    }

    const result = await resetPasswordWithToken(token, newPassword);
    if (!result.ok) {
      const response = NextResponse.json({ error: result.error }, { status: result.status });
      if (["token_gecersiz", "token_suresi_doldu", "onay_gerekli"].includes(result.error)) {
        response.cookies.set("password-reset-token", "", {
          httpOnly: true,
          secure: process.env.NODE_ENV === "production",
          sameSite: "lax",
          path: "/api/auth",
          maxAge: 0,
        });
      }
      return response;
    }

    const response = NextResponse.json({
      ok: true,
      message: "sifre_basariyla_sifirlandi",
      email: result.email,
    });
    response.cookies.set("password-reset-token", "", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/api/auth",
      maxAge: 0,
    });
    return response;
  } catch (e: any) {
    console.error("[auth reset-password]", e?.message || "reset failed");
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}

/**
 * GET — PIN hatırlanmıyorsa yönetici iletişim bilgileri.
 */
export async function GET() {
  return NextResponse.json({
    ok: true,
    message:
      "6 haneli özel kodunuzu (PIN) hatırlamıyorsanız yönetici ile iletişime geçin.",
    whatsapp: "+90 552 267 81 92",
    whatsappRaw: "+05522678192",
    email: "tanergulbass@gmail.com",
  });
}
