import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/db";
import { users } from "@/db/schema";
import { eq } from "drizzle-orm";
import { hash } from "bcryptjs";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    if (!db) {
      return NextResponse.json({ error: "veritabani-yok" }, { status: 500 });
    }

    let body: { userId?: unknown; newPassword?: unknown };
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Geçersiz JSON" }, { status: 400 });
    }
    const { userId, newPassword } = body;

    if (!userId || !newPassword || typeof newPassword !== "string" || newPassword.length < 6) {
      return NextResponse.json({ error: "invalid_input" }, { status: 400 });
    }
    if (newPassword.includes(" ")) {
      return NextResponse.json({ error: "sifre_bosluk_iceremez" }, { status: 400 });
    }

    const user = await db
      .select({
        id: users.id,
        passwordResetToken: users.passwordResetToken,
        passwordResetExpires: users.passwordResetExpires,
        passwordResetApproved: users.passwordResetApproved,
      })
      .from(users)
      .where(eq(users.id, String(userId)))
      .limit(1);

    if (!user.length) {
      return NextResponse.json({ error: "kullanici_bulunamadi" }, { status: 404 });
    }

    const u = user[0];

    // Token kontrolü: sadece onaylı, süresi dolmamış token ile sıfırlama yapılabilir
    const expires = u.passwordResetExpires ? new Date(u.passwordResetExpires) : null;
    if (!u.passwordResetToken || !u.passwordResetApproved || !expires || expires < new Date()) {
      return NextResponse.json({ error: "token_gecersiz", message: "Geçersiz veya süresi dolmuş sıfırlama token'ı." }, { status: 400 });
    }

    const passwordHash = await hash(newPassword, 12);

    await db
      .update(users)
      .set({
        passwordHash,
        updatedAt: new Date(),
        passwordResetToken: null,
        passwordResetExpires: null,
        passwordResetApproved: false,
      })
      .where(eq(users.id, u.id));

    return NextResponse.json({
      ok: true,
      message: "Şifreniz başarıyla güncellendi.",
    });
  } catch (e: any) {
    console.error("[forgot-pin reset]", e?.message || e);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
