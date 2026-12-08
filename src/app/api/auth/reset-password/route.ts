import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/db";
import { users } from "@/db/schema";
import { eq } from "drizzle-orm";
import bcrypt from "bcryptjs";

/**
 * Sıralı şifre sıfırlama (e-posta kod gönderimi YOK):
 * 1. Anne adının ilk 3 harfi (büyük harf)
 * 2. Kayıt sırasında seçilen nesne
 * 3. Telefonun son 4 hanesi
 * 4. Kayıt sırasında verilen 6 haneli özel kod (PIN, BÜYÜK HARF)
 * Tüm adımlar doğruysa yeni şifre bcrypt ile hash'lenip kaydedilir.
 * PIN hatırlanmıyorsa kullanıcı yöneticiyle iletişime geçmelidir.
 */
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    if (!db) {
      return NextResponse.json({ error: "veritabani-yok" }, { status: 500 });
    }

    const body = await req.json();
    const {
      email,
      anneAdiIlk3,
      nesne,
      telefonSon4,
      pinKodu,
      yeniSifre,
    } = body;

    if (!email || !anneAdiIlk3 || !nesne || !telefonSon4 || !pinKodu || !yeniSifre) {
      return NextResponse.json(
        { error: "tum_alanlar_zorunlu" },
        { status: 400 },
      );
    }

    if (typeof yeniSifre !== "string" || yeniSifre.length < 6) {
      return NextResponse.json(
        { error: "sifre_cok_kisa" },
        { status: 400 },
      );
    }
    if (yeniSifre.includes(" ")) {
      return NextResponse.json(
        { error: "sifre_bosluk_iceremez" },
        { status: 400 },
      );
    }

    const emailLower = String(email).trim().toLowerCase();
    const anne3 = String(anneAdiIlk3).trim().toUpperCase().slice(0, 3);
    const nesneTrim = String(nesne).trim();
    const telSon4 = String(telefonSon4).trim().slice(-4);
    const pinUpper = String(pinKodu).trim().toUpperCase();

    // Kullanıcıyı e-posta ile bul
    const user = await db
      .select({
        id: users.id,
        email: users.email,
        anneAdi: users.anneAdi,
        gizliNesne: users.gizliNesne,
        telefon: users.telefon,
        pinKodu: users.pinKodu,
      })
      .from(users)
      .where(eq(users.email, emailLower))
      .limit(1);

    if (!user.length) {
      // Kullanıcı yoksa bile aynı hata mesajını dön (email varlığı sızdırılmasın)
      return NextResponse.json(
        { error: "dogrulama_basarisiz" },
        { status: 400 },
      );
    }

    const u = user[0];

    // 1. Anne adının ilk 3 harfi (büyük harf)
    const anneIlk3 = String(u.anneAdi || "").trim().toUpperCase().slice(0, 3);
    if (anneIlk3 !== anne3) {
      return NextResponse.json(
        { error: "dogrulama_basarisiz" },
        { status: 400 },
      );
    }

    // 2. Seçilen nesne
    if (String(u.gizliNesne || "").trim() !== nesneTrim) {
      return NextResponse.json(
        { error: "dogrulama_basarisiz" },
        { status: 400 },
      );
    }

    // 3. Telefonun son 4 hanesi
    const telSon4Db = String(u.telefon || "").trim().slice(-4);
    if (telSon4Db !== telSon4) {
      return NextResponse.json(
        { error: "dogrulama_basarisiz" },
        { status: 400 },
      );
    }

    // 4. 6 haneli PIN (BÜYÜK HARF)
    if (String(u.pinKodu || "").trim().toUpperCase() !== pinUpper) {
      return NextResponse.json(
        { error: "pin_hatali" },
        { status: 400 },
      );
    }

    // Tüm adımlar doğru → şifreyi hash'le ve kaydet
    const passwordHash = await bcrypt.hash(yeniSifre, 12);

    await db
      .update(users)
      .set({ passwordHash, updatedAt: new Date() })
      .where(eq(users.id, u.id));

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
 * PIN hatırlanmıyorsa yönetici iletişim bilgilerini döner.
 * Frontend bu bilgiyi gösterip kullanıcıyı yöneticiyle iletişime geçmeye yönlendirir.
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
