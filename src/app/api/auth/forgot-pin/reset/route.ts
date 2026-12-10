import { NextResponse, type NextRequest } from "next/server";
import { resetPasswordWithToken } from "@/lib/auth/reset-password";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    let body: { token?: unknown; newPassword?: unknown };
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Geçersiz JSON" }, { status: 400 });
    }
    const { token, newPassword } = body;

    if (!token || !newPassword) {
      return NextResponse.json({ error: "token_ve_sifre_zorunlu" }, { status: 400 });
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
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json({
      ok: true,
      message: "Şifreniz başarıyla güncellendi.",
    });
  } catch (e: any) {
    console.error("[forgot-pin reset]", e?.message || "reset failed");
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
