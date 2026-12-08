import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/db";
import { users } from "@/db/schema";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { email, anneAdi, telefon, gizliNesne, pinKodu } = body;

    if (!email || !anneAdi || !telefon || !gizliNesne || !pinKodu) {
      return NextResponse.json(
        { error: "all_fields_required" },
        { status: 400 },
      );
    }

    const user = await db!
      .select()
      .from(users)
      .where(eq(users.email, email.toLowerCase()))
      .limit(1);

    if (user.length === 0) {
      return NextResponse.json({ error: "user_not_found" }, { status: 404 });
    }

    const u = user[0];

    // Anne adı ilk 3 harf (büyük harf, boşluk yok)
    const anneAdiMatch =
      String(u.anneAdi ?? "").trim().toUpperCase().slice(0, 3) ===
      String(anneAdi).trim().toUpperCase().slice(0, 3);

    // Telefon son 4 hane
    const telefonMatch =
      String(u.telefon ?? "").trim().slice(-4) ===
      String(telefon).trim().slice(-4);

    // Gizli nesne tam eşleşme
    const gizliNesneMatch =
      String(u.gizliNesne ?? "").trim() === String(gizliNesne).trim();

    // 6 haneli PIN tam eşleşme
    const pinMatch =
      String(u.pinKodu ?? "").trim() === String(pinKodu).trim();

    if (!(anneAdiMatch && telefonMatch && gizliNesneMatch && pinMatch)) {
      return NextResponse.json(
        { error: "invalid_verification" },
        { status: 401 },
      );
    }

    return NextResponse.json({
      ok: true,
      message: "Doğrulama başarılı. Yeni şifre girin.",
      userId: u.id,
    });
  } catch (e: any) {
    console.error("[forgot-pin verify]", e?.message || e);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
