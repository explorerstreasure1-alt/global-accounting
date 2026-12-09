import { NextResponse, type NextRequest } from "next/server";
import { db, pool } from "@/db";
import { users } from "@/db/schema";
import { eq } from "drizzle-orm";
import { hashPassword } from "better-auth/crypto";

/**
 * Şifre sıfırlama — yönetici onaylı token gerekli.
 * Akış:
 * 1. Kullanıcı 5 adımlı doğrulamayı geçer → password_reset_token üretilebilir
 * 2. Yönetici onayı → password_reset_approved = true
 * 3. Kullanıcı token + yeni şifreyle bu uç noktaya istek atar
 * Token tek kullanımlık ve 1 saat geçerlidir.
 */
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    if (!db) {
      return NextResponse.json({ error: "veritabani-yok" }, { status: 500 });
    }

    let body: { token?: unknown; yeniSifre?: unknown };
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Geçersiz JSON" }, { status: 400 });
    }
    const { token, yeniSifre } = body;
    if (!token || !yeniSifre) {
      return NextResponse.json(
        { error: "token_ve_sifre_zorunlu" },
        { status: 400 },
      );
    }

    if (typeof token !== "string") {
      return NextResponse.json({ error: "token_must_be_string" }, { status: 400 });
    }

    if (typeof yeniSifre !== "string" || yeniSifre.length < 6) {
      return NextResponse.json({ error: "sifre_cok_kisa" }, { status: 400 });
    }
    if (yeniSifre.includes(" ")) {
      return NextResponse.json({ error: "sifre_bosluk_iceremez" }, { status: 400 });
    }

    const user = await db
      .select({
        id: users.id,
        email: users.email,
        passwordResetToken: users.passwordResetToken,
        passwordResetExpires: users.passwordResetExpires,
        passwordResetApproved: users.passwordResetApproved,
      })
      .from(users)
      .where(eq(users.passwordResetToken, token))
      .limit(1);

    if (!user.length) {
      return NextResponse.json({ error: "token_gecersiz" }, { status: 400 });
    }

    const u = user[0];

    // Token süresi kontrolü
    const expires = u.passwordResetExpires
      ? new Date(u.passwordResetExpires)
      : null;
    if (!expires || expires < new Date()) {
      return NextResponse.json({ error: "token_suresi_doldu" }, { status: 400 });
    }

    // Yönetici onayı kontrolü
    if (!u.passwordResetApproved) {
      return NextResponse.json(
        { error: "onay_gerekli", message: "Yönetici onayı gerekiyor." },
        { status: 403 },
      );
    }

    // Better Auth scrypt credential'i ve legacy users.password_hash'i senkron tut.
    const passwordHash = await hashPassword(String(yeniSifre));

    await db
      .update(users)
      .set({
        passwordHash,
        updatedAt: new Date(),
        // Token'ı kullanıldı olarak işaretle (tek kullanımlık)
        passwordResetToken: null,
        passwordResetExpires: null,
        passwordResetApproved: false,
      })
      .where(eq(users.id, u.id));

    if (pool) {
      const credential = await pool.query(
        `SELECT id FROM accounts
         WHERE user_id = $1 AND provider_id = 'credential'
         LIMIT 1`,
        [u.id],
      );
      if (credential.rows.length) {
        await pool.query(
          `UPDATE accounts
           SET password = $1, account_id = $2, updated_at = NOW()
           WHERE id = $3`,
          [passwordHash, u.id, credential.rows[0].id],
        );
      } else {
        await pool.query(
          `INSERT INTO accounts
           (id, account_id, provider_id, user_id, password, created_at, updated_at)
           VALUES (gen_random_uuid(), $1, 'credential', $1, $2, NOW(), NOW())`,
          [u.id, passwordHash],
        );
      }
    }

    return NextResponse.json({
      ok: true,
      message: "sifre_basariyla_sifirlandi",
    });
  } catch (e: any) {
    console.error("[auth reset-password]", e?.message || e);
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
